/** Pull a Confluence page id from Jira remote-link payloads. The host is ignored. */
export function pageIdFromRemoteLinks(links: unknown): string | null {
  if (!Array.isArray(links)) return null;
  for (const link of links) {
    if (!link || typeof link !== "object") continue;
    const url = (link as { object?: { url?: unknown } }).object?.url;
    if (typeof url !== "string") continue;
    const match = url.match(/\/pages\/(\d+)(?:\/|$|\?|#)/);
    if (match) return match[1];
  }
  return null;
}
