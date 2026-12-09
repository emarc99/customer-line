import { normalizeClaimId, normalizeIssueKey } from "../case/keys";

export function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

export function accountIdFrom(value: unknown): string {
  const record = asRecord(value);
  if (typeof record.accountId === "string" && record.accountId.trim()) {
    return record.accountId.trim();
  }
  const principal = asRecord(record.principal);
  if (typeof principal.accountId === "string" && principal.accountId.trim()) {
    return principal.accountId.trim();
  }
  return "";
}

export function issueKeyFromExtension(context: unknown): string | null {
  const extension = asRecord(asRecord(context).extension);
  const issue = asRecord(extension.issue);
  return normalizeIssueKey(issue.key);
}

/**
 * Prefer the issue key Forge put on the action context.
 * A model-supplied key is used only when that context key is absent.
 * If both exist and differ, the context key wins.
 */
export function issueKeyForAction(payload: unknown): string | null {
  const record = asRecord(payload);
  const jira = asRecord(asRecord(record.context).jira);
  const fromContext = normalizeIssueKey(jira.issueKey) ?? normalizeIssueKey(String(jira.issueKey ?? ""));
  const fromInput = normalizeIssueKey(record.issueKey);
  if (fromContext) return fromContext;
  return fromInput;
}

export function stringField(payload: unknown, key: string): string {
  const value = asRecord(payload)[key];
  return typeof value === "string" ? value : "";
}

export function claimIdFrom(payload: unknown): string | null {
  return normalizeClaimId(asRecord(payload).claimId);
}
