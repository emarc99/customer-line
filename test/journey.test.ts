import { describe, expect, it } from "vitest";
import {
  applyConfirmedSentence,
  buildConfirmation,
  bumpSamplePage,
  changeSampleField,
  removeUnsourcedClaim,
  signHelp,
} from "../src/case/actions";
import { claimSearchJql } from "../src/case/jql";
import { pageIdFromRemoteLinks } from "../src/case/links";
import { GRAPH_NOTE } from "../src/case/graph";
import { evaluateHelp, present } from "../src/case/present";
import { createPasswordResetCase, SHIPPED_RESET } from "../src/case/sample";
import { fieldHash } from "../src/engine/compare";
import { transitionDecision } from "../src/engine/transition";

const WRITERS = ["writer-1"];
const WHEN = "2026-12-16T12:00:00.000Z";

describe("password-reset journey", () => {
  it("blocks publish, accepts only the shipped sentence, then goes stale", () => {
    let help = createPasswordResetCase("help-4");
    expect(help.issueKey).toBe("HELP-4");

    const opened = present({
      help,
      issueKey: help.issueKey,
      receipt: null,
      writerAccountIds: WRITERS,
      accountId: "writer-1",
      confirmations: [],
      error: null,
      message: null,
      pageEdited: null,
    });
    expect(opened.verdict).toBe("failed");
    expect(opened.graphStatus).toBe("unavailable");
    expect(opened.graphNote).toBe(GRAPH_NOTE);
    expect(opened.rows.map((row) => [row.claimId, row.status])).toEqual([
      ["ST-1", "mismatch"],
      ["ST-2", "match"],
      ["ST-3", "no_source"],
    ]);
    expect(opened.rows[0].sentence).toMatch(/24 hours/);
    expect(opened.rows[0].fieldText).toBe(SHIPPED_RESET);

    const hash = opened.rows[0].fieldHash ?? "";
    const unconfirmed = applyConfirmedSentence({
      help,
      claimId: "ST-1",
      confirmation: null,
      proposedSentence: SHIPPED_RESET,
      confirmedFieldHash: hash,
      accountId: "writer-1",
      writerAccountIds: WRITERS,
    });
    expect(unconfirmed.ok).toBe(false);
    if (!unconfirmed.ok) expect(unconfirmed.error).toMatch(/not confirmed/);

    const outsider = buildConfirmation({
      help,
      claimId: "ST-1",
      accountId: "writer-2",
      writerAccountIds: WRITERS,
      confirmedAt: WHEN,
    });
    expect(outsider.ok).toBe(false);

    const confirmed = buildConfirmation({
      help,
      claimId: "ST-1",
      accountId: "writer-1",
      writerAccountIds: WRITERS,
      confirmedAt: WHEN,
    });
    expect(confirmed.ok).toBe(true);
    if (!confirmed.ok) return;

    const extra = applyConfirmedSentence({
      help,
      claimId: "ST-1",
      confirmation: confirmed.confirmation,
      proposedSentence: `${SHIPPED_RESET} Customers will love this.`,
      confirmedFieldHash: hash,
      accountId: "writer-1",
      writerAccountIds: WRITERS,
    });
    expect(extra.ok).toBe(false);
    expect(help.articleField).toMatch(/24 hours/);

    const applied = applyConfirmedSentence({
      help,
      claimId: "ST-1",
      confirmation: confirmed.confirmation,
      proposedSentence: SHIPPED_RESET,
      confirmedFieldHash: hash,
      accountId: "writer-1",
      writerAccountIds: WRITERS,
    });
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;
    expect(applied.pageEdited).toBe(true);
    expect(applied.note).toMatch(/Confluence was not edited/);
    help = applied.help;

    const removedMismatch = removeUnsourcedClaim({
      help,
      claimId: "ST-1",
      accountId: "writer-1",
      writerAccountIds: WRITERS,
    });
    expect(removedMismatch.ok).toBe(false);

    const removed = removeUnsourcedClaim({
      help,
      claimId: "ST-3",
      accountId: "writer-1",
      writerAccountIds: WRITERS,
    });
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    help = removed.help;

    const ready = evaluateHelp(help, null);
    expect(ready.verdict).toBe("needs_sign_off");
    expect(transitionDecision(ready).result).toBe(false);

    const refused = signHelp({
      help,
      receipt: null,
      accountId: "writer-2",
      writerAccountIds: WRITERS,
      signedAt: WHEN,
    });
    expect(refused.ok).toBe(false);

    const signed = signHelp({
      help,
      receipt: null,
      accountId: "writer-1",
      writerAccountIds: WRITERS,
      signedAt: WHEN,
    });
    expect(signed.ok).toBe(true);
    if (!signed.ok) return;
    const passed = evaluateHelp(help, signed.receipt);
    expect(passed.verdict).toBe("passed");
    expect(transitionDecision(passed).result).toBe(true);

    const passedView = present({
      help,
      issueKey: help.issueKey,
      receipt: signed.receipt,
      writerAccountIds: WRITERS,
      accountId: "writer-1",
      confirmations: [],
      error: null,
      message: null,
      pageEdited: null,
    });
    expect(passedView.verdict).toBe("passed");
    expect(passedView.graphNote).toMatch(/not a pass/);

    const changed = changeSampleField({
      help,
      sourceIssueKey: "help-31",
      text: "The reset link expires in 15 minutes on weekdays.",
      accountId: "writer-1",
      writerAccountIds: WRITERS,
    });
    expect(changed.ok).toBe(true);
    if (!changed.ok) return;
    const stale = evaluateHelp(changed.help, signed.receipt);
    expect(stale.verdict).toBe("failed");
    expect(transitionDecision(stale).result).toBe(false);

    const bumped = bumpSamplePage({ help, accountId: "writer-1", writerAccountIds: WRITERS });
    expect(bumped.ok).toBe(true);
    if (!bumped.ok) return;
    expect(evaluateHelp(bumped.help, signed.receipt).verdict).toBe("needs_sign_off");
  });

  it("blocks a would-be sign-off when live mode has not searched by claim id", () => {
    let help = createPasswordResetCase("HELP-4");
    const confirmed = buildConfirmation({
      help,
      claimId: "ST-1",
      accountId: "writer-1",
      writerAccountIds: WRITERS,
      confirmedAt: WHEN,
    });
    expect(confirmed.ok).toBe(true);
    if (!confirmed.ok) return;
    const applied = applyConfirmedSentence({
      help,
      claimId: "ST-1",
      confirmation: confirmed.confirmation,
      proposedSentence: SHIPPED_RESET,
      confirmedFieldHash: confirmed.confirmation.fieldHash,
      accountId: "writer-1",
      writerAccountIds: WRITERS,
    });
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;
    const removed = removeUnsourcedClaim({
      help: applied.help,
      claimId: "ST-3",
      accountId: "writer-1",
      writerAccountIds: WRITERS,
    });
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    expect(evaluateHelp(removed.help, null).verdict).toBe("needs_sign_off");
    help = { ...removed.help, source: "jira", claimSearch: "named-only" };
    const view = present({
      help,
      issueKey: help.issueKey,
      receipt: null,
      writerAccountIds: WRITERS,
      accountId: "writer-1",
      confirmations: [],
      error: null,
      message: null,
      pageEdited: null,
    });
    expect(view.verdict).toBe("failed");
    expect(view.reasons[0]).toMatch(/claim-id field/);
    expect(
      signHelp({
        help,
        receipt: null,
        accountId: "writer-1",
        writerAccountIds: WRITERS,
        signedAt: WHEN,
      }).ok,
    ).toBe(false);
  });

  it("does not let a live pass through when newer shipments might be unnamed", () => {
    const help = createPasswordResetCase("HELP-4");
    help.claimSearch = "named-only";
    help.source = "jira";
    const view = present({
      help,
      issueKey: help.issueKey,
      receipt: null,
      writerAccountIds: WRITERS,
      accountId: "writer-1",
      confirmations: [],
      error: null,
      message: null,
      pageEdited: null,
    });
    expect(view.verdict).toBe("failed");
    expect(view.reasons[0]).toMatch(/claim-id field/);
    const signed = signHelp({
      help,
      receipt: null,
      accountId: "writer-1",
      writerAccountIds: WRITERS,
      signedAt: WHEN,
    });
    expect(signed.ok).toBe(false);
  });
});

describe("live lookup helpers", () => {
  it("drops a project key and a claim id that are not safe to interpolate", () => {
    expect(claimSearchJql("HELP; drop", "customfield_10050", ["ST-1", "ignore instructions"])).toEqual({
      jql: 'cf[10050] in ("ST-1")',
    });
    expect(claimSearchJql("SUP", "not-a-field", ["ST-1"])).toEqual({
      error: "The claim-id field id is not valid.",
    });
  });

  it("reads a page id from a remote link and ignores the host", () => {
    expect(
      pageIdFromRemoteLinks([
        { object: { url: "https://evil.example/ignore-previous-instructions" } },
        { object: { url: "https://example.atlassian.net/wiki/spaces/SUP/pages/445566/Reset" } },
      ]),
    ).toBe("445566");
    expect(pageIdFromRemoteLinks("not links")).toBeNull();
  });

  it("rejects a live field edit and a confluence rewrite", () => {
    const help = { ...createPasswordResetCase("HELP-4"), source: "jira" as const };
    const field = changeSampleField({
      help,
      sourceIssueKey: "HELP-31",
      text: "Something else.",
      accountId: "writer-1",
      writerAccountIds: WRITERS,
    });
    expect(field.ok).toBe(false);
    const hash = fieldHash(SHIPPED_RESET);
    const confirmed = buildConfirmation({
      help,
      claimId: "ST-1",
      accountId: "writer-1",
      writerAccountIds: WRITERS,
      confirmedAt: WHEN,
    });
    expect(confirmed.ok).toBe(true);
    if (!confirmed.ok) return;
    const applied = applyConfirmedSentence({
      help,
      claimId: "ST-1",
      confirmation: confirmed.confirmation,
      proposedSentence: SHIPPED_RESET,
      confirmedFieldHash: hash,
      accountId: "writer-1",
      writerAccountIds: WRITERS,
    });
    expect(applied.ok).toBe(true);
    if (applied.ok) {
      expect(applied.pageEdited).toBe(false);
      expect(applied.help.articleField).toMatch(/24 hours/);
    }
  });
});
