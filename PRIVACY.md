# Deploy Relay privacy notice

Deploy Relay is a Forge app for deployment triage in Atlassian Rovo. When a user asks it to look up a Jira issue or triage a deployment, the app uses Atlassian APIs under that user's permissions. It reads Jira issue keys, summaries and labels, and reads the linked Confluence page for its designated next action. It returns the matching issue and relevant runbook evidence to Rovo for the user's response.

Deploy Relay does not have app-managed persistent storage, send evidence to a separate external service, or log issue or runbook content. Its diagnostic logging includes the API operation and HTTP status for failed reads. Atlassian operates Forge and Rovo and handles platform data under its own privacy terms.

For questions about Deploy Relay, use the project's GitHub issues. Avoid including private site data, tokens, or issue contents in public reports.

[Deploy Relay support](https://github.com/veldig/deploy-relay/issues) · [Atlassian privacy policy](https://www.atlassian.com/legal/privacy-policy)
