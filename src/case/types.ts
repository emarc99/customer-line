import type { GraphLookup, Receipt, RowStatus, ShippedChange, Verdict } from "../engine/types";

export type ClaimSearch = "sample-closed-set" | "named-only" | "claim-field";

export type HelpCase = {
  issueKey: string;
  articleTitle: string;
  pageId: string;
  pageVersion: number;
  articleField: string;
  articleReadable: boolean;
  issues: ShippedChange[];
  source: "sample" | "jira";
  claimSearch: ClaimSearch;
};

export type FieldConfirmation = {
  issueKey: string;
  claimId: string;
  fieldHash: string;
  accountId: string;
  confirmedAt: string;
};

export type Settings = {
  writerAccountIds: string[];
  customerFieldId: string;
  claimFieldId: string;
};

export type PublicRow = {
  claimId: string;
  status: RowStatus;
  sentence: string | null;
  sourceIssueKey: string | null;
  fieldText: string | null;
  fieldHash: string | null;
  reasons: string[];
  confirmedByYou: boolean;
};

export type PublicAssessment = {
  issueKey: string;
  articleTitle: string | null;
  source: "sample" | "jira" | "missing";
  claimSearch: ClaimSearch | null;
  verdict: Verdict | null;
  reasons: string[];
  rows: PublicRow[];
  pageId: string | null;
  pageVersion: number | null;
  claimSetHash: string | null;
  receiptHash: string | null;
  receiptCurrent: boolean;
  graphStatus: GraphLookup["status"];
  graphNote: string;
  isWriter: boolean;
  error: string | null;
  message: string | null;
  /** True only when the sample article text changed. Never means Confluence was edited. */
  pageEdited: boolean | null;
};

export type { Receipt };
