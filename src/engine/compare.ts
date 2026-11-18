import { sha256 } from "./hash";
import { normalizeCustomerText } from "./normalize";
import type { ProposalDecision, ShippedChange } from "./types";

export function fieldHash(fieldText: string): string {
  return sha256(normalizeCustomerText(fieldText));
}

/**
 * The article sentence matches the shipped field only after Unicode
 * normalization and collapsed whitespace. Extra words fail. Instructions
 * inside either string are compared as characters, not obeyed.
 */
export function compareSentenceToChange(
  sentence: string,
  change: ShippedChange,
): { match: boolean; reasons: string[] } {
  if (!change.readable) {
    return {
      match: false,
      reasons: [`${change.issueKey} cannot be read by the signed-in user.`],
    };
  }
  if (!change.resolution || !change.resolvedAt) {
    return {
      match: false,
      reasons: [`${change.issueKey} is not a resolved shipment with a resolution time.`],
    };
  }
  const left = normalizeCustomerText(sentence);
  const right = normalizeCustomerText(change.customerVisibleChange);
  if (!right) {
    return {
      match: false,
      reasons: [`${change.issueKey} has an empty customer-visible change field.`],
    };
  }
  if (left === right) {
    return {
      match: true,
      reasons: [`The customer sentence matches ${change.issueKey}.`],
    };
  }
  return {
    match: false,
    reasons: [
      `The customer sentence does not match the customer-visible change on ${change.issueKey}.`,
    ],
  };
}

/**
 * A Rovo proposal is accepted only when the proposed characters match the
 * current field and the caller confirms the hash of that field.
 * accountId is the signed-in user. Inputs are not used for authorization.
 */
export function acceptProposedSentence(input: {
  proposal: string;
  fieldText: string;
  confirmedFieldHash: string;
  accountId: string;
  writerAccountIds: readonly string[];
}): ProposalDecision {
  const reasons: string[] = [];
  const accountId = input.accountId.trim();
  if (!accountId) {
    reasons.push("The signed-in user is missing.");
  } else if (!input.writerAccountIds.includes(accountId)) {
    reasons.push("The signed-in user is not in the writer group.");
  }

  const expected = fieldHash(input.fieldText);
  const proposed = normalizeCustomerText(input.proposal);
  const shipped = normalizeCustomerText(input.fieldText);
  if (!shipped) {
    reasons.push("The shipped field is empty.");
  } else if (proposed !== shipped) {
    reasons.push("The proposal is not the shipped sentence.");
  }
  if (input.confirmedFieldHash.trim().toLowerCase() !== expected) {
    reasons.push("The confirmed hash is not the hash of the current field.");
  }

  if (reasons.length > 0 || !shipped) {
    return { accepted: false, reasons };
  }
  return { accepted: true, sentence: shipped, fieldHash: expected };
}
