import React, { useEffect, useState } from "react";
import ForgeReconciler, {
  Button,
  Heading,
  Inline,
  Label,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  Textfield,
  useProductContext,
} from "@forge/react";
import { invoke } from "@forge/bridge";

const STATUS_LABEL = {
  match: "Match",
  mismatch: "Does not match",
  no_source: "No source",
  unreadable: "Unreadable",
  duplicate: "Duplicate",
  not_shipped: "Not shipped",
};

const STATUS_LOZENGE = {
  match: "success",
  mismatch: "removed",
  no_source: "moved",
  unreadable: "removed",
  duplicate: "removed",
  not_shipped: "inprogress",
};

const VERDICT_LABEL = {
  passed: "Passed",
  failed: "Failed",
  needs_sign_off: "Needs writer sign-off",
};

function textValue(event) {
  if (typeof event === "string") return event;
  return event?.target?.value ?? "";
}

const App = () => {
  const context = useProductContext();
  const issueKey = context?.extension?.issue?.key ?? "";
  const [state, setState] = useState(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [fieldDraft, setFieldDraft] = useState("The reset link expires in 15 minutes on weekdays.");

  async function refresh() {
    const next = await invoke("getPanel");
    setState(next);
  }

  useEffect(() => {
    if (!issueKey) return undefined;
    let cancelled = false;
    invoke("getPanel")
      .then((next) => {
        if (!cancelled) setState(next);
      })
      .catch((caught) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Customer Line could not load.");
      });
    return () => {
      cancelled = true;
    };
  }, [issueKey]);

  async function run(action) {
    setPending(true);
    setError("");
    try {
      const next = await action();
      setState(next);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Customer Line could not complete that action.");
    } finally {
      setPending(false);
    }
  }

  if (!context || (issueKey && !state && !error)) {
    return (
      <Stack space="space.100">
        <Spinner label="Loading Customer Line" size="medium" />
      </Stack>
    );
  }

  if (!issueKey) {
    return <Text>Open a Jira issue to run Customer Line.</Text>;
  }

  if (!state) {
    return (
      <SectionMessage title="Customer Line could not load" appearance="error">
        <Text>{error || "Reload the issue."}</Text>
      </SectionMessage>
    );
  }

  const verdictAppearance =
    state.verdict === "passed" ? "success" : state.verdict === "needs_sign_off" ? "warning" : "error";
  const shippedKey = state.rows?.find((row) => row.sourceIssueKey)?.sourceIssueKey || "HELP-31";

  return (
    <Stack space="space.100">
      <Heading size="small" as="h2">
        Is every customer sentence still the shipped sentence?
      </Heading>
      <Text>
        {state.articleTitle ? `${state.issueKey} · ${state.articleTitle}` : state.issueKey}
      </Text>

      {state.verdict ? (
        <SectionMessage title={VERDICT_LABEL[state.verdict] || state.verdict} appearance={verdictAppearance}>
          <Text>{state.reasons?.[0] || "The checker returned no reason."}</Text>
        </SectionMessage>
      ) : null}

      {state.error ? (
        <SectionMessage title="Check incomplete" appearance="error">
          <Text>{state.error}</Text>
        </SectionMessage>
      ) : null}
      {state.message ? (
        <SectionMessage title="Customer Line" appearance="success">
          <Text>{state.message}</Text>
        </SectionMessage>
      ) : null}
      {error ? (
        <SectionMessage title="Action failed" appearance="error">
          <Text>{error}</Text>
        </SectionMessage>
      ) : null}

      <SectionMessage title="Teamwork Graph" appearance="information">
        <Text>{state.graphNote}</Text>
      </SectionMessage>

      {state.source === "sample" ? (
        <SectionMessage title="Sample data" appearance="warning">
          <Text>This is the password-reset sample stored in the app. It is not the live Confluence page.</Text>
        </SectionMessage>
      ) : null}
      {state.source === "jira" ? (
        <SectionMessage title="Live issue" appearance="information">
          <Text>Read from Jira and Confluence as you. This build does not edit the page.</Text>
        </SectionMessage>
      ) : null}
      {!state.isWriter ? (
        <SectionMessage title="Writer sign-off" appearance="warning">
          <Text>You can read this check. Add yourself as a writer on the Customer Line project page before confirming, applying, or signing.</Text>
        </SectionMessage>
      ) : null}

      {(state.rows || []).map((row) => (
        <Stack space="space.100" key={row.claimId}>
          <Inline space="space.100" alignBlock="center">
            <Lozenge appearance={STATUS_LOZENGE[row.status] || "default"}>{STATUS_LABEL[row.status] || row.status}</Lozenge>
            <Text>{row.claimId}</Text>
          </Inline>
          <Text>{row.sentence ? `Customers read: ${row.sentence}` : "Customers read: hidden, because this source cannot be read."}</Text>
          <Text>
            {row.fieldText
              ? `Shipped on ${row.sourceIssueKey}: ${row.fieldText}`
              : "Shipped field: none"}
          </Text>
          {row.sentence && row.fieldText && row.status === "mismatch" ? (
            <Text>These are not the same sentence.</Text>
          ) : null}
          {row.fieldHash ? <Text>Field hash: {row.fieldHash}</Text> : null}
          {(row.reasons || []).map((reason, index) => (
            <Text key={`${row.claimId}-${index}`}>{reason}</Text>
          ))}
          {row.status === "mismatch" && row.fieldText && state.isWriter && !row.confirmedByYou ? (
            <Button
              appearance="primary"
              isDisabled={pending}
              onClick={() => run(() => invoke("confirmHash", { claimId: row.claimId }))}
            >
              {`Confirm the ${row.claimId} field hash`}
            </Button>
          ) : null}
          {row.status === "mismatch" && row.confirmedByYou && row.fieldText && row.fieldHash ? (
            <Button
              appearance="primary"
              isDisabled={pending}
              onClick={() =>
                run(() =>
                  invoke("applySentence", {
                    claimId: row.claimId,
                    proposedSentence: row.fieldText,
                    confirmedFieldHash: row.fieldHash,
                  }),
                )
              }
            >
              {state.source === "sample"
                ? `Use the shipped sentence for ${row.claimId}`
                : `Record the ${row.claimId} match without editing Confluence`}
            </Button>
          ) : null}
          {state.source === "sample" && (row.status === "no_source" || row.status === "not_shipped") ? (
            <Button
              isDisabled={pending || !state.isWriter}
              onClick={() => run(() => invoke("removeClaim", { claimId: row.claimId }))}
            >
              {`Remove unsourced ${row.claimId}`}
            </Button>
          ) : null}
        </Stack>
      ))}

      {state.pageVersion !== null && state.pageVersion !== undefined ? (
        <Text>{`Page ${state.pageId || "unknown"}, version ${state.pageVersion}.`}</Text>
      ) : null}
      <Text>
        {state.receiptHash
          ? `Sign-off ${state.receiptHash} is ${state.receiptCurrent ? "current" : "not current"}.`
          : "No writer sign-off is stored for this issue."}
      </Text>
      {state.claimSetHash ? <Text>{`Claim set ${state.claimSetHash}`}</Text> : null}

      {state.verdict === "needs_sign_off" ? (
        <Button appearance="primary" isDisabled={pending || !state.isWriter} onClick={() => run(() => invoke("sign"))}>
          Sign this article version and these fields
        </Button>
      ) : null}

      <Text>Jira Publish stays blocked until this panel says Passed.</Text>

      {state.source === "missing" || state.source === "sample" ? (
        <Button appearance="warning" isDisabled={pending || !state.isWriter} onClick={() => run(() => invoke("loadSample"))}>
          {state.source === "sample" ? "Reset the password-reset sample" : "Load the password-reset sample"}
        </Button>
      ) : null}
      {state.source === "sample" ? (
        <Button isDisabled={pending || !state.isWriter} onClick={() => run(() => invoke("clearSample"))}>
          Clear sample and read Jira
        </Button>
      ) : null}

      {state.source === "sample" && state.isWriter ? (
        <Stack space="space.100">
          <Label labelFor="sample-field">{`Sample only. New shipped sentence for ${shippedKey}. This does not edit Jira.`}</Label>
          <Textfield
            id="sample-field"
            name="sample-field"
            value={fieldDraft}
            onChange={(event) => setFieldDraft(textValue(event))}
          />
          <Button
            isDisabled={pending || !fieldDraft.trim()}
            onClick={() =>
              run(() => invoke("setSampleField", { sourceIssueKey: shippedKey, text: fieldDraft }))
            }
          >
            {`Save shipped sentence on ${shippedKey}`}
          </Button>
          <Button isDisabled={pending} onClick={() => run(() => invoke("bumpPage"))}>
            Record a sample page edit
          </Button>
        </Stack>
      ) : null}

      {!state && null}
      <Button appearance="subtle" isDisabled={pending} onClick={() => run(refresh)}>
        Reload
      </Button>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
