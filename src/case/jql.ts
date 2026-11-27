import { normalizeClaimId } from "./keys";

const PROJECT_KEY = /^[A-Z][A-Z0-9]+$/;

/**
 * JQL for the claim-id field. Claim ids that fail the id shape are dropped.
 * A project key that is not a plain project key is left out of the query.
 */
export function claimSearchJql(
  projectKey: string,
  claimFieldId: string,
  claimIds: readonly string[],
): { jql: string } | { error: string } {
  const number = /^customfield_(\d+)$/.exec(claimFieldId)?.[1];
  if (!number) return { error: "The claim-id field id is not valid." };

  const ids = [
    ...new Set(
      claimIds
        .map((claimId) => normalizeClaimId(claimId))
        .filter((claimId): claimId is string => Boolean(claimId)),
    ),
  ];
  if (ids.length === 0) return { error: "There are no claim ids to search." };

  const project = PROJECT_KEY.test(projectKey) ? `project = ${projectKey} AND ` : "";
  const quoted = ids.map((claimId) => `"${claimId}"`).join(", ");
  return { jql: `${project}cf[${number}] in (${quoted})` };
}
