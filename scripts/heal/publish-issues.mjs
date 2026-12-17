// Opens one GitHub issue per failure auto-heal could not fix, or comments on the issue already open for it.
//
// Usage: node scripts/heal/publish-issues.mjs [--work heal-work]
// Environment: GH_TOKEN (needs issues: write), GITHUB_REPOSITORY (owner/name), optional HEAL_LABEL.
//
// Issues are matched by a hidden `auto-heal-key` marker in their body, so a test that keeps failing gets a
// comment per run instead of a new issue each time. Appends the issue links to <work>/issue-links.md.
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({ options: { work: { type: 'string', default: 'heal-work' } } });
const token = process.env.GH_TOKEN;
const repository = process.env.GITHUB_REPOSITORY;
const label = process.env.HEAL_LABEL ?? 'auto-heal';
const apiUrl = process.env.GITHUB_API_URL ?? 'https://api.github.com';

if (!token || !repository) {
  console.error('GH_TOKEN and GITHUB_REPOSITORY are required.');
  process.exit(2);
}

async function github(method, path, body) {
  const response = await fetch(`${apiUrl}${path}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    throw new Error(`${method} ${path} failed: ${response.status} ${await response.text()}`);
  }
  return response.status === 204 ? null : response.json();
}

const marker = (key) => `<!-- auto-heal-key: ${key} -->`;

async function openIssuesWithLabel() {
  const issues = [];
  for (let page = 1; page <= 10; page += 1) {
    const batch = await github(
      'GET',
      `/repos/${repository}/issues?state=open&labels=${encodeURIComponent(label)}&per_page=100&page=${page}`,
    );
    issues.push(...batch.filter((issue) => !issue.pull_request));
    if (batch.length < 100) break;
  }
  return issues;
}

const planned = JSON.parse(readFileSync(join(args.work, 'issues.json'), 'utf8'));
if (!planned.length) {
  console.log('No issues to publish.');
  process.exit(0);
}

const existing = await openIssuesWithLabel();
const links = [];
let failed = 0;

for (const issue of planned) {
  const body = `${marker(issue.key)}\n${issue.body}`.slice(0, 65_000);
  try {
    const match = existing.find((candidate) => candidate.body?.includes(marker(issue.key)));
    if (match) {
      await github('POST', `/repos/${repository}/issues/${match.number}/comments`, {
        body: `Still failing in a later run.\n\n${issue.body}`.slice(0, 65_000),
      });
      links.push(`- Updated #${match.number}: ${match.html_url}`);
      console.log(`Commented on #${match.number} (${issue.title})`);
    } else {
      const created = await github('POST', `/repos/${repository}/issues`, {
        title: issue.title,
        body,
        labels: [label],
      });
      links.push(`- Opened #${created.number}: ${created.html_url}`);
      console.log(`Opened #${created.number} (${issue.title})`);
    }
  } catch (error) {
    failed += 1;
    console.error(`Could not publish "${issue.title}": ${error.message}`);
  }
}

appendFileSync(join(args.work, 'issue-links.md'), `${links.join('\n')}\n`);
if (failed) process.exit(1);
