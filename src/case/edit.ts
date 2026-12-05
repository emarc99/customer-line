import { extractCustomerSentences } from "../engine/parse";
import { normalizeCustomerText } from "../engine/normalize";

type HeaderKind = "claim" | "sentence" | "source" | "other";

function headerKind(cell: string): HeaderKind {
  const name = cell.toLowerCase().replace(/[^a-z]/g, "");
  if (name === "claim" || name === "claimid") return "claim";
  if (name.includes("sentence")) return "sentence";
  if (name === "source" || name === "sourceissue" || name === "jiraissue" || name === "issue") {
    return "source";
  }
  return "other";
}

function isMarkdownRow(line: string): boolean {
  return line.startsWith("|") && line.endsWith("|") && line.length > 2;
}

function splitMarkdownRow(line: string): string[] {
  return line.slice(1, -1).split("|").map((cell) => cell.trim());
}

function isSeparator(line: string): boolean {
  if (!isMarkdownRow(line)) return false;
  const cells = splitMarkdownRow(line);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function joinRow(cells: string[]): string {
  return `| ${cells.join(" | ")} |`;
}

type LocatedTable = {
  lines: string[];
  headerIndex: number;
  claimIndex: number;
  sentenceIndex: number;
};

function locate(article: string): LocatedTable | { error: string } {
  if (article.includes("<table")) {
    return {
      error: "This build does not edit a Confluence page. Paste the shipped sentence into the claim table.",
    };
  }
  const lines = article.replace(/\r\n/g, "\n").split("\n");
  for (let index = 0; index < lines.length - 1; index += 1) {
    if (!isMarkdownRow(lines[index]) || !isSeparator(lines[index + 1])) continue;
    const kinds = splitMarkdownRow(lines[index]).map(headerKind);
    const claimIndex = kinds.indexOf("claim");
    const sentenceIndex = kinds.indexOf("sentence");
    if (claimIndex < 0 || sentenceIndex < 0) {
      return { error: "The claim table is missing a claim column or a sentence column." };
    }
    return { lines, headerIndex: index, claimIndex, sentenceIndex };
  }
  return { error: "The article field has no claim table." };
}

function dataIndexes(lines: string[], headerIndex: number): number[] {
  const indexes: number[] = [];
  for (let index = headerIndex + 2; index < lines.length; index += 1) {
    if (!isMarkdownRow(lines[index])) break;
    indexes.push(index);
  }
  return indexes;
}

export function replaceClaimSentence(
  article: string,
  claimId: string,
  sentence: string,
): { article: string } | { error: string } {
  const cleaned = sentence.trim();
  if (!cleaned) return { error: "The shipped sentence is empty." };
  if (/[|\r\n]/.test(cleaned)) {
    return { error: "The shipped sentence has a character the claim table cannot store." };
  }
  const located = locate(article);
  if ("error" in located) return located;

  const hits = dataIndexes(located.lines, located.headerIndex).filter((index) => {
    return splitMarkdownRow(located.lines[index])[located.claimIndex] === claimId;
  });
  if (hits.length !== 1) {
    return { error: hits.length === 0 ? `${claimId} is not in the claim table.` : `${claimId} appears more than once.` };
  }

  const cells = splitMarkdownRow(located.lines[hits[0]]);
  cells[located.sentenceIndex] = cleaned;
  located.lines[hits[0]] = joinRow(cells);
  const next = located.lines.join("\n");
  const parsed = extractCustomerSentences(next);
  const row = parsed.sentences.find((item) => item.claimId === claimId);
  if (!row || normalizeCustomerText(row.sentence) !== normalizeCustomerText(cleaned)) {
    return { error: "The claim table could not be updated." };
  }
  return { article: next };
}

export function removeClaimRow(
  article: string,
  claimId: string,
): { article: string } | { error: string } {
  const located = locate(article);
  if ("error" in located) return located;
  const indexes = dataIndexes(located.lines, located.headerIndex);
  const hits = indexes.filter((index) => splitMarkdownRow(located.lines[index])[located.claimIndex] === claimId);
  if (hits.length !== 1) {
    return { error: hits.length === 0 ? `${claimId} is not in the claim table.` : `${claimId} appears more than once.` };
  }
  if (indexes.length < 2) return { error: "The claim table would be empty." };

  located.lines.splice(hits[0], 1);
  const next = located.lines.join("\n");
  const parsed = extractCustomerSentences(next);
  if (parsed.sentences.some((item) => item.claimId === claimId) || parsed.sentences.length === 0) {
    return { error: "The claim row could not be removed." };
  }
  return { article: next };
}
