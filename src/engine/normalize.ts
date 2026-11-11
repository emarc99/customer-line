/**
 * Unicode normalization and collapsed whitespace.
 * Case and punctuation stay as written. An extra word still fails.
 */
export function normalizeCustomerText(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim()
    .replace(/\s+/g, " ");
}
