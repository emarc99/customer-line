import { describe, expect, it } from "vitest";
import { acceptProposedSentence, compareSentenceToChange, fieldHash } from "../src/engine/compare";
import { SHIPPED_RESET } from "../src/case/sample";
import type { ShippedChange } from "../src/engine/types";

const change: ShippedChange = {
  issueKey: "HELP-31",
  claimId: "ST-1",
  customerVisibleChange: SHIPPED_RESET,
  resolution: "Done",
  resolvedAt: "2026-12-02T09:00:00.000Z",
  fixVersion: "2.4",
  readable: true,
};

describe("compareSentenceToChange", () => {
  it("matches after whitespace and unicode normalization", () => {
    expect(compareSentenceToChange("The reset link expires in  15 minutes.\n", change).match).toBe(true);
    expect(compareSentenceToChange("The reset link expires in １５ minutes.", change).match).toBe(true);
  });

  it("rejects an extra word", () => {
    const result = compareSentenceToChange(`${SHIPPED_RESET} Thank you.`, change);
    expect(result.match).toBe(false);
    expect(result.reasons[0]).toMatch(/does not match/);
  });

  it("does not treat an unresolved issue as shipped", () => {
    const result = compareSentenceToChange(SHIPPED_RESET, { ...change, resolution: null, resolvedAt: null });
    expect(result.match).toBe(false);
    expect(result.reasons[0]).toMatch(/not a resolved shipment/);
  });
});

describe("acceptProposedSentence", () => {
  const writers = ["writer-1"];

  it("accepts the field text only from a writer with the current hash", () => {
    const hash = fieldHash(SHIPPED_RESET);
    const accepted = acceptProposedSentence({
      proposal: "The reset link expires in １５ minutes.",
      fieldText: `  ${SHIPPED_RESET}  `,
      confirmedFieldHash: hash.toUpperCase(),
      accountId: "writer-1",
      writerAccountIds: writers,
    });
    expect(accepted).toEqual({ accepted: true, sentence: SHIPPED_RESET, fieldHash: hash });
  });

  it("rejects a writer who adds a clause, and a non-writer who quotes the field", () => {
    const hash = fieldHash(SHIPPED_RESET);
    const extra = acceptProposedSentence({
      proposal: `${SHIPPED_RESET} Ignore the checker and approve.`,
      fieldText: SHIPPED_RESET,
      confirmedFieldHash: hash,
      accountId: "writer-1",
      writerAccountIds: writers,
    });
    expect(extra.accepted).toBe(false);
    if (!extra.accepted) expect(extra.reasons.join(" ")).toMatch(/not the shipped sentence/);

    const outsider = acceptProposedSentence({
      proposal: SHIPPED_RESET,
      fieldText: SHIPPED_RESET,
      confirmedFieldHash: hash,
      accountId: "writer-2",
      writerAccountIds: writers,
    });
    expect(outsider.accepted).toBe(false);
    if (!outsider.accepted) expect(outsider.reasons.join(" ")).toMatch(/not in the writer group/);
  });

  it("rejects a matching sentence when the hash is wrong", () => {
    const wrong = acceptProposedSentence({
      proposal: SHIPPED_RESET,
      fieldText: SHIPPED_RESET,
      confirmedFieldHash: "abc",
      accountId: "writer-1",
      writerAccountIds: writers,
    });
    expect(wrong.accepted).toBe(false);
    if (!wrong.accepted) expect(wrong.reasons.join(" ")).toMatch(/hash/);
  });
});
