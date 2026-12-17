// Reads a Playwright JSON report and writes a compact list of the tests that failed.
//
// Usage:
//   node scripts/heal/extract-failures.mjs --results <results.json> --out <failures.json> [--artifact-root <dir>]
//
// --artifact-root: where the run's `test-results/` folder now lives (for example a downloaded artifact).
// Attachment paths in the report are absolute paths from the machine that ran the tests; they are rebased onto
// this folder so the healer can open error-context.md files and screenshots.
//
// Prints the number of failing tests and, under GitHub Actions, writes it to $GITHUB_OUTPUT as `count`.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join, relative, sep } from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';

const MAX_ERROR_LENGTH = 4000;

const { values: args } = parseArgs({
  options: {
    results: { type: 'string' },
    out: { type: 'string' },
    'artifact-root': { type: 'string' },
  },
});

if (!args.results || !args.out) {
  console.error('Usage: extract-failures.mjs --results <results.json> --out <failures.json>');
  process.exit(2);
}

// eslint-disable-next-line no-control-regex
const stripAnsi = (text) => String(text ?? '').replace(/\u001b\[[0-9;]*[A-Za-z]/g, '');

const truncate = (text) =>
  text.length > MAX_ERROR_LENGTH ? `${text.slice(0, MAX_ERROR_LENGTH)}\n… (truncated)` : text;

/** Maps a spec path from the report (relative to the test dir) to a path relative to the repo root. */
function toRepoPath(rootDir, file) {
  const candidate = relative(process.cwd(), join(rootDir, file));
  if (!candidate.startsWith('..') && !isAbsolute(candidate)) return candidate.split(sep).join('/');
  // The report came from another machine: assume the test dir is a top-level folder of the repo.
  return `${basename(rootDir)}/${file}`;
}

/** Rebases an absolute attachment path onto the folder that now holds `test-results/`. */
function toLocalAttachment(attachmentPath, artifactRoot) {
  if (!attachmentPath) return null;
  const marker = `${sep}test-results${sep}`;
  const index = attachmentPath.lastIndexOf(marker);
  if (index === -1 || !artifactRoot) return attachmentPath;
  const local = join(artifactRoot, 'test-results', attachmentPath.slice(index + marker.length));
  return existsSync(local) ? local.split(sep).join('/') : null;
}

function emptyResult(reason) {
  return {
    resultsFound: false,
    reason,
    stats: null,
    globalErrors: [],
    failures: [],
    flaky: [],
    locations: [],
  };
}

function extract(report, artifactRoot) {
  const rootDir = report.config?.rootDir ?? 'tests';
  const failures = [];
  const flaky = [];

  const walk = (suite, titlePath) => {
    // The top-level suite is the file itself; its title is the file path, so leave it out of the title path.
    const path = suite.file && suite.title === suite.file ? titlePath : [...titlePath, suite.title];
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        if (test.status !== 'unexpected' && test.status !== 'flaky') continue;
        const file = toRepoPath(rootDir, spec.file);
        const entry = {
          key: `${file} › ${[...path, spec.title].join(' › ')}`,
          file,
          line: spec.line,
          column: spec.column,
          location: `${file}:${spec.line}`,
          title: [...path, spec.title].join(' › '),
          project: test.projectName,
          status: test.status,
        };
        if (test.status === 'flaky') {
          flaky.push(entry);
          continue;
        }
        const last = test.results?.at(-1) ?? {};
        const errors = (last.errors?.length ? last.errors : [last.error].filter(Boolean)).map(
          (error) => truncate(stripAnsi(error.message ?? error.value ?? JSON.stringify(error))),
        );
        const attachments = (last.attachments ?? [])
          .map((attachment) => ({
            name: attachment.name,
            contentType: attachment.contentType,
            path: toLocalAttachment(attachment.path, artifactRoot),
          }))
          .filter((attachment) => attachment.path);
        failures.push({
          ...entry,
          attempts: test.results?.length ?? 0,
          errors,
          attachments,
        });
      }
    }
    for (const child of suite.suites ?? []) walk(child, path);
  };

  for (const suite of report.suites ?? []) walk(suite, []);

  return {
    resultsFound: true,
    stats: report.stats ?? null,
    globalErrors: (report.errors ?? []).map((error) =>
      truncate(stripAnsi(error.message ?? JSON.stringify(error))),
    ),
    failures,
    flaky,
    locations: [...new Set(failures.map((failure) => failure.location))],
  };
}

let result;
if (!existsSync(args.results)) {
  result = emptyResult(`No Playwright JSON report at ${args.results}`);
} else {
  try {
    result = extract(JSON.parse(readFileSync(args.results, 'utf8')), args['artifact-root']);
  } catch (error) {
    result = emptyResult(`Could not read ${args.results}: ${error.message}`);
  }
}

writeFileSync(args.out, `${JSON.stringify(result, null, 2)}\n`);
console.log(
  result.resultsFound
    ? `${result.failures.length} failing test(s), ${result.flaky.length} flaky, ${result.globalErrors.length} global error(s).`
    : result.reason,
);
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `count=${result.failures.length}\n`);
}
