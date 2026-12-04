import api, { route } from '@forge/api';
import { readEvidence, type EvidenceReader, type Issue, type Runbook, jiraSiteOrigin } from './evidence';

const fields = 'summary,labels';
const options = { headers: { Accept: 'application/json' } };

async function readJson<T>(operation: string, request: Promise<{ status: number; ok: boolean; json(): Promise<unknown> }>) {
  const response = await request;
  if (response.status === 403 || response.status === 404) return;
  if (!response.ok) {
    console.warn('Atlassian read failed', operation, response.status);
    throw new Error('Atlassian API request failed');
  }
  return await response.json() as T;
}

async function withSiteUrl(issues: Issue[]) {
  if (issues.every(issue => jiraSiteOrigin(issue.self))) return issues;
  const info = await readJson<{ baseUrl: string }>('jira-site',
    api.asUser().requestJira(route`/rest/api/3/serverInfo`, options),
  );
  return issues.map(issue => ({ ...issue, self: jiraSiteOrigin(issue.self) ?? info?.baseUrl ?? '' }));
}

const reader: EvidenceReader = {
  async issue(key) {
    const issue = await readJson<Issue>('jira-issue',
      api.asUser().requestJira(route`/rest/api/3/issue/${key}?fields=${fields}`, options),
    );
    if (issue) return (await withSiteUrl([issue]))[0];
  },
  async incidents(deploymentId) {
    const jql = 'labels = "deploy-incident" AND labels = "' + deploymentId + '" ORDER BY key ASC';
    const result = await readJson<{ issues: Issue[]; isLast?: boolean; nextPageToken?: string }>('jira-search',
      api.asUser().requestJira(route`/rest/api/3/search/jql?jql=${jql}&fields=${fields}&maxResults=5`, options),
    );
    if (!result) throw new Error('Jira search unavailable');
    return { issues: await withSiteUrl(result.issues), complete: !result.nextPageToken && result.isLast !== false };
  },
  runbook: pageId => readJson<Runbook>('confluence-page',
    api.asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=atlas_doc_format`, options),
  ),
};

export function handler(payload: Parameters<typeof readEvidence>[1]) {
  return readEvidence(reader, payload);
}
