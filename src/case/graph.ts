import type { GraphLookup } from "../engine/types";

export const GRAPH_NOTE =
  "Teamwork Graph is not connected. This is not a pass. The verdict uses the claim table and the shipped fields only.";

export function graphLookup(): GraphLookup {
  return {
    status: "unavailable",
    hits: [],
    note: GRAPH_NOTE,
  };
}
