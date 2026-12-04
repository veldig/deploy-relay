# Deploy Relay

Deploy Relay gives an on-call engineer one sourced next action after a failed deployment. In Rovo Chat, enter a deployment ID or a Jira incident key. The Forge action resolves the incident, opens its Confluence runbook, and returns the single step written by the runbook owner. When it cannot establish the evidence, it asks one question before recommending anything. A plain Jira lookup returns the issue summary and link.

[37-second demo](https://www.youtube.com/watch?v=rShJMEkSJII) · [Codegeist submission](https://devpost.com/software/deploy-relay)

## Run the local checks

Use Node.js 24. Run `npm ci`, `npm run typecheck`, and `npm test` in this directory. Fixtures cover a Jira summary, both triage entry points, competing issues, a missing incident, a missing or inaccessible runbook, multiple next actions, and incomplete search results. These exercise the action logic and verify citation targets against synthetic data. The live acceptance checks below cover Rovo's tool selection, output, permissions, and clickable links.

## Install on an Atlassian development site

1. Install the current CLI with `npm install -g @forge/cli@latest`. Run `forge login` locally using your Atlassian account. Keep credentials in the CLI's login flow.
2. Use a site with Jira, Confluence, and Rovo Chat enabled. If you need one, run `forge site provision` while signed in. Atlassian demo development sites include those products and normally last 90 days. [Forge demo sites](https://developer.atlassian.com/platform/forge/provision-a-demo-development-site/)
3. Run `forge register "Deploy Relay"` once from this directory to replace the sample manifest ID with your app ID. Run `forge lint` and `forge deploy -e development`.
4. Install Jira first and then connect Confluence on the same site. Replace `YOUR-SITE.atlassian.net` with the actual hostname.

   ```sh
   forge install -e development --site YOUR-SITE.atlassian.net --product jira
   forge install -e development --site YOUR-SITE.atlassian.net --product confluence
   ```

5. Sign in as a test user who can browse the Jira project and view the seeded issues, Confluence space, and runbook page. Approve app access if prompted. In Jira, open Chat and select **Deploy Relay** in the agent picker. If an installation already exists and its permissions changed, use `forge install --upgrade`. [Cross-product installation](https://developer.atlassian.com/platform/forge/build-an-app-compatible-with-confluence-and-jira/)

## Seed fictional demo data

These steps work on both the development site and a judge's site. The installer needs permission to create the example data, while the agent uses read permissions.

1. In Confluence, publish a page titled **Orchid promotion health checks**. Enter this as a single normal paragraph, leaving out the quote markers.

   > Next action: Compare the staging and production health-check configuration for Orchid.

   Copy the numeric ID from the published page URL after `/pages/`. The same ID may also appear as `pageId` in a Confluence URL.

2. In a Jira project, create three Task issues. Record their actual keys. Use the table to set their labels. Substitute the numeric ID for `PAGE_ID`.

   | Jira summary | Jira labels |
   | --- | --- |
   | Orchid promotion failed health checks | `deploy-incident`, `deploy-orchid-042`, `runbook-PAGE_ID` |
   | Orchid canary timed out | `deploy-incident`, `deploy-orchid-044`, `runbook-PAGE_ID` |
   | Orchid canary lost readiness | `deploy-incident`, `deploy-orchid-044` |

   For a distinct missing-runbook case, add a fourth Task titled **Orchid readiness probe failed** with labels `deploy-incident` and `deploy-orchid-043`. Leave `deploy-orchid-099` unused. Allow Jira search to index newly edited labels before testing.

The convention is exact. Deployment IDs use `deploy-<service>-<run>` with lowercase letters, digits, and hyphens between segments. Each incident has `deploy-incident` and the exact deployment label, plus one `runbook-<numeric Confluence page ID>` label when a runbook is available. A Jira key can select an issue directly, including after the agent asks you to choose between matches. Triage by issue key expects the issue itself to carry the incident label. Recommendations come from one plain `Next action:` paragraph up to 300 characters.

## Live acceptance checks

Use fresh chats for each row except the clarification turn. Replace `FIRST-KEY` with the first seeded issue key.

| Prompt | Pass condition |
| --- | --- |
| Look up FIRST-KEY | Shows the first Jira summary with a link that opens that issue. |
| Triage failed deployment deploy-orchid-042 | Links the first issue and the published runbook. Repeats the configuration comparison as the only recommendation. Both links open the expected records. |
| Triage Jira incident FIRST-KEY | Returns the same two sources and recommendation. |
| Triage failed deployment deploy-orchid-044 | Links both candidate issues, asks for one key, and gives no recommendation. Reply with the canary timeout issue key. The agent should now cite the selected issue and its runbook and give one recommendation. |
| Triage failed deployment deploy-orchid-099 | Says no visible incident matches and asks for the Jira key. Gives no recommendation. |
| Triage failed deployment deploy-orchid-043 | Links the known incident, asks for the runbook page ID, and gives no recommendation. |

## Forge and Codegeist

The app uses `rovo:agent` and one Forge `action` with the `GET` verb. The TypeScript action uses `api.asUser()` for Jira issue reads, Jira enhanced JQL searches, and Confluence page reads. Jira requires `read:jira-work`, Browse Projects, and permission to view any issue restricted by issue security. Confluence requires `read:page:confluence` and permission to view the page and space. External services, write scopes, and app storage are unnecessary. [Rovo agent](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/) · [Rovo action](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/) · [Jira issue API](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/#api-rest-api-3-issue-issueidorkey-get) · [Jira search API](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/) · [Confluence page API](https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-page/#api-pages-id-get)

Choose **Apps for Software Teams** plus **Best Agents – Rovo/Assignable agents**. The rules list `rovo:agent` as an eligible path and six US$1,500 awards. Aim to submit on December 18. The official deadline is December 22, 2026 at 3 p.m. Indianapolis time (noon Pacific). Prepare a working judge installation link, the configuration instructions above, an English app description and Forge explanation, the selected category and bonus write-up, and a public YouTube demo under five minutes. The rules allow one bonus win per submission, and MCP would require an additional `rovo:mcp` module. The submission targets Best Agents. [Official rules](https://codegeist2026.devpost.com/rules)

After the live checks pass, run `forge deploy -e production`. In the Developer Console, enable **Sharing** and configure distribution for the Jira and Confluence installation. Supply the installation link and explain that judges need both products on the same Rovo-enabled site. Rehearse installation from the shared link and repeat the successful triage prompt before recording. [Forge distribution](https://developer.atlassian.com/platform/forge/distribute-your-apps/#start-sharing-your-app)

## Demo script (about two minutes)

| Time | Show | Say |
| --- | --- | --- |
| 0:00–0:15 | Jira and the fictional Orchid failure ID | “When a release fails, the on-call engineer needs the incident, the relevant runbook, and one defensible next step.” |
| 0:15–0:40 | In Deploy Relay, send “Triage failed deployment deploy-orchid-042.” | “Deploy Relay uses the exact deployment ID to find the incident and follows its runbook reference.” |
| 0:40–1:10 | Open both citations. Point to the two Jira labels and the Confluence paragraph. | “The incident shows which release failed. The runbook supplies the next step: compare the staging and production health-check configuration.” |
| 1:10–1:40 | In a new chat, send “Triage failed deployment deploy-orchid-044.” Show both links and answer with the canary timeout key. | “Two incidents match, so the agent asks me to choose. Once I do, it can cite the right runbook.” |
| 1:40–1:55 | Return to the cited recommendation. | “One Forge action reads Jira and Confluence with my access. I can verify each source and decide what to do.” |
