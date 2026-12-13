import { transitionDecision } from "../engine/transition";
import type { TransitionDecision } from "../engine/types";
import {
  applyConfirmedSentence,
  buildConfirmation,
  bumpSamplePage,
  changeSampleField,
  removeUnsourcedClaim,
  signHelp,
} from "../case/actions";
import { normalizeFieldId } from "../case/keys";
import { present } from "../case/present";
import { createPasswordResetCase } from "../case/sample";
import type { PublicAssessment, Settings } from "../case/types";
import { readLiveCase } from "./live";
import {
  appendReceipt,
  deleteCase,
  deleteConfirmations,
  deleteReceipts,
  latestReceipt,
  readCase,
  readConfirmations,
  readConfirmation,
  readSettings,
  writeCase,
  writeConfirmation,
  writeSettings,
} from "./store";

const WRITER_CAP = 20;

export type ProjectState = {
  isWriter: boolean;
  writerCount: number;
  customerFieldId: string;
  claimFieldId: string;
  error: string | null;
  message: string | null;
};

function projectState(settings: Settings, accountId: string, error: string | null, message: string | null): ProjectState {
  return {
    isWriter: Boolean(accountId) && settings.writerAccountIds.includes(accountId),
    writerCount: settings.writerAccountIds.length,
    customerFieldId: settings.customerFieldId,
    claimFieldId: settings.claimFieldId,
    error,
    message,
  };
}

function signedIn(accountId: string): string | null {
  return accountId ? null : "Forge did not pass the signed-in user.";
}

function isWriter(settings: Settings, accountId: string): boolean {
  return Boolean(accountId) && settings.writerAccountIds.includes(accountId);
}

async function render(
  issueKey: string | null,
  accountId: string,
  message: string | null,
  actionError: string | null = null,
  pageEdited: boolean | null = null,
): Promise<PublicAssessment> {
  const settingsResult = await readSettings();
  const errors = [actionError, settingsResult.error].filter((item): item is string => Boolean(item));
  if (!issueKey) {
    return present({
      help: null,
      issueKey: "",
      receipt: null,
      writerAccountIds: settingsResult.settings.writerAccountIds,
      accountId,
      confirmations: [],
      error: errors.join(" ") || "Open a Jira issue to run Customer Line.",
      message,
      pageEdited,
    });
  }

  const stored = await readCase(issueKey);
  if (stored.error) errors.push(stored.error);
  let help = stored.help;
  if (!help && !stored.error) {
    const live = await readLiveCase(issueKey, settingsResult.settings);
    if ("error" in live) errors.push(live.error);
    else help = live;
  }

  const receiptResult = help ? await latestReceipt(issueKey) : { receipt: null, error: null };
  if (receiptResult.error) errors.push(receiptResult.error);
  const confirmations = help ? await readConfirmations(issueKey, help) : [];
  return present({
    help,
    issueKey,
    receipt: receiptResult.receipt,
    writerAccountIds: settingsResult.settings.writerAccountIds,
    accountId,
    confirmations,
    error: errors.length > 0 ? errors.join(" ") : null,
    message,
    pageEdited,
  });
}

export async function getPanel(issueKey: string | null, accountId: string): Promise<PublicAssessment> {
  try {
    return await render(issueKey, accountId, null);
  } catch {
    return present({
      help: null,
      issueKey: issueKey ?? "",
      receipt: null,
      writerAccountIds: [],
      accountId,
      confirmations: [],
      error: "Customer Line could not read its stored data.",
      message: null,
      pageEdited: null,
    });
  }
}

export async function loadSample(issueKey: string | null, accountId: string): Promise<PublicAssessment> {
  const missing = signedIn(accountId);
  if (missing || !issueKey) return render(issueKey, accountId, null, missing ?? "Enter a Jira issue key such as HELP-4.");
  const settingsResult = await readSettings();
  if (!isWriter(settingsResult.settings, accountId)) {
    return render(
      issueKey,
      accountId,
      null,
      "Add yourself as a writer on the Customer Line project page, then load the sample.",
    );
  }
  const previous = await readCase(issueKey);
  await deleteConfirmations(issueKey, previous.help?.articleField ?? null);
  await deleteReceipts(issueKey);
  await writeCase(createPasswordResetCase(issueKey));
  return render(issueKey, accountId, "Loaded the password-reset sample. Confluence was not edited.");
}

export async function clearSample(issueKey: string | null, accountId: string): Promise<PublicAssessment> {
  const missing = signedIn(accountId);
  if (missing || !issueKey) return render(issueKey, accountId, null, missing ?? "Open a Jira issue first.");
  const settingsResult = await readSettings();
  if (!isWriter(settingsResult.settings, accountId)) {
    return render(issueKey, accountId, null, "The signed-in user is not in the writer group.");
  }
  const previous = await readCase(issueKey);
  await deleteConfirmations(issueKey, previous.help?.articleField ?? null);
  await deleteReceipts(issueKey);
  await deleteCase(issueKey);
  return render(issueKey, accountId, "Cleared the sample. The next load reads Jira and Confluence.");
}

async function storedHelp(issueKey: string, accountId: string): Promise<
  | { help: NonNullable<Awaited<ReturnType<typeof readCase>>["help"]>; settings: Settings }
  | { assessment: PublicAssessment }
> {
  const missing = signedIn(accountId);
  if (missing) return { assessment: await render(issueKey, accountId, null, missing) };
  const settingsResult = await readSettings();
  const stored = await readCase(issueKey);
  if (stored.error) return { assessment: await render(issueKey, accountId, null, stored.error) };
  if (stored.help) return { help: stored.help, settings: settingsResult.settings };
  const live = await readLiveCase(issueKey, settingsResult.settings);
  if ("error" in live) {
    return {
      assessment: await render(
        issueKey,
        accountId,
        null,
        "Load the password-reset sample, or open an issue whose Confluence page has a claim table.",
      ),
    };
  }
  return { help: live, settings: settingsResult.settings };
}

export async function confirmHash(
  issueKey: string | null,
  accountId: string,
  claimId: string | null,
): Promise<PublicAssessment> {
  if (!issueKey || !claimId) return render(issueKey, accountId, null, "The claim id is not valid.");
  const loaded = await storedHelp(issueKey, accountId);
  if ("assessment" in loaded) return loaded.assessment;
  const built = buildConfirmation({
    help: loaded.help,
    claimId,
    accountId,
    writerAccountIds: loaded.settings.writerAccountIds,
    confirmedAt: new Date().toISOString(),
  });
  if (!built.ok) return render(issueKey, accountId, null, built.error);
  await writeConfirmation(built.confirmation);
  return render(
    issueKey,
    accountId,
    `Confirmed the field hash for ${claimId}. Rovo can apply that sentence only while this hash still matches.`,
  );
}

export async function applySentence(input: {
  issueKey: string | null;
  accountId: string;
  claimId: string | null;
  proposedSentence: string;
  confirmedFieldHash: string;
}): Promise<PublicAssessment> {
  if (!input.issueKey || !input.claimId) {
    return render(input.issueKey, input.accountId, null, "The claim id is not valid.");
  }
  const loaded = await storedHelp(input.issueKey, input.accountId);
  if ("assessment" in loaded) return loaded.assessment;
  const confirmation = await readConfirmation(input.issueKey, input.claimId);
  const applied = applyConfirmedSentence({
    help: loaded.help,
    claimId: input.claimId,
    confirmation,
    proposedSentence: input.proposedSentence,
    confirmedFieldHash: input.confirmedFieldHash,
    accountId: input.accountId,
    writerAccountIds: loaded.settings.writerAccountIds,
  });
  if (!applied.ok) return render(input.issueKey, input.accountId, null, applied.error);
  if (applied.pageEdited) await writeCase(applied.help);
  return render(input.issueKey, input.accountId, applied.note, null, applied.pageEdited);
}

export async function removeClaim(
  issueKey: string | null,
  accountId: string,
  claimId: string | null,
): Promise<PublicAssessment> {
  if (!issueKey || !claimId) return render(issueKey, accountId, null, "The claim id is not valid.");
  const loaded = await storedHelp(issueKey, accountId);
  if ("assessment" in loaded) return loaded.assessment;
  const removed = removeUnsourcedClaim({
    help: loaded.help,
    claimId,
    accountId,
    writerAccountIds: loaded.settings.writerAccountIds,
  });
  if (!removed.ok) return render(issueKey, accountId, null, removed.error);
  await writeCase(removed.help);
  return render(issueKey, accountId, `Removed ${claimId} from the sample article. Confluence was not edited.`);
}

export async function setSampleField(input: {
  issueKey: string | null;
  accountId: string;
  sourceIssueKey: string;
  text: string;
}): Promise<PublicAssessment> {
  if (!input.issueKey) return render(input.issueKey, input.accountId, null, "Open a Jira issue first.");
  const loaded = await storedHelp(input.issueKey, input.accountId);
  if ("assessment" in loaded) return loaded.assessment;
  const changed = changeSampleField({
    help: loaded.help,
    sourceIssueKey: input.sourceIssueKey,
    text: input.text,
    accountId: input.accountId,
    writerAccountIds: loaded.settings.writerAccountIds,
  });
  if (!changed.ok) return render(input.issueKey, input.accountId, null, changed.error);
  await writeCase(changed.help);
  return render(
    input.issueKey,
    input.accountId,
    "Updated the stored customer-visible change. Jira was not edited. A previous sign-off no longer matches.",
  );
}

export async function sign(issueKey: string | null, accountId: string): Promise<PublicAssessment> {
  if (!issueKey) return render(issueKey, accountId, null, "Open a Jira issue first.");
  const loaded = await storedHelp(issueKey, accountId);
  if ("assessment" in loaded) return loaded.assessment;
  const receiptResult = await latestReceipt(issueKey);
  if (receiptResult.error) return render(issueKey, accountId, null, receiptResult.error);
  const signed = signHelp({
    help: loaded.help,
    receipt: receiptResult.receipt,
    accountId,
    writerAccountIds: loaded.settings.writerAccountIds,
    signedAt: new Date().toISOString(),
  });
  if (!signed.ok) return render(issueKey, accountId, null, signed.error);
  if (signed.receipt.receiptHash !== receiptResult.receipt?.receiptHash) {
    await appendReceipt(issueKey, signed.receipt);
  }
  return render(issueKey, accountId, "Signed the current article version and shipped fields.");
}

export async function bumpPage(issueKey: string | null, accountId: string): Promise<PublicAssessment> {
  if (!issueKey) return render(issueKey, accountId, null, "Open a Jira issue first.");
  const loaded = await storedHelp(issueKey, accountId);
  if ("assessment" in loaded) return loaded.assessment;
  const bumped = bumpSamplePage({
    help: loaded.help,
    accountId,
    writerAccountIds: loaded.settings.writerAccountIds,
  });
  if (!bumped.ok) return render(issueKey, accountId, null, bumped.error);
  await writeCase(bumped.help);
  return render(issueKey, accountId, "Recorded a sample page edit. Confluence was not edited.");
}

export async function publishDecision(issueKey: string | null): Promise<TransitionDecision> {
  if (!issueKey) {
    return {
      result: false,
      errorMessage: "Customer Line blocked Publish. The transition has no issue key.",
    };
  }
  try {
    const settingsResult = await readSettings();
    const stored = await readCase(issueKey);
    let help = stored.help;
    if (stored.error) {
      return { result: false, errorMessage: `Customer Line blocked Publish. ${stored.error}` };
    }
    if (!help) {
      const live = await readLiveCase(issueKey, settingsResult.settings);
      if ("error" in live) {
        return { result: false, errorMessage: `Customer Line blocked Publish. ${live.error}` };
      }
      help = live;
    }
    const receiptResult = await latestReceipt(issueKey);
    if (receiptResult.error) {
      return { result: false, errorMessage: `Customer Line blocked Publish. ${receiptResult.error}` };
    }
    const assessment = present({
      help,
      issueKey,
      receipt: receiptResult.receipt,
      writerAccountIds: settingsResult.settings.writerAccountIds,
      accountId: "",
      confirmations: [],
      error: null,
      message: null,
      pageEdited: null,
    });
    if (assessment.verdict !== "passed") {
      return transitionDecision({
        verdict: assessment.verdict ?? "failed",
        rows: assessment.rows.map((row) => ({
          claimId: row.claimId,
          status: row.status,
          sentence: row.sentence,
          namedSourceIssueKey: null,
          sourceIssueKey: row.sourceIssueKey,
          fieldText: row.fieldText,
          resolution: null,
          resolvedAt: null,
          fixVersion: null,
          reasons: row.reasons,
        })),
        reasons: assessment.reasons,
        pageId: assessment.pageId,
        pageVersion: assessment.pageVersion,
        claimSetHash: assessment.claimSetHash,
        snapshot: null,
      });
    }
    return { result: true };
  } catch {
    return {
      result: false,
      errorMessage: "Customer Line blocked Publish. The check could not be read.",
    };
  }
}

export async function getProject(accountId: string): Promise<ProjectState> {
  try {
    const current = await readSettings();
    return projectState(current.settings, accountId, current.error, null);
  } catch {
    return projectState(
      { writerAccountIds: [], customerFieldId: "", claimFieldId: "" },
      accountId,
      "Customer Line could not read its stored settings.",
      null,
    );
  }
}

export async function addWriter(accountId: string): Promise<ProjectState> {
  if (!accountId) {
    return projectState(
      { writerAccountIds: [], customerFieldId: "", claimFieldId: "" },
      accountId,
      "Forge did not pass the signed-in user.",
      null,
    );
  }
  const current = await readSettings();
  if (current.settings.writerAccountIds.includes(accountId)) {
    return projectState(current.settings, accountId, current.error, "You are already a writer.");
  }
  if (current.settings.writerAccountIds.length >= WRITER_CAP) {
    return projectState(current.settings, accountId, "The writer list is full.", null);
  }
  const settings: Settings = {
    ...current.settings,
    writerAccountIds: [...current.settings.writerAccountIds, accountId],
  };
  await writeSettings(settings);
  const message = current.error
    ? "Stored settings were unreadable and were replaced. You are now a writer."
    : "You are a writer for this app. This list is not a Jira group. Anyone who can open this page can add their own account.";
  return projectState(settings, accountId, null, message);
}

export async function removeWriter(accountId: string): Promise<ProjectState> {
  if (!accountId) {
    return projectState(
      { writerAccountIds: [], customerFieldId: "", claimFieldId: "" },
      accountId,
      "Forge did not pass the signed-in user.",
      null,
    );
  }
  const current = await readSettings();
  const settings: Settings = {
    ...current.settings,
    writerAccountIds: current.settings.writerAccountIds.filter((id) => id !== accountId),
  };
  await writeSettings(settings);
  return projectState(settings, accountId, null, "Removed your account from the writer list.");
}

export async function saveFields(
  accountId: string,
  customerFieldId: unknown,
  claimFieldId: unknown,
): Promise<ProjectState> {
  const current = await readSettings();
  if (!isWriter(current.settings, accountId)) {
    return projectState(current.settings, accountId, "Add yourself as a writer before changing field ids.", null);
  }
  const customer = normalizeFieldId(customerFieldId);
  const claim = normalizeFieldId(claimFieldId);
  if (customer === null || claim === null) {
    return projectState(
      current.settings,
      accountId,
      "Field ids look like customfield_10050. Leave a box blank to clear it.",
      null,
    );
  }
  const settings: Settings = {
    ...current.settings,
    customerFieldId: customer,
    claimFieldId: claim,
  };
  await writeSettings(settings);
  return projectState(settings, accountId, null, "Saved the field ids. Sample issues do not use them.");
}

const AGENT_RULE =
  "Quote the claim id, the exact field text, and the field hash. Do not add words. Do not say the article is accurate, safe, or approved. If Teamwork Graph is not connected, say that. An unavailable graph is not a pass.";

export async function agentAssess(issueKey: string | null, accountId: string) {
  const assessment = await getPanel(issueKey, accountId);
  return {
    verdict: assessment.verdict,
    reasons: assessment.reasons,
    rows: assessment.rows,
    pageVersion: assessment.pageVersion,
    claimSetHash: assessment.claimSetHash,
    receiptCurrent: assessment.receiptCurrent,
    graphNote: assessment.graphNote,
    error: assessment.error,
    rule: AGENT_RULE,
  };
}

export async function agentExplain(issueKey: string | null, accountId: string) {
  const assessment = await getPanel(issueKey, accountId);
  return {
    verdict: assessment.verdict,
    failures: assessment.rows.filter((row) => row.status !== "match"),
    reasons: assessment.reasons,
    graphNote: assessment.graphNote,
    error: assessment.error,
    rule: AGENT_RULE,
  };
}

export async function agentApply(input: {
  issueKey: string | null;
  accountId: string;
  claimId: string | null;
  proposedSentence: string;
  confirmedFieldHash: string;
}) {
  const assessment = await applySentence(input);
  return {
    accepted: assessment.error === null && assessment.pageEdited !== null && assessment.message !== null,
    pageEdited: assessment.pageEdited === true,
    confluenceEdited: false,
    message: assessment.message,
    error: assessment.error,
    verdict: assessment.verdict,
    graphNote: assessment.graphNote,
    rule: "If pageEdited is false, the Confluence page was not changed. Do not say the article was published or approved.",
  };
}
