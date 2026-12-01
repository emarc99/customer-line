import type { ShippedChange } from "../engine/types";
import { normalizeIssueKey } from "./keys";
import type { HelpCase } from "./types";

export const SAMPLE_ARTICLE_TITLE = "Reset your password";
export const STALE_RESET = "The reset link expires in 24 hours.";
export const SHIPPED_RESET = "The reset link expires in 15 minutes.";
export const EMAIL_LINE = "We email a link. We do not choose the new password.";
export const MOBILE_LINE = "You can reset a password from the mobile app.";

export const SAMPLE_ARTICLE = [
  "| Claim | Sentence customers read | Source |",
  "| --- | --- | --- |",
  `| ST-1 | ${STALE_RESET} | HELP-31 |`,
  `| ST-2 | ${EMAIL_LINE} | HELP-12 |`,
  `| ST-3 | ${MOBILE_LINE} |  |`,
].join("\n");

const SAMPLE_ISSUES: ShippedChange[] = [
  {
    issueKey: "HELP-31",
    claimId: "ST-1",
    customerVisibleChange: SHIPPED_RESET,
    resolution: "Done",
    resolvedAt: "2026-12-02T09:00:00.000Z",
    fixVersion: "2.4",
    readable: true,
  },
  {
    issueKey: "HELP-12",
    claimId: "ST-2",
    customerVisibleChange: EMAIL_LINE,
    resolution: "Done",
    resolvedAt: "2026-10-02T09:00:00.000Z",
    fixVersion: "2.1",
    readable: true,
  },
];

export function createPasswordResetCase(issueKey: string): HelpCase {
  const key = normalizeIssueKey(issueKey);
  if (!key) {
    throw new Error("Issue key is not valid.");
  }
  return {
    issueKey: key,
    articleTitle: SAMPLE_ARTICLE_TITLE,
    pageId: "sample-reset-article",
    pageVersion: 3,
    articleField: SAMPLE_ARTICLE,
    articleReadable: true,
    issues: SAMPLE_ISSUES.map((issue) => ({ ...issue })),
    source: "sample",
    claimSearch: "sample-closed-set",
  };
}
