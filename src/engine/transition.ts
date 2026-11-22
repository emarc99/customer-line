import type { Evaluation, TransitionDecision } from "./types";

/** The Publish transition is allowed only while the verdict is passed. */
export function transitionDecision(evaluation: Evaluation): TransitionDecision {
  if (evaluation.verdict === "passed") {
    return { result: true };
  }

  const blocked = evaluation.rows.filter((row) => row.status !== "match");
  const ids = blocked.map((row) => row.claimId).filter((id) => id !== "article");
  const listed = ids.length > 0 ? ` Claims: ${ids.join(", ")}.` : "";

  if (evaluation.verdict === "needs_sign_off") {
    return {
      result: false,
      errorMessage: `Customer Line blocked Publish. The sentences match the shipped fields, and a writer still has to approve this pair.${listed}`,
    };
  }

  const detail = evaluation.reasons[0] ?? "A customer sentence does not match the shipped change.";
  return {
    result: false,
    errorMessage: trimMessage(`Customer Line blocked Publish. ${detail}${listed}`),
  };
}

function trimMessage(message: string): string {
  if (message.length <= 500) return message;
  return `${message.slice(0, 497)}...`;
}
