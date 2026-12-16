import React, { useEffect, useState } from "react";
import ForgeReconciler, {
  Button,
  Heading,
  Label,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  Textfield,
  useProductContext,
} from "@forge/react";
import { invoke } from "@forge/bridge";

function textValue(event) {
  if (typeof event === "string") return event;
  return event?.target?.value ?? "";
}

const App = () => {
  const context = useProductContext();
  const [state, setState] = useState(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [issueKey, setIssueKey] = useState("");
  const [customerFieldId, setCustomerFieldId] = useState("");
  const [claimFieldId, setClaimFieldId] = useState("");

  const ready = Boolean(context);

  useEffect(() => {
    if (!ready) return undefined;
    let cancelled = false;
    invoke("getProject")
      .then((next) => {
        if (cancelled) return;
        setState(next);
        setCustomerFieldId(next.customerFieldId || "");
        setClaimFieldId(next.claimFieldId || "");
      })
      .catch((caught) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Customer Line could not load.");
      });
    return () => {
      cancelled = true;
    };
  }, [ready]);

  async function run(action) {
    setPending(true);
    setError("");
    try {
      const next = await action();
      setState(next);
      if (typeof next.customerFieldId === "string") setCustomerFieldId(next.customerFieldId);
      if (typeof next.claimFieldId === "string") setClaimFieldId(next.claimFieldId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Customer Line could not complete that action.");
    } finally {
      setPending(false);
    }
  }

  if (!context || !state) {
    return (
      <Stack space="space.100">
        <Spinner label="Loading Customer Line" size="medium" />
        {error ? <Text>{error}</Text> : null}
      </Stack>
    );
  }

  return (
    <Stack space="space.100">
      <Heading size="medium" as="h1">
        Customer Line
      </Heading>
      <Text>
        A help article stays unpublished when a customer sentence no longer matches the Jira change that shipped. Rovo may propose that field. Code accepts it only when the words match. A writer approves.
      </Text>
      <Text>
        {state.isWriter
          ? `You are a writer. ${state.writerCount} account${state.writerCount === 1 ? "" : "s"} on the list.`
          : "You are not a writer yet."}
      </Text>
      {state.error ? (
        <SectionMessage title="Settings" appearance="error">
          <Text>{state.error}</Text>
        </SectionMessage>
      ) : null}
      {state.message ? (
        <SectionMessage title="Customer Line" appearance="information">
          <Text>{state.message}</Text>
        </SectionMessage>
      ) : null}
      {error ? (
        <SectionMessage title="Action failed" appearance="error">
          <Text>{error}</Text>
        </SectionMessage>
      ) : null}

      <Button appearance="primary" isDisabled={pending || state.isWriter} onClick={() => run(() => invoke("addWriter"))}>
        Add me as a writer
      </Button>
      <Button isDisabled={pending || !state.isWriter} onClick={() => run(() => invoke("removeWriter"))}>
        Remove me
      </Button>

      <Heading size="small" as="h2">
        Password-reset sample
      </Heading>
      <Text>Loads three claims onto one issue: 24 hours versus 15 minutes, one matching sentence, and one row with no source. Confluence is not edited.</Text>
      <Label labelFor="sample-issue">Issue key</Label>
      <Textfield
        id="sample-issue"
        name="sample-issue"
        placeholder="HELP-4"
        value={issueKey}
        onChange={(event) => setIssueKey(textValue(event))}
      />
      <Button
        appearance="primary"
        isDisabled={pending || !state.isWriter || !issueKey.trim()}
        onClick={() => run(() => invoke("loadSampleOnIssue", { issueKey }))}
      >
        Load sample on this issue
      </Button>

      <Heading size="small" as="h2">
        Live Jira fields
      </Heading>
      <Text>
        Optional. Paste text custom field ids. The customer-visible change field is the sentence. The claim-id field lets the checker find a newer shipment that the table does not name. Without the claim-id field, a live pass is blocked.
      </Text>
      <Label labelFor="customer-field">Customer-visible change field id</Label>
      <Textfield
        id="customer-field"
        name="customer-field"
        placeholder="customfield_10050"
        value={customerFieldId}
        onChange={(event) => setCustomerFieldId(textValue(event))}
      />
      <Label labelFor="claim-field">Claim id field id</Label>
      <Textfield
        id="claim-field"
        name="claim-field"
        placeholder="customfield_10051"
        value={claimFieldId}
        onChange={(event) => setClaimFieldId(textValue(event))}
      />
      <Button
        isDisabled={pending || !state.isWriter}
        onClick={() => run(() => invoke("saveFieldSettings", { customerFieldId, claimFieldId }))}
      >
        Save field ids
      </Button>

      <Heading size="small" as="h2">
        Publish validator
      </Heading>
      <Text>There is no validator configuration screen. On the workflow used by the issue, open the Publish transition, add the validator named Customer Line publish check, and save the workflow. Company-managed and team-managed projects are both allowed.</Text>
      <Text>Publish stays blocked until every row matches and a writer has signed that pair. Editing the shipped sentence makes the sign-off stale.</Text>

      <SectionMessage title="Not connected" appearance="warning">
        <Text>Teamwork Graph is not connected. Rovo is available only after the app is installed on a site where Rovo is turned on. This page does not mean the app is deployed, shared, or listed on the Marketplace.</Text>
      </SectionMessage>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
