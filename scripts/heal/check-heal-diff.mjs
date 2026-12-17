// Checks the working-tree changes the healer made before anything is pushed.
// The healer's own instructions forbid these changes; this script makes sure, independently of the model.
//
// Usage: node scripts/heal/check-heal-diff.mjs --out <guard.json>
//
// Rules:
//   - Only files under tests/ may change (the app submodule, config, workflows and scripts may not).
//   - The app submodule must have no local edits.
//   - Added lines must not skip, focus or force tests, or add fixed waits.
//   - A spec must not lose `expect(` assertions overall.
//
// Exits 1 when a rule is broken. Writes { ok, changed, changedFiles, violations } to --out.
import { spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({ options: { out: { type: 'string' } } });

const ALLOWED_PREFIX = 'tests/';
const IGNORED_PREFIXES = [
  'heal-work/',
  'test-results/',
  'playwright-report/',
  '.playwright-history/',
];

const FORBIDDEN_ADDITIONS = [
  {
    pattern: /\b(?:test|describe|it)\s*\.\s*(?:skip|fixme|fail|only)\s*\(/,
    reason: 'skips, focuses or expects a test to fail',
  },
  { pattern: /\bwaitForTimeout\s*\(/, reason: 'adds a fixed wait (waitForTimeout)' },
  { pattern: /\bforce\s*:\s*true\b/, reason: 'forces an action (force: true)' },
  { pattern: /\btest\s*\.\s*setTimeout\s*\(|\btimeout\s*:\s*\d{5,}/, reason: 'widens a timeout' },
];

function git(...gitArgs) {
  const result = spawnSync('git', gitArgs, { encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(`git ${gitArgs.join(' ')} failed: ${result.stderr.trim()}`);
  }
  return result.stdout;
}

const violations = [];

// Changed and untracked files in the main repo; submodule pointer changes are ignored because the
// workflow moves `app` to the latest upstream commit on purpose.
const changedFiles = git(
  'status',
  '--porcelain',
  '--untracked-files=all',
  '--ignore-submodules=all',
)
  .split('\n')
  .filter(Boolean)
  .map((line) => line.slice(3).replace(/^"|"$/g, ''))
  .map((path) => (path.includes(' -> ') ? path.split(' -> ')[1] : path))
  .filter((path) => !IGNORED_PREFIXES.some((prefix) => path.startsWith(prefix)));

for (const path of changedFiles) {
  if (!path.startsWith(ALLOWED_PREFIX)) {
    violations.push(`${path}: only files under ${ALLOWED_PREFIX} may change`);
  }
}

const appChanges = git('-C', 'app', 'status', '--porcelain').trim();
if (appChanges) {
  violations.push(`app/: the application under test was modified:\n${appChanges}`);
}

// Inspect the added and removed lines of tracked files, plus new untracked files under tests/.
const diff = git('diff', '--unified=0', '--no-color', 'HEAD', '--', ALLOWED_PREFIX);
const expectBalance = new Map();
let currentFile = null;
for (const line of diff.split('\n')) {
  if (line.startsWith('+++ ')) {
    currentFile = line.slice(4).replace(/^b\//, '');
    continue;
  }
  if (line.startsWith('--- ')) continue;
  if (!currentFile || currentFile === '/dev/null') continue;
  const isAdded = line.startsWith('+');
  const isRemoved = line.startsWith('-');
  if (!isAdded && !isRemoved) continue;
  const content = line.slice(1);
  const expects = (content.match(/\bexpect(?:\.soft)?\s*\(/g) ?? []).length;
  expectBalance.set(
    currentFile,
    (expectBalance.get(currentFile) ?? 0) + (isAdded ? expects : -expects),
  );
  if (isAdded) {
    for (const { pattern, reason } of FORBIDDEN_ADDITIONS) {
      if (pattern.test(content)) violations.push(`${currentFile}: ${reason}: ${content.trim()}`);
    }
  }
}

const untracked = git('ls-files', '--others', '--exclude-standard', '--', ALLOWED_PREFIX)
  .split('\n')
  .filter(Boolean);
for (const path of untracked) {
  for (const content of readFileSync(path, 'utf8').split('\n')) {
    for (const { pattern, reason } of FORBIDDEN_ADDITIONS) {
      if (pattern.test(content)) violations.push(`${path}: ${reason}: ${content.trim()}`);
    }
  }
}

for (const [file, balance] of expectBalance) {
  if (balance < 0) {
    violations.push(`${file}: removes ${-balance} more expect() assertion(s) than it adds`);
  }
}

const result = {
  ok: violations.length === 0,
  changed: changedFiles.length > 0,
  changedFiles,
  violations,
};

if (args.out) writeFileSync(args.out, `${JSON.stringify(result, null, 2)}\n`);
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `changed=${result.changed}\n`);
}

if (!result.changed) {
  console.log('The healer changed no files.');
} else {
  console.log(`Changed files:\n${changedFiles.map((path) => `  ${path}`).join('\n')}`);
}
if (!result.ok) {
  console.error(
    `Rejected changes:\n${violations.map((violation) => `  - ${violation}`).join('\n')}`,
  );
  process.exit(1);
}
