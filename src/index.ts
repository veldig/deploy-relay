import api, { route } from '@forge/api';
import { readEvidence, type EvidenceReader, type Issue, type Runbook } from './evidence.ts';

const fields = 'summary,labels';
const options = { headers: { Accept: 'application/json' } };

async function readJson<T>(request: Promise<{ status: number; ok: boolean; json(): Promise<unknown> }>) {
  const response = await request;
  if (response.status === 403 || response.status === 404) return;
  if (!response.ok) throw new Error('Atlassian API request failed');
  return await response.json() as T;
}

const reader: EvidenceReader = {
  issue: key => readJson<Issue>(api.asUser().requestJira(route`/rest/api/3/issue/${key}?fields=${fields}`, options)),
  async incidents(deploymentId) {
    const jql = 'labels = "deploy-incident" AND labels = "' + deploymentId + '" ORDER BY key ASC';
    const result = await readJson<{ issues: Issue[]; isLast?: boolean; nextPageToken?: string }>(
      api.asUser().requestJira(route`/rest/api/3/search/jql?jql=${jql}&fields=${fields}&maxResults=5`, options),
    );
    if (!result) throw new Error('Jira search unavailable');
    return { issues: result.issues, complete: !result.nextPageToken && result.isLast !== false };
  },
  runbook: pageId => readJson<Runbook>(
    api.asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=atlas_doc_format`, options),
  ),
};

export function handler(payload: Parameters<typeof readEvidence>[1]) {
  return readEvidence(reader, payload);
}
