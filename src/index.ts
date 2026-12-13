/**
 * Forge entry points. Authorization uses the signed-in account from Forge context.
 * Action inputs are not trusted for that check. app.id stays a placeholder until
 * `forge register` replaces it.
 */
import Resolver from "@forge/resolver";
import {
  accountIdFrom,
  claimIdFrom,
  issueKeyForAction,
  issueKeyFromExtension,
  stringField,
  asRecord,
} from "./forge/context";
import { normalizeIssueKey } from "./case/keys";
import * as service from "./forge/service";

const resolver = new Resolver();

resolver.define("getPanel", async ({ context }) => {
  return service.getPanel(issueKeyFromExtension(context), accountIdFrom(context));
});

resolver.define("loadSample", async ({ context }) => {
  return service.loadSample(issueKeyFromExtension(context), accountIdFrom(context));
});

resolver.define("loadSampleOnIssue", async ({ payload, context }) => {
  return service.loadSample(normalizeIssueKey(asRecord(payload).issueKey), accountIdFrom(context));
});

resolver.define("clearSample", async ({ context }) => {
  return service.clearSample(issueKeyFromExtension(context), accountIdFrom(context));
});

resolver.define("confirmHash", async ({ payload, context }) => {
  return service.confirmHash(issueKeyFromExtension(context), accountIdFrom(context), claimIdFrom(payload));
});

resolver.define("applySentence", async ({ payload, context }) => {
  return service.applySentence({
    issueKey: issueKeyFromExtension(context),
    accountId: accountIdFrom(context),
    claimId: claimIdFrom(payload),
    proposedSentence: stringField(payload, "proposedSentence"),
    confirmedFieldHash: stringField(payload, "confirmedFieldHash"),
  });
});

resolver.define("removeClaim", async ({ payload, context }) => {
  return service.removeClaim(issueKeyFromExtension(context), accountIdFrom(context), claimIdFrom(payload));
});

resolver.define("setSampleField", async ({ payload, context }) => {
  const record = asRecord(payload);
  const fromPanel = issueKeyFromExtension(context);
  const requested = normalizeIssueKey(record.helpIssueKey);
  if (fromPanel && requested && fromPanel !== requested) {
    return service.getPanel(fromPanel, accountIdFrom(context));
  }
  return service.setSampleField({
    issueKey: fromPanel ?? requested,
    accountId: accountIdFrom(context),
    sourceIssueKey: stringField(payload, "sourceIssueKey"),
    text: stringField(payload, "text"),
  });
});

resolver.define("sign", async ({ context }) => {
  return service.sign(issueKeyFromExtension(context), accountIdFrom(context));
});

resolver.define("bumpPage", async ({ context }) => {
  return service.bumpPage(issueKeyFromExtension(context), accountIdFrom(context));
});

resolver.define("getProject", async ({ context }) => {
  return service.getProject(accountIdFrom(context));
});

resolver.define("addWriter", async ({ context }) => {
  return service.addWriter(accountIdFrom(context));
});

resolver.define("removeWriter", async ({ context }) => {
  return service.removeWriter(accountIdFrom(context));
});

resolver.define("saveFieldSettings", async ({ payload, context }) => {
  const record = asRecord(payload);
  return service.saveFields(accountIdFrom(context), record.customerFieldId, record.claimFieldId);
});

export const handler = resolver.getDefinitions();

export async function validatePublish(event: unknown, context: unknown) {
  const issueKey = normalizeIssueKey(asRecord(asRecord(event).issue).key);
  return service.publishDecision(issueKey ?? accountFallbackIssue(event, context));
}

function accountFallbackIssue(event: unknown, context: unknown): string | null {
  const fromEvent = normalizeIssueKey(asRecord(asRecord(asRecord(event).context).issue).key);
  if (fromEvent) return fromEvent;
  return issueKeyFromExtension(context);
}

export async function assessHelpArticle(payload: unknown, context: unknown) {
  return service.agentAssess(issueKeyForAction(payload), accountIdFrom(context));
}

export async function explainHelpGap(payload: unknown, context: unknown) {
  return service.agentExplain(issueKeyForAction(payload), accountIdFrom(context));
}

export async function applyMatchingSentence(payload: unknown, context: unknown) {
  return service.agentApply({
    issueKey: issueKeyForAction(payload),
    accountId: accountIdFrom(context),
    claimId: claimIdFrom(payload),
    proposedSentence: stringField(payload, "proposedSentence"),
    confirmedFieldHash: stringField(payload, "confirmedFieldHash"),
  });
}
