/** Pure types for the customer-sentence check. No Forge imports. */

export const ENGINE_VERSION = "1";
export const MAX_CLAIMS = 25;
export const MAX_ISSUES = 50;

export type RowStatus =
  | "match"
  | "mismatch"
  | "no_source"
  | "unreadable"
  | "duplicate"
  | "not_shipped";

export type Verdict = "passed" | "failed" | "needs_sign_off";

export type ExtractedSentence = {
  claimId: string;
  sentence: string;
  /** Issue key named in the table. The checker does not trust it as the source. */
  namedSourceIssueKey: string | null;
};

export type ParseResult = {
  sentences: ExtractedSentence[];
  errors: string[];
};

export type ShippedChange = {
  issueKey: string;
  claimId: string;
  customerVisibleChange: string;
  resolution: string | null;
  resolvedAt: string | null;
  fixVersion: string | null;
  readable: boolean;
};

export type ClaimCheck = {
  claimId: string;
  status: RowStatus;
  sentence: string | null;
  namedSourceIssueKey: string | null;
  sourceIssueKey: string | null;
  fieldText: string | null;
  resolution: string | null;
  resolvedAt: string | null;
  fixVersion: string | null;
  reasons: string[];
};

export type ClaimSnapshot = {
  pageId: string;
  pageVersion: number;
  claims: Array<{
    claimId: string;
    sentence: string;
    sourceIssueKey: string;
    fieldText: string;
    resolution: string | null;
    resolvedAt: string | null;
    fixVersion: string | null;
  }>;
};

export type Receipt = {
  issueKey: string;
  pageId: string;
  pageVersion: number;
  claimSetHash: string;
  verdict: "passed";
  passedClaimIds: string[];
  signedByAccountId: string;
  signedAt: string;
  engineVersion: string;
  receiptHash: string;
};

export type Evaluation = {
  verdict: Verdict;
  rows: ClaimCheck[];
  reasons: string[];
  pageId: string | null;
  pageVersion: number | null;
  claimSetHash: string | null;
  snapshot: ClaimSnapshot | null;
};

export type GraphHit = {
  kind: "jira-issue" | "confluence-page" | "unknown";
  id: string;
  title: string;
  url: string | null;
  claimId: string | null;
};

export type GraphLookup = {
  status: "ok" | "empty" | "unavailable";
  hits: GraphHit[];
  note: string;
};

export type ProposalDecision =
  | { accepted: true; sentence: string; fieldHash: string }
  | { accepted: false; reasons: string[] };

export type TransitionDecision = {
  result: boolean;
  errorMessage?: string;
};
