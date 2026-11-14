import { MAX_CLAIMS, type ExtractedSentence, type ParseResult } from "./types";

const CLAIM_ID = /^[A-Za-z][A-Za-z0-9]*-[A-Za-z0-9]+$/;

type HeaderKind = "claim" | "sentence" | "source" | "other";

/**
 * Pull customer-facing sentences out of a claim table.
 * Accepts a Markdown table or a Confluence storage-format table.
 * A missing claim or sentence column fails closed and returns no sentences.
 * Text inside a cell is data, including text that looks like an instruction.
 */
export function extractCustomerSentences(articleField: string): ParseResult {
  const trimmed = articleField.trim();
  if (!trimmed) {
    return { sentences: [], errors: ["The article field is empty."] };
  }

  const table = trimmed.includes("<table")
    ? parseStorageTable(trimmed)
    : parseMarkdownTable(trimmed);

  if (!table) {
    return {
      sentences: [],
      errors: ["The article field has no claim table."],
    };
  }

  return finishTable(table.headers, table.rows);
}

function finishTable(headers: string[], rows: string[][]): ParseResult {
  const kinds = headers.map(headerKind);
  const claimIndex = kinds.indexOf("claim");
  const sentenceIndex = kinds.indexOf("sentence");
  if (claimIndex < 0 || sentenceIndex < 0) {
    return {
      sentences: [],
      errors: ["The claim table is missing a claim column or a sentence column."],
    };
  }
  const sourceIndex = kinds.indexOf("source");

  if (rows.length === 0) {
    return { sentences: [], errors: ["The claim table has no rows."] };
  }
  if (rows.length > MAX_CLAIMS) {
    return {
      sentences: [],
      errors: [`The claim table has more than ${MAX_CLAIMS} rows.`],
    };
  }

  const errors: string[] = [];
  const sentences: ExtractedSentence[] = [];
  const seen = new Map<string, number>();

  for (const row of rows) {
    if (row.length !== headers.length) {
      return {
        sentences: [],
        errors: ["A claim row does not have the same number of cells as the header."],
      };
    }
    const claimId = row[claimIndex].trim();
    const sentence = row[sentenceIndex].trim();
    const named = sourceIndex >= 0 ? row[sourceIndex].trim() : "";
    if (!CLAIM_ID.test(claimId)) {
      return {
        sentences: [],
        errors: [
          `A claim id is not in the form ST-1. The cell was kept as data and the table was rejected.`,
        ],
      };
    }
    if (!sentence) {
      return {
        sentences: [],
        errors: [`${claimId} has an empty customer sentence.`],
      };
    }
    seen.set(claimId, (seen.get(claimId) ?? 0) + 1);
    sentences.push({
      claimId,
      sentence,
      namedSourceIssueKey: named || null,
    });
  }

  for (const [claimId, count] of seen) {
    if (count > 1) {
      errors.push(`${claimId} appears ${count} times. Claim ids must be unique.`);
    }
  }

  return { sentences, errors };
}

function headerKind(cell: string): HeaderKind {
  const name = cell.toLowerCase().replace(/[^a-z]/g, "");
  if (name === "claim" || name === "claimid") return "claim";
  if (name.includes("sentence")) return "sentence";
  if (name === "source" || name === "sourceissue" || name === "jiraissue" || name === "issue") {
    return "source";
  }
  return "other";
}

function parseMarkdownTable(text: string): { headers: string[]; rows: string[][] } | null {
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  for (let i = 0; i < lines.length - 1; i += 1) {
    if (!isMarkdownRow(lines[i]) || !isSeparator(lines[i + 1])) continue;
    const headers = splitMarkdownRow(lines[i]);
    const rows: string[][] = [];
    for (let j = i + 2; j < lines.length; j += 1) {
      if (!isMarkdownRow(lines[j])) break;
      rows.push(splitMarkdownRow(lines[j]));
    }
    return { headers, rows };
  }
  return null;
}

function isMarkdownRow(line: string): boolean {
  return line.startsWith("|") && line.endsWith("|") && line.length > 2;
}

function isSeparator(line: string): boolean {
  if (!isMarkdownRow(line)) return false;
  const cells = splitMarkdownRow(line);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell.trim()));
}

function splitMarkdownRow(line: string): string[] {
  const inner = line.slice(1, line.endsWith("|") ? -1 : undefined);
  return inner.split("|").map((cell) => cell.trim());
}

function parseStorageTable(text: string): { headers: string[]; rows: string[][] } | null {
  const tableMatch = text.match(/<table\b[^>]*>([\s\S]*?)<\/table>/i);
  if (!tableMatch) return null;
  const rowMatches = tableMatch[1].match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) ?? [];
  const parsed = rowMatches.map(extractCells).filter((cells) => cells.length > 0);
  if (parsed.length === 0) return null;
  const [headers, ...rows] = parsed;
  return { headers, rows };
}

function extractCells(rowHtml: string): string[] {
  const cells = rowHtml.match(/<t[hd]\b[^>]*>[\s\S]*?<\/t[hd]>/gi) ?? [];
  return cells.map((cell) => decodeBasicEntities(stripTags(cell)).replace(/\s+/g, " ").trim());
}

function stripTags(value: string): string {
  return value.replace(/<[^>]+>/g, "");
}

function decodeBasicEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
}
