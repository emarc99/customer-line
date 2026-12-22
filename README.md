# Customer Line

**Publish stops when the help sentence is not the sentence that shipped.**

Customer Line is an Atlassian Forge app for support and documentation teams built for [Codegeist 2026](https://codegeist2026.devpost.com/) (**Apps for Business Teams** + **Best Rovo Agents**). It blocks the Jira **Publish** transition whenever a customer-facing help sentence no longer matches the shipped Jira change, or when a writer has not signed the current pair.

**The boundary:** Rovo may quote the checker and propose the sentence that is already in the customer-visible change field. Deterministic code accepts that proposal only when the normalized words match **and** only after the signed-in writer explicitly confirms that SHA-256 field hash in the Jira issue panel. The agent cannot confirm a hash, cannot add extra words, and cannot declare an article true.

- **Registered Forge App ID:** `ari:cloud:ecosystem::app/f91aad62-9942-4bf4-9cad-8e79d7a7c981`
- **Production Install Link (Jira + Confluence Sharing):** [Install Customer Line on your Atlassian site](https://developer.atlassian.com/console/install/f91aad62-9942-4bf4-9cad-8e79d7a7c981?signature=AYABeELmkXoCsiLCpSVp4f%2Br95wAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBLGVfiKe%2BFPl5pYgD2An%2BnQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDAdp%2BNc0tlDPRHKV3QIBEIA76PBCNdaUFfTfahwcaifK4%2BY7ZtNBcjQvYxZfKvPHvRZuH%2FW799mv6lH5exzrjER37yDuOnZIa6adPHoAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHTLf5IPpngHz64%2BCDsVVBiAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMe%2BArTHs4nXp7pW4AAgEQgDu94RUbD9MD%2FWm3rht%2Fq969eDa24rhp2MsatQ7%2F5Bh5zZ44pSWE%2F7JxmbTVaCfjcys4K1%2Fo3%2BZlIZWySgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAfxySNZQB7e0ouTspIQWZJ8AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy%2FaesQO6qAMyMx39ACARCAOyTRKCKJ5g858NwSd%2BuK60rxcYq0u%2BdQwqAfiXgDGe4FT8foFZkYhq3tyWFplEYULsrosc7yiieVG2XjAgAAAAAMAAAQAAAAAAAAAAAAAAAAAHFtjj4g7%2BVxsdCcuDsLfjX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLCSb2IykOIvA8MZStrW05t1%2BkopM6ksXEWS4aenTnZRfnk4j2VjAESluDcW5nf9wM2IHWo%2FCcwhGEb96QJy7mIbwE%3D&product=confluence&product=jira)
- **Privacy Policy:** [PRIVACY.md](PRIVACY.md) · **License:** [MIT](LICENSE)

---

## What a Judge Sees

On a Jira issue, the **Customer Line** panel (`jira:issuePanel`, native UI Kit 2) asks one question: **is every customer sentence still the shipped sentence?**

Each row shows the sentence customers would read, the shipped Jira field, the SHA-256 field hash, and a status in words (`Match`, `Does not match`, `No source`, `Unreadable`, `Duplicate`, or `Not shipped`). The verdict is `Failed`, `Needs writer sign-off`, or `Passed`.

The built-in synthetic password-reset sample (`Reset your password`) lets a judge test the full loop in under two minutes with zero real customer data:

| Claim | Customers read | Shipped field |
| --- | --- | --- |
| `ST-1` | `The reset link expires in 24 hours.` | `HELP-31`: `The reset link expires in 15 minutes.` |
| `ST-2` | `We email a link. We do not choose the new password.` | `HELP-12`: same sentence (`Match`) |
| `ST-3` | `You can reset a password from the mobile app.` | No source issue (`No source`) |

### Verified Live Journey (Production Forge + Jira + Rovo)

1. **Blocked Publish:** Clicking Jira **Publish** while `ST-1` mismatches and `ST-3` has no source fails with the workflow validator (`Customer Line publish check`):  
   `Customer Line blocked Publish. The customer sentence does not match the customer-visible change on HELP-31. Claims: ST-1, ST-3.`
2. **Rovo Proposes, Deterministic Code Refuses:** Asking the **Customer Line** Rovo agent (`rovo:agent`) why the article cannot be published quotes `ST-1`, `"The reset link expires in 15 minutes."`, its SHA-256 hash (`20e9cf21...`), and `ST-3` verbatim.
   - Asking Rovo to apply an extra clause (`"The reset link expires in 15 minutes for enterprise users."`) is rejected (`Extra words are rejected.`).
   - Asking Rovo to apply the exact shipped sentence *before* confirming the hash in the panel is rejected by the backend (`"The writer has not confirmed this field hash in the Customer Line panel."`).
3. **Writer Confirms, Signs & Publishes:** In the issue panel, confirming the `ST-1` field hash, applying the shipped sentence, removing unsourced `ST-3`, and signing produces a hashed sign-off receipt (`Passed`). Jira **Publish** then completes.
4. **Stale Sign-Off Re-Blocks Publish:** Updating the stored `HELP-31` sentence to `"The reset link expires in 15 minutes on weekdays."` invalidates the previous sign-off (`not current`), flips the panel back to `Failed`, and blocks Jira **Publish** again (`Claims: ST-1.`).

---

## Judge Setup (2 Minutes)

1. Install Customer Line from the [Sharing install link](https://developer.atlassian.com/console/install/f91aad62-9942-4bf4-9cad-8e79d7a7c981?signature=AYABeELmkXoCsiLCpSVp4f%2Br95wAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBLGVfiKe%2BFPl5pYgD2An%2BnQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDAdp%2BNc0tlDPRHKV3QIBEIA76PBCNdaUFfTfahwcaifK4%2BY7ZtNBcjQvYxZfKvPHvRZuH%2FW799mv6lH5exzrjER37yDuOnZIa6adPHoAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHTLf5IPpngHz64%2BCDsVVBiAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMe%2BArTHs4nXp7pW4AAgEQgDu94RUbD9MD%2FWm3rht%2Fq969eDa24rhp2MsatQ7%2F5Bh5zZ44pSWE%2F7JxmbTVaCfjcys4K1%2Fo3%2BZlIZWySgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAfxySNZQB7e0ouTspIQWZJ8AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy%2FaesQO6qAMyMx39ACARCAOyTRKCKJ5g858NwSd%2BuK60rxcYq0u%2BdQwqAfiXgDGe4FT8foFZkYhq3tyWFplEYULsrosc7yiieVG2XjAgAAAAAMAAAQAAAAAAAAAAAAAAAAAHFtjj4g7%2BVxsdCcuDsLfjX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLCSb2IykOIvA8MZStrW05t1%2BkopM6ksXEWS4aenTnZRfnk4j2VjAESluDcW5nf9wM2IHWo%2FCcwhGEb96QJy7mIbwE%3D&product=confluence&product=jira) as a site admin onto a site with **Jira and Confluence** (and **Rovo** enabled to test Step 5; the panel and Publish validator also work standalone without Rovo).
2. In any Jira project/space, open **More → Customer Line** (project page) and click **Add me as a writer**.
3. Open a Jira issue in full-page view (`/browse/<KEY>`), open **Apps → Customer Line**, and click **Load the password-reset sample**.
4. In the space's workflow editor, add the validator **`Customer Line publish check`** to the **Publish** transition (no configuration screen; both company-managed and team-managed projects are declared) and save the workflow.
5. Click **Publish** to verify the block, test the **Customer Line** Rovo agent from **Ask Rovo**, confirm the hash and sign in the panel so **Publish** succeeds, then save the pre-filled weekday sentence on `HELP-31` and confirm **Publish** blocks again.
6. *(Optional live mode)* Configure two text custom field IDs (`customfield_#####`) on the project page, link a Confluence page containing a claim table (`/pages/<id>/`), and clear the sample. Without a claim-id custom field, live passes remain blocked fail-closed so unnamed newer shipments cannot slip through.

---

## Architecture & Forge Modules (`manifest.yml`)

A single deterministic evaluation engine (`src/engine/evaluate.ts`, `src/forge/service.ts`) powers all four Atlassian surfaces:

- **`jira:issuePanel` (`customer-line-panel`):** Row-by-row claim check, SHA-256 field hashes, human hash confirmation, writer sign-off, and stale-receipt indicator.
- **`jira:projectPage` (`customer-line-project`):** Writer enrollment, sample loader, and optional live custom-field settings.
- **`jira:workflowValidator` (`customer-line-publish-validator` — `Customer Line publish check`):** Server-side Jira transition gate across company-managed and team-managed workflows.
- **`rovo:agent` (`customer-line-agent`) + 3 Forge Actions (`assess-help-article`, `explain-help-gap`, `apply-matching-sentence`):** Conversational layer bound by deterministic validation and human hash confirmation.

### Permissions (`manifest.yml`)
- `storage:app`
- `read:jira-work`
- `read:page:confluence`
- `read:space:confluence`

All Jira and Confluence reads execute `asUser()`. No write scopes, no Teamwork Graph scopes, and no Forge LLM calls are requested.

---

## Local Verification & Tests

Requires Node `^22.23.4`, `^24.22.1`, or `>=26.12.1` (verified on Node `v24.22.1` with `@forge/cli` `15.1.0`):

```bash
npm install
npm test            # 27 passed (5 test files)
npm run typecheck   # tsc --noEmit (exit 0)
npx forge lint      # No issues found
```

### What the 27 Vitest Tests Cover (`test/*.test.ts`)
- **Parsing (`parse.test.ts`):** Password-reset sample, instruction-like cell text treated strictly as data, missing columns failing closed, duplicate claim IDs, invalid IDs, Confluence storage-format tables, and malformed rows.
- **Comparison (`compare.test.ts`):** Whitespace/Unicode normalization, extra-word rejection, unresolved issues blocked as `not_shipped`, writer-only + confirmed-hash gates, and mismatched-hash rejection.
- **Evaluation (`evaluate.test.ts`):** Latest resolution timestamp selection, timestamp ties failing closed, unreadable sources hiding text, and stale sign-off invalidation on field or page-version change.
- **Context Security (`context.test.ts`):** Model-supplied issue keys cannot override Forge extension context; authorization derives strictly from Forge `accountId`.
- **End-to-End Journey (`journey.test.ts`):** Full block → exact-match apply → sign → stale re-block loop, live claim-id field fail-closed checks, and rejection of live Jira/Confluence mutations.

---

## Honest Limitations & Non-Goals

- **No Confluence/Jira edits:** Sample mode stores the synthetic article and shipped sentences in Forge app storage (`@forge/kvs`) and does not modify Confluence pages or Jira issues. Live mode reads them as the signed-in user and tells the writer what sentence to paste.
- **No Teamwork Graph connection:** The panel and Rovo explicitly state `"Teamwork Graph is not connected. This is not a pass."` This app does not enter the Teamwork Graph bonus.
- **No MCP / Marketplace / Runs on Atlassian claims:** `rovo:mcp` is not declared, the app is distributed via Forge Sharing (not Marketplace), and `forge eligibility` is not claimed as passed.
- **Verification boundary:** Customer Line proves the claim table matches the shipped Jira field; it does not verify that the Jira field itself is accurate in production.
- **Demo writer list:** Writers are Atlassian account IDs stored in Forge app storage so any judge can self-enroll on a demo site; production deployments would replace this with a Jira group or project role check.
