import { acceptProposedSentence, fieldHash } from "../engine/compare";
import type { Receipt } from "../engine/types";
import { signReceipt } from "../engine/receipt";
import { removeClaimRow, replaceClaimSentence } from "./edit";
import { normalizeIssueKey } from "./keys";
import { evaluateHelp } from "./present";
import type { FieldConfirmation, HelpCase } from "./types";

type Failure = { ok: false; error: string };
type Success<T> = { ok: true } & T;

function writerError(accountId: string, writerAccountIds: readonly string[]): string | null {
  const id = accountId.trim();
  if (!id) return "The signed-in user is missing.";
  if (!writerAccountIds.includes(id)) return "The signed-in user is not in the writer group.";
  return null;
}

export function buildConfirmation(input: {
  help: HelpCase;
  claimId: string;
  accountId: string;
  writerAccountIds: readonly string[];
  confirmedAt: string;
}): Success<{ confirmation: FieldConfirmation }> | Failure {
  const writer = writerError(input.accountId, input.writerAccountIds);
  if (writer) return { ok: false, error: writer };
  const row = evaluateHelp(input.help, null).rows.find((item) => item.claimId === input.claimId);
  if (!row?.fieldText) {
    return { ok: false, error: "There is no shipped sentence to confirm for this claim." };
  }
  return {
    ok: true,
    confirmation: {
      issueKey: input.help.issueKey,
      claimId: input.claimId,
      fieldHash: fieldHash(row.fieldText),
      accountId: input.accountId.trim(),
      confirmedAt: input.confirmedAt,
    },
  };
}

export function applyConfirmedSentence(input: {
  help: HelpCase;
  claimId: string;
  confirmation: FieldConfirmation | null;
  proposedSentence: string;
  confirmedFieldHash: string;
  accountId: string;
  writerAccountIds: readonly string[];
}): Success<{ help: HelpCase; pageEdited: boolean; note: string }> | Failure {
  const reasons: string[] = [];
  const writer = writerError(input.accountId, input.writerAccountIds);
  if (writer) reasons.push(writer);

  const accountId = input.accountId.trim();
  if (!input.confirmation) {
    reasons.push("The writer has not confirmed this field hash in the Customer Line panel.");
  } else if (input.confirmation.accountId !== accountId) {
    reasons.push("The confirmation belongs to a different user.");
  } else if (input.confirmation.issueKey !== input.help.issueKey) {
    reasons.push("The confirmation is for a different issue.");
  } else if (input.confirmation.claimId !== input.claimId) {
    reasons.push("The confirmation is for a different claim.");
  }

  const row = evaluateHelp(input.help, null).rows.find((item) => item.claimId === input.claimId);
  if (!row?.fieldText || !row.sourceIssueKey) {
    reasons.push("There is no shipped sentence for this claim.");
    return { ok: false, error: reasons.join(" ") };
  }

  const expected = fieldHash(row.fieldText);
  if (input.confirmation && input.confirmation.fieldHash !== expected) {
    reasons.push("The confirmed hash is not the hash of the current field.");
  }

  const decision = acceptProposedSentence({
    proposal: input.proposedSentence,
    fieldText: row.fieldText,
    confirmedFieldHash: input.confirmedFieldHash,
    accountId,
    writerAccountIds: input.writerAccountIds,
  });
  if (!decision.accepted) {
    for (const reason of decision.reasons) {
      if (!reasons.includes(reason)) reasons.push(reason);
    }
  }
  if (reasons.length > 0 || !decision.accepted) {
    return { ok: false, error: reasons.join(" ") || "The proposal was rejected." };
  }

  if (input.help.source === "jira") {
    return {
      ok: true,
      help: input.help,
      pageEdited: false,
      note: `The proposal matches ${row.sourceIssueKey}. This build does not edit Confluence. Paste this sentence into the claim table: ${decision.sentence}`,
    };
  }

  const replaced = replaceClaimSentence(input.help.articleField, input.claimId, decision.sentence);
  if ("error" in replaced) return { ok: false, error: replaced.error };
  return {
    ok: true,
    help: { ...input.help, articleField: replaced.article },
    pageEdited: true,
    note: `The sample article now uses the shipped sentence for ${input.claimId}: ${decision.sentence} Confluence was not edited.`,
  };
}

export function removeUnsourcedClaim(input: {
  help: HelpCase;
  claimId: string;
  accountId: string;
  writerAccountIds: readonly string[];
}): Success<{ help: HelpCase }> | Failure {
  const writer = writerError(input.accountId, input.writerAccountIds);
  if (writer) return { ok: false, error: writer };
  if (input.help.source !== "sample") {
    return {
      ok: false,
      error: "This build does not edit a Confluence page. Delete the unsourced row on the page, then reload.",
    };
  }
  const row = evaluateHelp(input.help, null).rows.find((item) => item.claimId === input.claimId);
  if (!row) return { ok: false, error: "That claim is not in the table." };
  if (row.status !== "no_source" && row.status !== "not_shipped") {
    return { ok: false, error: "Only a claim with no shipped source can be removed here." };
  }
  const removed = removeClaimRow(input.help.articleField, input.claimId);
  if ("error" in removed) return { ok: false, error: removed.error };
  return { ok: true, help: { ...input.help, articleField: removed.article } };
}

export function signHelp(input: {
  help: HelpCase;
  receipt: Receipt | null;
  accountId: string;
  writerAccountIds: readonly string[];
  signedAt: string;
}): Success<{ receipt: Receipt }> | Failure {
  const evaluation = evaluateHelp(input.help, input.receipt);
  if (evaluation.verdict === "passed" && input.receipt) {
    return { ok: true, receipt: input.receipt };
  }
  if (evaluation.verdict !== "needs_sign_off" || !evaluation.snapshot) {
    return {
      ok: false,
      error: evaluation.reasons[0] ?? "The writer cannot sign while a customer sentence fails.",
    };
  }
  const signed = signReceipt({
    issueKey: input.help.issueKey,
    snapshot: evaluation.snapshot,
    accountId: input.accountId,
    writerAccountIds: input.writerAccountIds,
    signedAt: input.signedAt,
  });
  if ("error" in signed) return { ok: false, error: signed.error };
  return { ok: true, receipt: signed.receipt };
}

export function changeSampleField(input: {
  help: HelpCase;
  sourceIssueKey: string;
  text: string;
  accountId: string;
  writerAccountIds: readonly string[];
}): Success<{ help: HelpCase }> | Failure {
  const writer = writerError(input.accountId, input.writerAccountIds);
  if (writer) return { ok: false, error: writer };
  if (input.help.source !== "sample") {
    return { ok: false, error: "Live Jira fields are edited in Jira. This control changes sample data only." };
  }
  const sourceIssueKey = normalizeIssueKey(input.sourceIssueKey);
  if (!sourceIssueKey) return { ok: false, error: "The shipped issue key is not valid." };
  if (!input.text.trim()) return { ok: false, error: "The shipped sentence is empty." };
  if (!input.help.issues.some((issue) => issue.issueKey === sourceIssueKey)) {
    return { ok: false, error: `Sample data has no issue ${sourceIssueKey}.` };
  }
  return {
    ok: true,
    help: {
      ...input.help,
      issues: input.help.issues.map((issue) =>
        issue.issueKey === sourceIssueKey ? { ...issue, customerVisibleChange: input.text } : issue,
      ),
    },
  };
}

export function bumpSamplePage(input: {
  help: HelpCase;
  accountId: string;
  writerAccountIds: readonly string[];
}): Success<{ help: HelpCase }> | Failure {
  const writer = writerError(input.accountId, input.writerAccountIds);
  if (writer) return { ok: false, error: writer };
  if (input.help.source !== "sample") {
    return { ok: false, error: "Page versions for a live article come from Confluence." };
  }
  return { ok: true, help: { ...input.help, pageVersion: input.help.pageVersion + 1 } };
}
