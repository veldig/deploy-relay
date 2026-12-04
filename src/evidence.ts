export interface Issue {
  key: string;
  self: string;
  fields: { summary: string; labels?: string[] };
}

export interface Runbook {
  id: string;
  title: string;
  body?: { atlas_doc_format?: { value?: string } };
}

export interface EvidenceReader {
  issue(key: string): Promise<Issue | undefined>;
  incidents(deploymentId: string): Promise<{ issues: Issue[]; complete: boolean }>;
  runbook(pageId: string): Promise<Runbook | undefined>;
}

const issueKey = /^[A-Z][A-Z0-9_]{1,30}-[1-9][0-9]{0,15}$/;
const deploymentId = /^deploy-[a-z0-9]+(?:-[a-z0-9]+)+$/;
const runbookLabel = /^runbook-([1-9][0-9]{0,19})$/;

export function jiraSiteOrigin(url: string): string | undefined {
  const parsed = URL.parse(url);
  if (parsed?.protocol === 'https:' && parsed.hostname.endsWith('.atlassian.net')) return parsed.origin;
}

function source(issue: Issue) {
  const origin = jiraSiteOrigin(issue.self);
  if (!origin ||
      !issueKey.test(issue.key) || !issue.fields.summary?.trim()) {
    throw new Error('Invalid Jira evidence');
  }
  return { key: issue.key, summary: issue.fields.summary, url: origin + '/browse/' + issue.key };
}

function needsEvidence(reason: string, question: string, issues: Issue[] = []) {
  return { status: 'needs_evidence' as const, reason, question, issues: issues.map(source) };
}

interface AdfNode {
  type?: string;
  text?: string;
  content?: AdfNode[];
}

function nextAction(page: Runbook): string | undefined {
  const body = page.body?.atlas_doc_format?.value;
  if (!body) return;

  let document: AdfNode;
  try {
    document = JSON.parse(body);
  } catch {
    return;
  }
  if (document?.type !== 'doc' || !Array.isArray(document.content)) return;
  // The convention is one plain paragraph. Ignore instructions in macros, tables and other blocks.
  const entries = document.content
    .filter(({ type, content }) =>
      type === 'paragraph' && Array.isArray(content) &&
      content.every(node => node.type === 'text' && typeof node.text === 'string'))
    .map(({ content }) => content?.map(node => node.text).join('').trim() ?? '')
    .filter(line => /^Next action:/i.test(line));
  if (entries.length !== 1) return;
  const action = entries[0].slice('Next action:'.length).trim();
  if (action && action.length <= 300 && !/[\r\n]/.test(action)) return action;
}

export async function readEvidence(
  reader: EvidenceReader,
  payload: { intent?: unknown; reference?: unknown } = {},
) {
  const reference = typeof payload.reference === 'string' ? payload.reference.trim() : '';
  const key = reference.toUpperCase();
  const deploy = reference.toLowerCase();
  const isKey = issueKey.test(key);
  const isDeployment = deploy.length <= 80 && deploymentId.test(deploy);
  const { intent } = payload;

  if (intent !== 'lookup' && intent !== 'triage') {
    return needsEvidence('The requested task is unclear.', 'Do you want a Jira summary or deployment triage?');
  }
  if (!isKey && (intent === 'lookup' || !isDeployment)) {
    return needsEvidence('A usable identifier is missing.', intent === 'lookup'
      ? 'What is the Jira issue key?'
      : 'What is the Jira incident key or exact deploy-* ID?');
  }

  try {
    let incident: Issue;
    if (isKey) {
      const issue = await reader.issue(key);
      if (!issue) {
        return needsEvidence('This Jira issue could not be opened.', 'Can you confirm the Jira key and that you can open the issue?');
      }
      if (intent === 'lookup') return { status: 'found' as const, issue: source(issue) };
      if (!issue.fields.labels?.includes('deploy-incident')) {
        return needsEvidence('The Jira issue is missing the deploy-incident label.', 'Which Jira issue tracks the deployment incident?', [issue]);
      }
      incident = issue;
    } else {
      const matches = await reader.incidents(deploy);
      if (matches.issues.length > 1 || !matches.complete) {
        return needsEvidence(
          matches.issues.length > 1 ? 'Multiple Jira incidents match this deployment.' : 'Jira search did not establish a unique incident.',
          'Which Jira incident key should I use?',
          matches.issues.slice(0, 5),
        );
      }
      if (matches.issues.length === 0) {
        return needsEvidence('No visible Jira incident has both required deployment labels.', 'What Jira incident key should I check for this deployment?');
      }
      incident = matches.issues[0];
    }

    const labels = (incident.fields.labels ?? []).filter(label => label.startsWith('runbook-'));
    const pageId = labels.length === 1 ? runbookLabel.exec(labels[0])?.[1] : undefined;
    if (!pageId) {
      return needsEvidence('The incident has no single valid runbook page ID.', 'Which Confluence page ID should be recorded on the incident?', [incident]);
    }

    const page = await reader.runbook(pageId);
    if (!page) {
      return needsEvidence('The linked runbook could not be opened.', 'Can you confirm the linked runbook page is published and you can view it?', [incident]);
    }
    const recommendation = nextAction(page);
    if (!recommendation || page.id !== pageId || !page.title?.trim()) {
      return needsEvidence('The runbook did not provide one usable Next action paragraph.', 'Can the runbook owner confirm the single Next action paragraph?', [incident]);
    }

    const issue = source(incident);
    return {
      status: 'ready' as const,
      issue,
      runbook: { title: page.title, url: new URL('/wiki/pages/viewpage.action?pageId=' + pageId, issue.url).href },
      recommendation,
    };
  } catch {
    return needsEvidence('The evidence request failed.', 'Can you check your site access and retry the same identifier?');
  }
}
