import type { ShippedChange } from "./types";

const ISSUE_KEY = /^[A-Z][A-Z0-9]+-\d+$/;

/**
 * Facts taken from one Jira issue. The customer-visible change is the sentence
 * the article must match. Fix version and resolution describe the shipment.
 * They are not a substitute for that sentence.
 */
export function extractShippedChange(input: {
  issueKey: string;
  claimId: string;
  customerVisibleChange: unknown;
  resolution: unknown;
  resolvedAt: unknown;
  fixVersion: unknown;
  readable: boolean;
}): ShippedChange {
  return {
    issueKey: input.issueKey.trim(),
    claimId: input.claimId.trim(),
    customerVisibleChange: readPlainText(input.customerVisibleChange),
    resolution: readName(input.resolution),
    resolvedAt: typeof input.resolvedAt === "string" && input.resolvedAt.trim()
      ? input.resolvedAt.trim()
      : null,
    fixVersion: readFixVersion(input.fixVersion),
    readable: input.readable,
  };
}

export function isIssueKey(value: string): boolean {
  return ISSUE_KEY.test(value.trim());
}

/**
 * Latest resolved issue for a claim. Latest means the latest resolution
 * timestamp. A tie fails closed so the checker does not pick one.
 * An unreadable issue for the same claim also fails closed: an older
 * readable issue must not stand in for a newer one the user cannot see.
 */
export function selectLatestShipped(
  claimId: string,
  issues: ShippedChange[],
): { change: ShippedChange | null; reasons: string[] } {
  const related = issues.filter((issue) => issue.claimId === claimId);
  if (related.length === 0) {
    return {
      change: null,
      reasons: [`No issue carries claim ${claimId}.`],
    };
  }
  if (related.some((issue) => !issue.readable)) {
    return {
      change: null,
      reasons: [`A source issue for ${claimId} cannot be read by the signed-in user.`],
    };
  }

  const resolved = related.filter((issue) => issue.resolution && issue.resolvedAt);
  if (resolved.length === 0) {
    return {
      change: null,
      reasons: [`No resolved issue with a resolution time carries claim ${claimId}.`],
    };
  }

  const ranked = [...resolved].sort((a, b) => {
    const byTime = (b.resolvedAt ?? "").localeCompare(a.resolvedAt ?? "");
    if (byTime !== 0) return byTime;
    return a.issueKey.localeCompare(b.issueKey);
  });
  const latest = ranked[0];
  const ties = ranked.filter((issue) => issue.resolvedAt === latest.resolvedAt);
  if (ties.length > 1) {
    return {
      change: null,
      reasons: [
        `${ties.map((issue) => issue.issueKey).join(" and ")} share the latest resolution time for ${claimId}.`,
      ],
    };
  }
  return { change: latest, reasons: [] };
}

function readPlainText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map((item) => readPlainText(item)).filter(Boolean).join(" ");
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (record.type === "doc" || record.type === "paragraph" || record.type === "text") {
      return adfToText(record);
    }
    if (typeof record.value === "string") return record.value;
    if (typeof record.name === "string") return record.name;
  }
  return "";
}

function adfToText(node: Record<string, unknown>): string {
  if (typeof node.text === "string") return node.text;
  if (!Array.isArray(node.content)) return "";
  return node.content
    .map((child) => (child && typeof child === "object" ? adfToText(child as Record<string, unknown>) : ""))
    .filter(Boolean)
    .join(" ");
}

function readName(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (value && typeof value === "object") {
    const name = (value as { name?: unknown }).name;
    if (typeof name === "string" && name.trim()) return name.trim();
  }
  return null;
}

function readFixVersion(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (Array.isArray(value)) {
    const names = value
      .map((item) => readName(item) ?? (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean);
    return names.length > 0 ? names.join(", ") : null;
  }
  return readName(value);
}
