import { canonicalJson, sha256 } from "./hash";
import {
  ENGINE_VERSION,
  type ClaimCheck,
  type ClaimSnapshot,
  type Receipt,
} from "./types";

export function buildSnapshot(input: {
  pageId: string;
  pageVersion: number;
  rows: ClaimCheck[];
}): ClaimSnapshot | null {
  if (input.rows.some((row) => row.status !== "match")) return null;
  const claims = input.rows.map((row) => ({
    claimId: row.claimId,
    sentence: row.sentence ?? "",
    sourceIssueKey: row.sourceIssueKey ?? "",
    fieldText: row.fieldText ?? "",
    resolution: row.resolution,
    resolvedAt: row.resolvedAt,
    fixVersion: row.fixVersion,
  }));
  return {
    pageId: input.pageId,
    pageVersion: input.pageVersion,
    claims,
  };
}

export function claimSetHash(snapshot: ClaimSnapshot): string {
  return sha256(canonicalJson(snapshot));
}

export function signReceipt(input: {
  issueKey: string;
  snapshot: ClaimSnapshot;
  accountId: string;
  writerAccountIds: readonly string[];
  signedAt: string;
}): { receipt: Receipt } | { error: string } {
  const accountId = input.accountId.trim();
  if (!accountId || !input.writerAccountIds.includes(accountId)) {
    return { error: "The signed-in user is not in the writer group." };
  }
  if (!input.snapshot.pageId || !Number.isInteger(input.snapshot.pageVersion)) {
    return { error: "The article version is missing." };
  }
  if (input.snapshot.claims.length === 0) {
    return { error: "There is no matching claim to sign." };
  }

  const body = {
    issueKey: input.issueKey,
    pageId: input.snapshot.pageId,
    pageVersion: input.snapshot.pageVersion,
    claimSetHash: claimSetHash(input.snapshot),
    verdict: "passed" as const,
    passedClaimIds: input.snapshot.claims.map((claim) => claim.claimId),
    signedByAccountId: accountId,
    signedAt: input.signedAt,
    engineVersion: ENGINE_VERSION,
  };
  const receiptHash = sha256(canonicalJson(body));
  return { receipt: { ...body, receiptHash } };
}

export function receiptIsCurrent(
  receipt: Receipt | null,
  snapshot: ClaimSnapshot | null,
  issueKey: string,
): { current: boolean; reasons: string[] } {
  if (!receipt || !snapshot) {
    return {
      current: false,
      reasons: ["No writer sign-off covers this article version and these fields."],
    };
  }
  const reasons: string[] = [];
  if (receipt.issueKey !== issueKey) reasons.push("The sign-off is for a different issue.");
  if (receipt.pageId !== snapshot.pageId) reasons.push("The sign-off is for a different page.");
  if (receipt.pageVersion !== snapshot.pageVersion) {
    reasons.push("The page version changed after the sign-off.");
  }
  const hash = claimSetHash(snapshot);
  if (receipt.claimSetHash !== hash) {
    reasons.push("A shipped field or customer sentence changed after the sign-off.");
  }
  if (receipt.engineVersion !== ENGINE_VERSION) {
    reasons.push("The sign-off was made by a different checker version.");
  }
  const expected = sha256(
    canonicalJson({
      issueKey: receipt.issueKey,
      pageId: receipt.pageId,
      pageVersion: receipt.pageVersion,
      claimSetHash: receipt.claimSetHash,
      verdict: receipt.verdict,
      passedClaimIds: receipt.passedClaimIds,
      signedByAccountId: receipt.signedByAccountId,
      signedAt: receipt.signedAt,
      engineVersion: receipt.engineVersion,
    }),
  );
  if (receipt.receiptHash !== expected) {
    reasons.push("The sign-off hash does not match its contents.");
  }
  return { current: reasons.length === 0, reasons };
}
