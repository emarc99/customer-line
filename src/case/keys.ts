const ISSUE_KEY = /^[A-Z][A-Z0-9]+-\d+$/;
const FIELD_ID = /^customfield_\d+$/;
const CLAIM_ID = /^[A-Za-z][A-Za-z0-9]*-[A-Za-z0-9]+$/;

export function normalizeIssueKey(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const key = value.trim().toUpperCase();
  return ISSUE_KEY.test(key) ? key : null;
}

export function normalizeClaimId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const claimId = value.trim();
  return CLAIM_ID.test(claimId) ? claimId : null;
}

/** Empty string clears the setting. null means the text is not a field id. */
export function normalizeFieldId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim().toLowerCase();
  if (!id) return "";
  return FIELD_ID.test(id) ? id : null;
}
