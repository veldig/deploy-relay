import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readEvidence, type EvidenceReader, type Issue, type Runbook } from '../src/evidence.ts';

const site = 'https://relay-fixture.atlassian.net';
const recommendation = 'Compare the staging and production health-check configuration for Orchid.';
const deploymentId = 'deploy-orchid-042';

function issue(key: string, labels: string[], summary = 'Orchid promotion failed health checks'): Issue {
  return { key, self: site + '/rest/api/3/issue/10001', fields: { summary, labels } };
}

const incident = issue('RELAY-1', ['deploy-incident', deploymentId, 'runbook-7001']);
const duplicate = issue('RELAY-2', ['deploy-incident', deploymentId], 'Orchid promotion timeout');
const unrelated = issue('RELAY-3', ['deploy-incident', 'deploy-orchid-041', 'runbook-7001']);
const unlinked = issue('RELAY-4', ['deploy-incident', 'deploy-orchid-043']);

function page(...paragraphs: string[]): Runbook {
  return {
    id: '7001',
    title: 'Orchid promotion health checks',
    body: {
      atlas_doc_format: {
        value: JSON.stringify({
          type: 'doc',
          version: 1,
          content: paragraphs.map(text => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
        }),
      },
    },
  };
}

function fixture(issues = [incident, unrelated, unlinked], runbook = page('Next action: ' + recommendation)) {
  const calls: string[] = [];
  const reader: EvidenceReader = {
    async issue(key) {
      calls.push('issue:' + key);
      return issues.find(issue => issue.key === key);
    },
    async incidents(id) {
      calls.push('search:' + id);
      return { issues: issues.filter(({ fields }) =>
        fields.labels?.includes('deploy-incident') && fields.labels.includes(id)), complete: true };
    },
    async runbook(id) {
      calls.push('page:' + id);
      return id === runbook.id ? runbook : undefined;
    },
  };
  return { reader, calls };
}

test('milestone: look up a Jira summary without searching or reading a runbook', async () => {
  const { reader, calls } = fixture();
  const result = await readEvidence(reader, { intent: 'lookup', reference: ' relay-1 ' });
  assert.deepEqual(result, {
    status: 'found',
    issue: { key: incident.key, summary: incident.fields.summary, url: site + '/browse/RELAY-1' },
  });
  assert.deepEqual(calls, ['issue:RELAY-1']);
});

for (const reference of [deploymentId, incident.key]) {
  test('correct match and citation from ' + reference, async () => {
    const { reader, calls } = fixture();
    const result = await readEvidence(reader, { intent: 'triage', reference });
    assert.equal(result.status, 'ready');
    assert.equal(result.issue.key, incident.key);
    assert.equal(result.issue.url, site + '/browse/RELAY-1');
    assert.equal(result.runbook.url, site + '/wiki/pages/viewpage.action?pageId=7001');
    assert.equal(result.recommendation, recommendation);
    assert.deepEqual(calls, [reference === deploymentId ? 'search:' + reference : 'issue:' + reference, 'page:7001']);
  });
}

test('ambiguous match lists both issues and asks for one Jira key', async () => {
  const { reader, calls } = fixture([incident, duplicate, unrelated]);
  const result = await readEvidence(reader, { intent: 'triage', reference: deploymentId });
  assert.equal(result.status, 'needs_evidence');
  assert.deepEqual(result.issues.map(({ key }) => key), ['RELAY-1', 'RELAY-2']);
  assert.match(result.question, /which jira incident key/i);
  assert.ok(!('recommendation' in result));
  assert.deepEqual(calls, ['search:' + deploymentId]);
});

test('missing incident asks for the Jira key without recommending an action', async () => {
  const { reader, calls } = fixture([unrelated]);
  const result = await readEvidence(reader, { intent: 'triage', reference: deploymentId });
  assert.equal(result.status, 'needs_evidence');
  assert.deepEqual(result.issues, []);
  assert.match(result.question, /what jira incident key/i);
  assert.ok(!('recommendation' in result));
  assert.deepEqual(calls, ['search:' + deploymentId]);
});

test('missing runbook label asks for the page ID and cites the known incident', async () => {
  const { reader, calls } = fixture();
  const result = await readEvidence(reader, { intent: 'triage', reference: 'deploy-orchid-043' });
  assert.equal(result.status, 'needs_evidence');
  assert.equal(result.issues[0].url, site + '/browse/RELAY-4');
  assert.match(result.question, /which confluence page id/i);
  assert.ok(!('recommendation' in result));
  assert.deepEqual(calls, ['search:deploy-orchid-043']);
});

test('unavailable runbook asks the user to confirm access', async () => {
  const { reader } = fixture([incident], { id: '7002', title: 'Other runbook' });
  const result = await readEvidence(reader, { intent: 'triage', reference: deploymentId });
  assert.equal(result.status, 'needs_evidence');
  assert.match(result.question, /you can view it/i);
  assert.ok(!('recommendation' in result));
});

test('multiple next actions require clarification', async () => {
  const { reader } = fixture([incident], page('Next action: ' + recommendation, 'Next action: Check logs.'));
  const result = await readEvidence(reader, { intent: 'triage', reference: deploymentId });
  assert.equal(result.status, 'needs_evidence');
  assert.match(result.question, /single next action paragraph/i);
  assert.ok(!('recommendation' in result));
});

test('partial Jira results cannot establish a unique incident', async () => {
  const { reader, calls } = fixture();
  reader.incidents = async () => ({ issues: [incident], complete: false });
  const result = await readEvidence(reader, { intent: 'triage', reference: deploymentId });
  assert.equal(result.status, 'needs_evidence');
  assert.equal(result.issues[0].key, incident.key);
  assert.ok(!('recommendation' in result));
  assert.deepEqual(calls, []);
});
