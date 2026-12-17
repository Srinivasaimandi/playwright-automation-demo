// Combines everything the auto-heal workflow collected into a decision and the texts it publishes.
//
// Usage: node scripts/heal/build-report.mjs [--work heal-work]
//
// Reads from the work folder (each file is optional unless noted):
//   run.json                 `gh run view` output for the failed run (required)
//   failed-log.txt           tail of the failed steps' logs
//   original-failures.json   failures in the failed run (extract-failures.mjs)
//   reproduce-failures.json  failures when the failing tests were re-run before healing
//   heal-report.json         the healer's report (see .github/heal/heal-prompt.md for the format)
//   guard.json               check-heal-diff.mjs result
//   verify-failures.json     failures in the full-suite run after healing
// Environment: APP_SHA, HEAL_RUN_URL, PENDING_PR_URL, DRY_RUN, and the outcomes of the workflow's steps:
//   CLAUDE_OUTCOME, LINT_OUTCOME, TYPECHECK_OUTCOME, FORMAT_OUTCOME (success | failure | skipped | '').
//
// Writes to the work folder: decision.json, summary.md, pr-body.md, commit-message.txt, issues.json.
// Under GitHub Actions also writes `open_pr`, `has_issues` and `outcome` to $GITHUB_OUTPUT.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({ options: { work: { type: 'string', default: 'heal-work' } } });
const work = args.work;
const env = process.env;

const readJson = (name) => {
  const path = join(work, name);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    console.warn(`Could not parse ${path}: ${error.message}`);
    return null;
  }
};
const readText = (name) =>
  existsSync(join(work, name)) ? readFileSync(join(work, name), 'utf8') : '';

const cell = (text) =>
  String(text ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\s*\n\s*/g, ' ')
    .trim() || '—';
const fence = (text) => `\`\`\`text\n${String(text ?? '').replace(/```/g, "'''")}\n\`\`\``;
const issueKey = (key) => createHash('sha1').update(key).digest('hex').slice(0, 16);

const run = readJson('run.json') ?? {};
const runUrl = run.url ?? '';
const healRunUrl = env.HEAL_RUN_URL ?? '';
const headSha = run.headSha ?? '';
const appSha = env.APP_SHA ?? '';
const original = readJson('original-failures.json');
const reproduce = readJson('reproduce-failures.json');
const healReport = readJson('heal-report.json');
const guard = readJson('guard.json');
const verify = readJson('verify-failures.json');
const failedLog = readText('failed-log.txt');

const healerEntries = new Map((healReport?.tests ?? []).map((entry) => [entry.key, entry]));

const failedSteps = (run.jobs ?? []).flatMap((job) =>
  (job.steps ?? [])
    .filter((step) => step.conclusion === 'failure')
    .map((step) => `${job.name} › ${step.name}`),
);

const context = [
  `- Failed run: ${runUrl || 'unknown'}`,
  `- Commit: \`${headSha.slice(0, 12) || 'unknown'}\` on \`${run.headBranch ?? 'unknown'}\``,
  `- App commit: \`${appSha.slice(0, 12) || 'unknown'}\``,
  healRunUrl ? `- Auto-heal run: ${healRunUrl}` : null,
]
  .filter(Boolean)
  .join('\n');

const decision = {
  outcome: '',
  openPr: false,
  healed: [],
  unhealed: [],
  notReproduced: [],
  flaky: original?.flaky ?? [],
  rejection: null,
  issues: [],
};
const summary = [];

function failureDetails(failure) {
  const entry = healerEntries.get(failure.key) ?? {};
  const lines = [
    `- **Test:** ${failure.title}`,
    `- **File:** \`${failure.location}\` (project \`${failure.project}\`)`,
    `- **Classification:** ${entry.classification ?? 'not diagnosed'}`,
  ];
  if (entry.rootCause) lines.push(`- **Root cause:** ${entry.rootCause}`);
  if (entry.evidence) lines.push(`- **Evidence:** ${entry.evidence}`);
  if (entry.expected || entry.actual) {
    lines.push(`- **Expected:** ${entry.expected ?? '—'}`, `- **Actual:** ${entry.actual ?? '—'}`);
  }
  if (entry.appFixSuggestion) lines.push(`- **Suggested app fix:** ${entry.appFixSuggestion}`);
  if (entry.notes) lines.push(`- **Healer notes:** ${entry.notes}`);
  if (failure.reason) lines.push(`- **Why it was not healed:** ${failure.reason}`);
  const error = failure.errors?.join('\n\n');
  if (error) lines.push('', '**Error**', fence(error));
  return lines.join('\n');
}

if (env.PENDING_PR_URL) {
  decision.outcome = 'skipped-pending-pr';
  summary.push(
    '## Auto-heal skipped',
    '',
    `An earlier auto-heal pull request is still open: ${env.PENDING_PR_URL}`,
    'Review and merge or close it first; this run changed nothing.',
    '',
    context,
  );
} else if (!original?.resultsFound || original.failures.length === 0) {
  // The run failed outside the tests: lint, typecheck, install, the web server, history persistence, ...
  decision.outcome = 'non-test-failure';
  const globalErrors = original?.globalErrors ?? [];
  const title = `[auto-heal] Playwright workflow failed outside the tests: ${
    failedSteps.map((step) => step.split(' › ').pop()).join(', ') || 'unknown step'
  }`;
  const body = [
    `The Playwright workflow failed on \`${run.headBranch ?? 'main'}\`, but no test failed, so there was nothing to heal.`,
    '',
    context,
    '',
    '### Failed steps',
    failedSteps.length ? failedSteps.map((step) => `- ${step}`).join('\n') : '- none reported',
    ...(globalErrors.length ? ['', '### Playwright errors', fence(globalErrors.join('\n\n'))] : []),
    ...(original && !original.resultsFound ? ['', `_${original.reason}_`] : []),
    ...(failedLog ? ['', '### Log (last lines of the failed steps)', fence(failedLog.trim())] : []),
  ].join('\n');
  decision.issues.push({ key: issueKey(`run-failure:${failedSteps.join(',')}`), title, body });
  summary.push('## Auto-heal: nothing to heal', '', body);
} else {
  const stillFailingKeys = reproduce?.resultsFound
    ? new Set(reproduce.failures.map((failure) => failure.key))
    : null;
  const reproduceByKey = new Map(
    (reproduce?.failures ?? []).map((failure) => [failure.key, failure]),
  );

  const stillFailing = [];
  for (const failure of original.failures) {
    if (stillFailingKeys && !stillFailingKeys.has(failure.key)) {
      decision.notReproduced.push(failure);
    } else {
      stillFailing.push(reproduceByKey.get(failure.key) ?? failure);
    }
  }

  // Decide whether the healer's changes can be trusted as a whole.
  const checks = {
    lint: env.LINT_OUTCOME ?? '',
    typecheck: env.TYPECHECK_OUTCOME ?? '',
    format: env.FORMAT_OUTCOME ?? '',
  };
  const originalKeys = new Set(original.failures.map((failure) => failure.key));
  const regressions = (verify?.failures ?? []).filter((failure) => !originalKeys.has(failure.key));
  if (!stillFailing.length) {
    decision.rejection = null;
  } else if (
    !guard &&
    (env.CLAUDE_OUTCOME ?? '') !== 'success' &&
    (env.CLAUDE_OUTCOME ?? '') !== 'failure'
  ) {
    decision.rejection =
      'The healer did not run (the app or the tools could not be started; see the workflow log).';
  } else if (!guard?.changed) {
    decision.rejection = 'The healer changed no files.';
  } else if (!guard.ok) {
    decision.rejection = `The changes broke the healing rules:\n${guard.violations.map((v) => `- ${v}`).join('\n')}`;
  } else if (Object.values(checks).some((outcome) => outcome !== 'success')) {
    decision.rejection = `Static checks did not pass: ${Object.entries(checks)
      .map(([name, outcome]) => `${name} ${outcome || 'not run'}`)
      .join(', ')}.`;
  } else if (!verify?.resultsFound) {
    decision.rejection = `The full suite could not be run after healing${verify?.reason ? `: ${verify.reason}` : '.'}`;
  } else if (verify.globalErrors.length) {
    decision.rejection = `The full suite reported errors after healing:\n${verify.globalErrors.join('\n')}`;
  } else if (regressions.length) {
    decision.rejection = `The changes broke tests that passed before:\n${regressions
      .map((failure) => `- ${failure.title} (\`${failure.location}\`)`)
      .join('\n')}`;
  }
  const changesAccepted = Boolean(stillFailing.length) && decision.rejection === null;
  const verifyKeys = new Set((verify?.failures ?? []).map((failure) => failure.key));

  for (const failure of stillFailing) {
    const entry = healerEntries.get(failure.key);
    if (changesAccepted && !verifyKeys.has(failure.key)) {
      decision.healed.push(failure);
      continue;
    }
    let reason;
    if (entry && entry.classification && entry.classification !== 'test-defect') {
      reason = `Classified as ${entry.classification}: auto-heal changes test code only, so this needs a fix elsewhere.`;
    } else if (!changesAccepted) reason = decision.rejection;
    else if (entry?.status === 'healed')
      reason = 'The healer reported a fix, but the test still fails in the full suite.';
    else if (entry) reason = 'The healer could not fix it within 3 attempts.';
    else reason = 'The healer did not report on this test.';
    decision.unhealed.push({ ...failure, reason });
  }

  decision.openPr = changesAccepted && decision.healed.length > 0;
  decision.outcome = decision.openPr
    ? decision.unhealed.length
      ? 'partially-healed'
      : 'healed'
    : stillFailing.length
      ? 'not-healed'
      : 'not-reproducible';

  for (const failure of decision.unhealed) {
    decision.issues.push({
      key: issueKey(failure.key),
      title: `[auto-heal] ${failure.title.slice(0, 180)} (${failure.file})`,
      body: [
        'This Playwright test fails on `main` and auto-heal could not fix it.',
        '',
        context,
        '',
        failureDetails(failure),
        ...(failure.attachments?.length
          ? [
              '',
              `Screenshots, traces and the page snapshot are in the \`auto-heal\` artifact of the auto-heal run and the \`playwright-results\` artifact of the failed run.`,
            ]
          : []),
      ].join('\n'),
    });
  }

  // Summary for the job page.
  const titles = {
    healed: '## Auto-heal: all failing tests healed',
    'partially-healed': '## Auto-heal: some failing tests healed',
    'not-healed': '## Auto-heal: failing tests could not be healed',
    'not-reproducible': '## Auto-heal: failures did not reproduce',
  };
  summary.push(titles[decision.outcome], '', context, '');
  summary.push(
    '| Result | Count |',
    '| --- | --- |',
    `| Failed in the run | ${original.failures.length} |`,
    `| Passed when re-run (not reproducible) | ${decision.notReproduced.length} |`,
    `| Healed and verified | ${decision.healed.length} |`,
    `| Not healed | ${decision.unhealed.length} |`,
    `| Flaky in the run (passed on retry) | ${decision.flaky.length} |`,
    '',
  );
  if (decision.healed.length) {
    summary.push('### Healed', '', '| Test | Root cause | Change |', '| --- | --- | --- |');
    for (const failure of decision.healed) {
      const entry = healerEntries.get(failure.key) ?? {};
      summary.push(
        `| ${cell(failure.title)} (\`${failure.location}\`) | ${cell(entry.rootCause)} | ${cell(entry.change)} |`,
      );
    }
    summary.push('');
  }
  if (decision.rejection && stillFailing.length) {
    summary.push('### Changes rejected', '', decision.rejection, '');
  }
  if (decision.unhealed.length) {
    summary.push('### Not healed', '');
    for (const failure of decision.unhealed) summary.push(failureDetails(failure), '', '---', '');
  }
  if (decision.notReproduced.length) {
    summary.push(
      '### Not reproducible',
      '',
      'These failed in the run but passed when re-run (with up to 2 retries), so they were left alone. Watch them for flakiness.',
      '',
      ...decision.notReproduced.map((failure) => `- ${failure.title} (\`${failure.location}\`)`),
      '',
    );
  }
  if (healReport?.summary) summary.push('### Healer summary', '', healReport.summary, '');
  if (env.CLAUDE_OUTCOME && env.CLAUDE_OUTCOME !== 'success') {
    summary.push(`_The healer step ended with \`${env.CLAUDE_OUTCOME}\`; see its log._`, '');
  }

  // Pull request text.
  if (decision.openPr) {
    const prBody = [
      '## Auto-heal: Playwright test fixes',
      '',
      `Tests failed on \`main\`. This PR fixes the ones that failed because of **test defects**. It changes only files under \`tests/\`.`,
      '',
      context,
      '',
      '### Healed tests',
      '',
      '| Test | Classification | Root cause | Change |',
      '| --- | --- | --- | --- |',
      ...decision.healed.map((failure) => {
        const entry = healerEntries.get(failure.key) ?? {};
        return `| ${cell(failure.title)} (\`${failure.location}\`) | ${cell(entry.classification)} | ${cell(entry.rootCause)} | ${cell(entry.change)} |`;
      }),
      '',
      '### How it was verified',
      '',
      '- Only files under `tests/` changed; no skipped tests, fixed waits, forced actions, widened timeouts or removed assertions.',
      '- `npm run lint`, `npm run typecheck` and `npm run format:check` pass.',
      `- The full suite was run after the fix: ${verify?.stats ? `${verify.stats.expected} passed, ${verify.stats.unexpected} failed, ${verify.stats.flaky} flaky, ${verify.stats.skipped} skipped` : 'see the auto-heal run'}. No test that passed before fails now.`,
      '',
      '### Changed files',
      '',
      ...(guard?.changedFiles ?? []).map((path) => `- \`${path}\``),
      ...(decision.unhealed.length
        ? [
            '',
            '### Still failing (not fixed by this PR)',
            '',
            'These are tracked in issues labelled `auto-heal`, so CI on this PR still fails for them:',
            '',
            ...decision.unhealed.map((failure) => {
              const entry = healerEntries.get(failure.key) ?? {};
              return `- ${failure.title} (\`${failure.location}\`): ${entry.classification ?? 'not diagnosed'}`;
            }),
          ]
        : []),
      '',
      'Review the diff like any other change: the healer may have misread the requirement.',
      '',
      '🤖 Generated with [Claude Code](https://claude.com/claude-code)',
    ].join('\n');
    writeFileSync(join(work, 'pr-body.md'), `${prBody}\n`);
    const subjects = decision.healed.map((failure) => failure.file);
    writeFileSync(
      join(work, 'commit-message.txt'),
      `test: auto-heal ${decision.healed.length} failing Playwright test(s)\n\nHealed in ${[...new Set(subjects)].join(', ')}.\nFailed run: ${runUrl}\n\nCo-Authored-By: Claude <noreply@anthropic.com>\n`,
    );
  }
}

if (env.DRY_RUN === 'true') {
  summary.unshift(
    '> **Dry run:** nothing was pushed and no pull request or issue was created.',
    '',
  );
}

writeFileSync(join(work, 'decision.json'), `${JSON.stringify(decision, null, 2)}\n`);
writeFileSync(join(work, 'issues.json'), `${JSON.stringify(decision.issues, null, 2)}\n`);
writeFileSync(join(work, 'summary.md'), `${summary.join('\n')}\n`);

console.log(
  `Outcome: ${decision.outcome}; healed ${decision.healed.length}, not healed ${decision.unhealed.length}, issues ${decision.issues.length}, open PR ${decision.openPr}.`,
);
if (env.GITHUB_OUTPUT) {
  appendFileSync(
    env.GITHUB_OUTPUT,
    `open_pr=${decision.openPr}\nhas_issues=${decision.issues.length > 0}\noutcome=${decision.outcome}\n`,
  );
}
