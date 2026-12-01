import { fieldHash } from "../engine/compare";
import { evaluateClaims } from "../engine/evaluate";
import type { ClaimCheck, Evaluation, Receipt } from "../engine/types";
import { graphLookup } from "./graph";
import type { FieldConfirmation, HelpCase, PublicAssessment, PublicRow } from "./types";

export const NAMED_ONLY_REASON =
  "No claim-id field is configured. A live pass is blocked because a newer shipment might not be named in the table.";

export function evaluateHelp(help: HelpCase, receipt: Receipt | null): Evaluation {
  const evaluation = evaluateClaims({
    articleField: help.articleField,
    articleReadable: help.articleReadable,
    pageId: help.pageId,
    pageVersion: help.pageVersion,
    helpIssueKey: help.issueKey,
    issues: help.issues,
    receipt,
  });
  if (help.claimSearch !== "named-only") return evaluation;
  const reasons = [NAMED_ONLY_REASON, ...evaluation.reasons];
  if (evaluation.verdict === "failed") return { ...evaluation, reasons };
  return {
    ...evaluation,
    verdict: "failed",
    snapshot: null,
    claimSetHash: null,
    reasons,
  };
}

function rowConfirmed(
  help: HelpCase,
  row: ClaimCheck,
  accountId: string,
  confirmations: readonly FieldConfirmation[],
): boolean {
  if (!row.fieldText || !accountId) return false;
  const expected = fieldHash(row.fieldText);
  return confirmations.some(
    (item) =>
      item.issueKey === help.issueKey &&
      item.claimId === row.claimId &&
      item.accountId === accountId &&
      item.fieldHash === expected,
  );
}

function toPublicRow(
  help: HelpCase,
  row: ClaimCheck,
  accountId: string,
  confirmations: readonly FieldConfirmation[],
): PublicRow {
  return {
    claimId: row.claimId,
    status: row.status,
    sentence: row.sentence,
    sourceIssueKey: row.sourceIssueKey,
    fieldText: row.fieldText,
    fieldHash: row.fieldText ? fieldHash(row.fieldText) : null,
    reasons: row.reasons,
    confirmedByYou: rowConfirmed(help, row, accountId, confirmations),
  };
}

export function present(input: {
  help: HelpCase | null;
  issueKey: string;
  receipt: Receipt | null;
  writerAccountIds: readonly string[];
  accountId: string;
  confirmations: readonly FieldConfirmation[];
  error: string | null;
  message: string | null;
  pageEdited: boolean | null;
}): PublicAssessment {
  const graph = graphLookup();
  const isWriter = Boolean(input.accountId) && input.writerAccountIds.includes(input.accountId);
  if (!input.help) {
    return {
      issueKey: input.issueKey,
      articleTitle: null,
      source: "missing",
      claimSearch: null,
      verdict: null,
      reasons: [],
      rows: [],
      pageId: null,
      pageVersion: null,
      claimSetHash: null,
      receiptHash: null,
      receiptCurrent: false,
      graphStatus: graph.status,
      graphNote: graph.note,
      isWriter,
      error: input.error,
      message: input.message,
      pageEdited: input.pageEdited,
    };
  }

  const help = input.help;
  const evaluation = evaluateHelp(help, input.receipt);
  return {
    issueKey: input.help.issueKey,
    articleTitle: input.help.articleTitle,
    source: input.help.source,
    claimSearch: input.help.claimSearch,
    verdict: evaluation.verdict,
    reasons: evaluation.reasons,
    rows: evaluation.rows.map((row) => toPublicRow(help, row, input.accountId, input.confirmations)),
    pageId: evaluation.pageId,
    pageVersion: evaluation.pageVersion,
    claimSetHash: evaluation.claimSetHash,
    receiptHash: input.receipt?.receiptHash ?? null,
    receiptCurrent: evaluation.verdict === "passed",
    graphStatus: graph.status,
    graphNote: graph.note,
    isWriter,
    error: input.error,
    message: input.message,
    pageEdited: input.pageEdited,
  };
}
