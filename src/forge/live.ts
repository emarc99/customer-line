import api, { route } from "@forge/api";
import { claimSearchJql } from "../case/jql";
import { pageIdFromRemoteLinks } from "../case/links";
import { normalizeClaimId, normalizeIssueKey } from "../case/keys";
import type { HelpCase, Settings } from "../case/types";
import { extractCustomerSentences } from "../engine/parse";
import { extractShippedChange } from "../engine/shipped";
import { MAX_ISSUES, type ShippedChange } from "../engine/types";

type LiveResult = HelpCase | { error: string };

export async function readLiveCase(issueKey: string, settings: Settings): Promise<LiveResult> {
  try {
    const issueResponse = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}`);
    if (issueResponse.status === 401 || issueResponse.status === 403 || issueResponse.status === 404) {
      return { error: "The signed-in user cannot read this Jira issue." };
    }
    if (!issueResponse.ok) {
      return { error: `Jira returned status ${issueResponse.status} for this issue.` };
    }
    const issue = (await issueResponse.json()) as {
      fields?: { summary?: unknown; project?: { key?: unknown } };
    };
    const title = typeof issue.fields?.summary === "string" ? issue.fields.summary : issueKey;
    const projectKey = typeof issue.fields?.project?.key === "string" ? issue.fields.project.key : "";

    const linked = await findLinkedPage(issueKey);
    if ("error" in linked) return linked;
    const article = await readConfluencePage(linked.pageId);
    if ("error" in article) return article;

    const parsed = extractCustomerSentences(article.body);
    const issues: ShippedChange[] = [];
    const seen = new Set<string>();
    for (const sentence of parsed.sentences) {
      const named = sentence.namedSourceIssueKey ? normalizeIssueKey(sentence.namedSourceIssueKey) : null;
      if (!named || seen.has(`${named}:${sentence.claimId}`)) continue;
      if (issues.length >= MAX_ISSUES) break;
      seen.add(`${named}:${sentence.claimId}`);
      issues.push(await readShippedIssue(named, sentence.claimId, settings.customerFieldId));
    }

    if (settings.claimFieldId) {
      const found = await searchByClaimField({
        projectKey,
        claimFieldId: settings.claimFieldId,
        claimIds: parsed.sentences.map((sentence) => sentence.claimId),
        customerFieldId: settings.customerFieldId,
      });
      if ("error" in found) return found;
      for (const change of found.issues) {
        const key = `${change.issueKey}:${change.claimId}`;
        if (seen.has(key) || issues.length >= MAX_ISSUES) continue;
        seen.add(key);
        issues.push(change);
      }
    }

    return {
      issueKey,
      articleTitle: article.title || title,
      pageId: article.pageId,
      pageVersion: article.pageVersion,
      articleField: article.body,
      articleReadable: true,
      issues,
      source: "jira",
      claimSearch: settings.claimFieldId ? "claim-field" : "named-only",
    };
  } catch {
    return { error: "Jira or Confluence could not be read." };
  }
}

async function findLinkedPage(issueKey: string): Promise<{ pageId: string } | { error: string }> {
  const response = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/remotelink`);
  if (response.status === 401 || response.status === 403 || response.status === 404) {
    return { error: "The signed-in user cannot read links on this issue." };
  }
  if (!response.ok) return { error: `Jira returned status ${response.status} for issue links.` };
  const pageId = pageIdFromRemoteLinks(await response.json());
  if (!pageId) {
    return {
      error: "No Confluence page is linked from this issue. Load the password-reset sample, or add a page link.",
    };
  }
  return { pageId };
}

async function readConfluencePage(
  pageId: string,
): Promise<{ pageId: string; title: string; pageVersion: number; body: string } | { error: string }> {
  if (!/^\d+$/.test(pageId)) return { error: "The linked page id is not valid." };
  const response = await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=storage`);
  if (response.status === 401 || response.status === 403 || response.status === 404) {
    return { error: "The signed-in user cannot read the linked Confluence page." };
  }
  if (!response.ok) return { error: `Confluence returned status ${response.status} for the linked page.` };
  const body = (await response.json()) as {
    title?: unknown;
    version?: { number?: unknown };
    body?: { storage?: { value?: unknown } };
  };
  const storage = body.body?.storage?.value;
  if (typeof storage !== "string" || !storage.trim()) {
    return { error: "The Confluence page has no storage body." };
  }
  const pageVersion = body.version?.number;
  if (typeof pageVersion !== "number" || !Number.isInteger(pageVersion)) {
    return { error: "The Confluence page version is missing." };
  }
  return {
    pageId,
    title: typeof body.title === "string" ? body.title : "",
    pageVersion,
    body: storage,
  };
}

async function readShippedIssue(
  issueKey: string,
  claimId: string,
  customerFieldId: string,
): Promise<ShippedChange> {
  const response = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}`);
  if (!response.ok) {
    return extractShippedChange({
      issueKey,
      claimId,
      customerVisibleChange: "",
      resolution: null,
      resolvedAt: null,
      fixVersion: null,
      readable: false,
    });
  }
  const body = (await response.json()) as { fields?: Record<string, unknown> };
  const fields = body.fields ?? {};
  return extractShippedChange({
    issueKey,
    claimId,
    customerVisibleChange: customerFieldId ? fields[customerFieldId] : "",
    resolution: fields.resolution,
    resolvedAt: fields.resolutiondate,
    fixVersion: fields.fixVersions,
    readable: true,
  });
}

async function searchByClaimField(input: {
  projectKey: string;
  claimFieldId: string;
  claimIds: string[];
  customerFieldId: string;
}): Promise<{ issues: ShippedChange[] } | { error: string }> {
  const query = claimSearchJql(input.projectKey, input.claimFieldId, input.claimIds);
  if ("error" in query) return query;
  const fields = ["summary", "resolution", "resolutiondate", "fixVersions", input.claimFieldId];
  if (input.customerFieldId) fields.push(input.customerFieldId);
  const response = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ jql: query.jql, maxResults: 50, fields }),
  });
  if (!response.ok) {
    return { error: "The claim-id search failed, so a newer shipment might be hidden. The check stopped." };
  }
  const body = (await response.json()) as { issues?: unknown; values?: unknown };
  const list = Array.isArray(body.issues) ? body.issues : Array.isArray(body.values) ? body.values : null;
  if (!list) {
    return { error: "The claim-id search returned an unreadable result. The check stopped." };
  }
  const issues: ShippedChange[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const found = item as { key?: unknown; fields?: Record<string, unknown> };
    const key = typeof found.key === "string" ? normalizeIssueKey(found.key) : null;
    if (!key || !found.fields) continue;
    const claimId = normalizeClaimId(readClaimText(found.fields[input.claimFieldId]));
    if (!claimId) continue;
    issues.push(
      extractShippedChange({
        issueKey: key,
        claimId,
        customerVisibleChange: input.customerFieldId ? found.fields[input.customerFieldId] : "",
        resolution: found.fields.resolution,
        resolvedAt: found.fields.resolutiondate,
        fixVersion: found.fields.fixVersions,
        readable: true,
      }),
    );
  }
  return { issues };
}

function readClaimText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && typeof (value as { value?: unknown }).value === "string") {
    return (value as { value: string }).value;
  }
  return "";
}
