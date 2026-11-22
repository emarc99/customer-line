import { compareSentenceToChange } from "./compare";
import { extractCustomerSentences } from "./parse";
import { buildSnapshot, claimSetHash, receiptIsCurrent } from "./receipt";
import { selectLatestShipped } from "./shipped";
import {
  MAX_ISSUES,
  type ClaimCheck,
  type Evaluation,
  type ExtractedSentence,
  type Receipt,
  type ShippedChange,
} from "./types";

export type EvaluationInput = {
  articleField: string | null;
  articleReadable: boolean;
  pageId: string | null;
  pageVersion: number | null;
  helpIssueKey: string;
  issues: ShippedChange[];
  receipt: Receipt | null;
};

/**
 * One verdict for the panel, the Rovo actions, and the Publish validator.
 * Passed requires every row to match and a current writer receipt.
 * Needs writer sign-off means every row matches and the receipt is missing or stale.
 * Failed means the table, a source, or a sentence is wrong.
 */
export function evaluateClaims(input: EvaluationInput): Evaluation {
  if (!input.articleReadable || input.articleField === null) {
    return failedEvaluation(input, [
      {
        claimId: "article",
        status: "unreadable",
        sentence: null,
        namedSourceIssueKey: null,
        sourceIssueKey: null,
        fieldText: null,
        resolution: null,
        resolvedAt: null,
        fixVersion: null,
        reasons: ["The signed-in user cannot read the help article."],
      },
    ], ["The help article cannot be read."]);
  }

  if (input.issues.length > MAX_ISSUES) {
    return failedEvaluation(input, [], [
      `More than ${MAX_ISSUES} issues were returned. The check stopped.`,
    ]);
  }

  const parsed = extractCustomerSentences(input.articleField);
  if (parsed.sentences.length === 0) {
    return failedEvaluation(input, [], parsed.errors);
  }

  const duplicateIds = new Set(
    parsed.sentences
      .map((sentence) => sentence.claimId)
      .filter((claimId, index, all) => all.indexOf(claimId) !== index),
  );

  const rows = parsed.sentences.map((sentence) =>
    checkSentence(sentence, input.issues, duplicateIds),
  );
  const rowReasons = rows.flatMap((row) =>
    row.status === "match" ? [] : row.reasons,
  );
  const reasons = [...parsed.errors, ...rowReasons];
  const allMatch = rows.every((row) => row.status === "match") && parsed.errors.length === 0;

  if (!allMatch || !input.pageId || input.pageVersion === null) {
    const extra = !input.pageId || input.pageVersion === null
      ? ["The Confluence page id or version is missing."]
      : [];
    return failedEvaluation(input, rows, [...reasons, ...extra]);
  }

  const snapshot = buildSnapshot({
    pageId: input.pageId,
    pageVersion: input.pageVersion,
    rows,
  });
  const hash = snapshot ? claimSetHash(snapshot) : null;
  const receipt = receiptIsCurrent(input.receipt, snapshot, input.helpIssueKey);

  if (receipt.current) {
    return {
      verdict: "passed",
      rows,
      reasons: ["Every customer sentence matches the shipped field, and the writer sign-off is current."],
      pageId: input.pageId,
      pageVersion: input.pageVersion,
      claimSetHash: hash,
      snapshot,
    };
  }

  return {
    verdict: "needs_sign_off",
    rows,
    reasons: receipt.reasons,
    pageId: input.pageId,
    pageVersion: input.pageVersion,
    claimSetHash: hash,
    snapshot,
  };
}

function checkSentence(
  sentence: ExtractedSentence,
  issues: ShippedChange[],
  duplicateIds: Set<string>,
): ClaimCheck {
  const base = {
    claimId: sentence.claimId,
    sentence: sentence.sentence,
    namedSourceIssueKey: sentence.namedSourceIssueKey,
    sourceIssueKey: null,
    fieldText: null,
    resolution: null,
    resolvedAt: null,
    fixVersion: null,
  };

  if (duplicateIds.has(sentence.claimId)) {
    return {
      ...base,
      status: "duplicate",
      reasons: [`${sentence.claimId} is duplicated in the claim table.`],
    };
  }

  const selected = selectLatestShipped(sentence.claimId, issues);
  if (!selected.change) {
    const unreadable = selected.reasons.some((reason) => reason.includes("cannot be read"));
    const notShipped = selected.reasons.some((reason) => reason.includes("No resolved issue"));
    return {
      ...base,
      sentence: unreadable ? null : sentence.sentence,
      status: unreadable ? "unreadable" : notShipped ? "not_shipped" : "no_source",
      reasons: withNamedSource(sentence, selected.reasons),
    };
  }

  const compared = compareSentenceToChange(sentence.sentence, selected.change);
  const reasons = withNamedSource(sentence, compared.reasons);
  if (sentence.namedSourceIssueKey && sentence.namedSourceIssueKey !== selected.change.issueKey) {
    reasons.push(
      `The table names ${sentence.namedSourceIssueKey}. The latest resolved issue is ${selected.change.issueKey}.`,
    );
  }

  return {
    claimId: sentence.claimId,
    status: compared.match ? "match" : "mismatch",
    sentence: sentence.sentence,
    namedSourceIssueKey: sentence.namedSourceIssueKey,
    sourceIssueKey: selected.change.issueKey,
    fieldText: selected.change.customerVisibleChange,
    resolution: selected.change.resolution,
    resolvedAt: selected.change.resolvedAt,
    fixVersion: selected.change.fixVersion,
    reasons,
  };
}

function withNamedSource(sentence: ExtractedSentence, reasons: string[]): string[] {
  if (!sentence.namedSourceIssueKey) return reasons;
  return reasons;
}

function failedEvaluation(
  input: EvaluationInput,
  rows: ClaimCheck[],
  reasons: string[],
): Evaluation {
  return {
    verdict: "failed",
    rows,
    reasons: reasons.length > 0 ? reasons : ["The claim check failed."],
    pageId: input.pageId,
    pageVersion: input.pageVersion,
    claimSetHash: null,
    snapshot: null,
  };
}
