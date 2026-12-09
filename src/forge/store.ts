import { kvs } from "@forge/kvs";
import { extractCustomerSentences } from "../engine/parse";
import type { Receipt } from "../engine/types";
import type { FieldConfirmation, HelpCase, Settings } from "../case/types";

const SETTINGS_KEY = "settings";
const MAX_RECEIPTS = 20;

const EMPTY_SETTINGS: Settings = {
  writerAccountIds: [],
  customerFieldId: "",
  claimFieldId: "",
};

function caseKey(issueKey: string): string {
  return `case#${issueKey}`;
}

function receiptKey(issueKey: string): string {
  return `receipts#${issueKey}`;
}

function confirmKey(issueKey: string, claimId: string): string {
  return `confirm#${issueKey}#${claimId}`;
}

function isHelpCase(value: unknown): value is HelpCase {
  if (!value || typeof value !== "object") return false;
  const item = value as HelpCase;
  return (
    typeof item.issueKey === "string" &&
    typeof item.articleTitle === "string" &&
    typeof item.articleField === "string" &&
    typeof item.pageId === "string" &&
    typeof item.pageVersion === "number" &&
    typeof item.articleReadable === "boolean" &&
    Array.isArray(item.issues) &&
    (item.source === "sample" || item.source === "jira") &&
    (item.claimSearch === "sample-closed-set" ||
      item.claimSearch === "named-only" ||
      item.claimSearch === "claim-field")
  );
}

function isReceipt(value: unknown): value is Receipt {
  if (!value || typeof value !== "object") return false;
  const receipt = value as Receipt;
  return (
    receipt.verdict === "passed" &&
    typeof receipt.receiptHash === "string" &&
    typeof receipt.claimSetHash === "string" &&
    typeof receipt.issueKey === "string" &&
    typeof receipt.signedByAccountId === "string"
  );
}

function isConfirmation(value: unknown): value is FieldConfirmation {
  if (!value || typeof value !== "object") return false;
  const item = value as FieldConfirmation;
  return (
    typeof item.issueKey === "string" &&
    typeof item.claimId === "string" &&
    typeof item.fieldHash === "string" &&
    typeof item.accountId === "string" &&
    typeof item.confirmedAt === "string"
  );
}

function isSettings(value: unknown): value is Settings {
  if (!value || typeof value !== "object") return false;
  const item = value as Settings;
  return (
    Array.isArray(item.writerAccountIds) &&
    item.writerAccountIds.every((id) => typeof id === "string") &&
    typeof item.customerFieldId === "string" &&
    typeof item.claimFieldId === "string"
  );
}

export async function readSettings(): Promise<{ settings: Settings; error: string | null }> {
  const value = await kvs.get<unknown>(SETTINGS_KEY);
  if (value === undefined || value === null) {
    return { settings: { ...EMPTY_SETTINGS, writerAccountIds: [] }, error: null };
  }
  if (!isSettings(value)) {
    return {
      settings: { ...EMPTY_SETTINGS, writerAccountIds: [] },
      error: "Stored settings are unreadable.",
    };
  }
  return {
    settings: {
      writerAccountIds: [...value.writerAccountIds],
      customerFieldId: value.customerFieldId,
      claimFieldId: value.claimFieldId,
    },
    error: null,
  };
}

export async function writeSettings(settings: Settings): Promise<void> {
  await kvs.set(SETTINGS_KEY, settings);
}

export async function readCase(issueKey: string): Promise<{ help: HelpCase | null; error: string | null }> {
  const value = await kvs.get<unknown>(caseKey(issueKey));
  if (value === undefined || value === null) return { help: null, error: null };
  if (!isHelpCase(value)) {
    return { help: null, error: "Stored Customer Line data for this issue is unreadable." };
  }
  return { help: value, error: null };
}

export async function writeCase(help: HelpCase): Promise<void> {
  await kvs.set(caseKey(help.issueKey), help);
}

export async function deleteCase(issueKey: string): Promise<void> {
  await kvs.delete(caseKey(issueKey));
}

export async function latestReceipt(issueKey: string): Promise<{ receipt: Receipt | null; error: string | null }> {
  const value = await kvs.get<unknown>(receiptKey(issueKey));
  if (value === undefined || value === null) return { receipt: null, error: null };
  if (!Array.isArray(value) || value.some((item) => !isReceipt(item))) {
    return { receipt: null, error: "The stored sign-off is unreadable." };
  }
  return { receipt: value.at(-1) ?? null, error: null };
}

export async function appendReceipt(issueKey: string, receipt: Receipt): Promise<void> {
  const current = await latestReceipt(issueKey);
  const prior = current.receipt ? [current.receipt] : [];
  const value = await kvs.get<unknown>(receiptKey(issueKey));
  const stored = Array.isArray(value) ? value.filter(isReceipt) : prior;
  const next = [...stored, receipt].slice(-MAX_RECEIPTS);
  await kvs.set(receiptKey(issueKey), next);
}

export async function deleteReceipts(issueKey: string): Promise<void> {
  await kvs.delete(receiptKey(issueKey));
}

export async function readConfirmation(
  issueKey: string,
  claimId: string,
): Promise<FieldConfirmation | null> {
  const value = await kvs.get<unknown>(confirmKey(issueKey, claimId));
  return isConfirmation(value) ? value : null;
}

export async function writeConfirmation(confirmation: FieldConfirmation): Promise<void> {
  await kvs.set(confirmKey(confirmation.issueKey, confirmation.claimId), confirmation);
}

export async function deleteConfirmations(issueKey: string, articleField: string | null): Promise<void> {
  const claimIds = new Set(["ST-1", "ST-2", "ST-3"]);
  if (articleField) {
    for (const sentence of extractCustomerSentences(articleField).sentences) {
      claimIds.add(sentence.claimId);
    }
  }
  for (const claimId of claimIds) {
    await kvs.delete(confirmKey(issueKey, claimId));
  }
}

export async function readConfirmations(issueKey: string, help: HelpCase): Promise<FieldConfirmation[]> {
  const claimIds = new Set(extractCustomerSentences(help.articleField).sentences.map((sentence) => sentence.claimId));
  const confirmations: FieldConfirmation[] = [];
  for (const claimId of claimIds) {
    const confirmation = await readConfirmation(issueKey, claimId);
    if (confirmation) confirmations.push(confirmation);
  }
  return confirmations;
}
