# CI auto-heal

`.github/workflows/heal-on-failure.yml` runs when the **Playwright** workflow fails on `main`. It re-runs the
failing tests and lets Claude Code fix the ones that fail because of test defects. Fixes that pass its checks are
pushed and opened as a pull request; every failure it cannot fix gets a detailed GitHub issue. It never merges
anything, and it never changes the app under test.

## What a run does

1. **Inspect.** Reads the failed run with `gh`: commit, failed steps, the tail of the failed logs. If an earlier
   auto-heal pull request (label `auto-heal`) is still open, it stops and says so in the job summary.
2. **Collect.** Downloads the failed run's `playwright-results` artifact and lists the failing tests from
   `test-results/results.json` (`scripts/heal/extract-failures.mjs`). If no test failed (lint, typecheck, install or
   the history step failed instead), it skips to the report with the failed steps and log.
3. **Reproduce.** Re-runs only the failing tests against the latest app `main`, with CI's 2 retries. Tests that pass
   now are reported as not reproducible and left alone.
4. **Heal.** Starts the app and runs Claude Code headless with `.github/heal/heal-prompt.md`. Claude hands each
   spec to the `playwright-test-healer` agent (`.claude/agents/`), which explores the app with the Playwright MCP
   browser (headless Chrome). It makes at most 3 attempts per test and writes `heal-work/heal-report.json`. Claude may
   only edit files and run Playwright, Prettier, ESLint and `tsc`; it cannot commit, push, or call `gh` or the network.
5. **Check, independently of Claude.**
   - `scripts/heal/check-heal-diff.mjs`: only files under `tests/` changed, `app/` is untouched, and no
     `skip`/`fixme`/`fail`/`only`, `waitForTimeout`, `force: true`, wider timeouts or removed `expect()` calls.
   - `npm run lint`, `npm run typecheck`, `npm run format:check`.
   - The **full suite**: a fix must not break a test that passed before.

   If any check fails, all changes are discarded and the tests are reported as not healed, with the reason.
6. **Report** (`scripts/heal/build-report.mjs`) in the job summary, always.
7. **Publish.**
   - Verified fixes are committed by the GitHub App to `auto-heal/run-<run id>`, and a pull request to `main` is
     opened with the root cause and change for each test.
   - Each unhealed failure gets an issue labelled `auto-heal` with the classification (test defect, app defect,
     environment), root cause, evidence, expected vs actual, a suggested app fix, and the error. A test that keeps
     failing gets a comment on its open issue instead of a new one (`scripts/heal/publish-issues.mjs`).
   - A failure outside the tests gets one issue with the failed steps and the log tail.

The `auto-heal` artifact of each run holds everything: the failure lists, the healer's report and log, re-run
results, screenshots and page snapshots.

## Setup

### 1. Create a GitHub App

Pushing and opening the pull request with a GitHub App token (not `GITHUB_TOKEN`) is what makes the Playwright
workflow run on the auto-heal pull request.

1. **Settings → Developer settings → GitHub Apps → New GitHub App** (under your account or the organization).
   - Name: e.g. `playwright-auto-heal`. Homepage URL: the repository URL. Webhook: uncheck **Active**.
   - Repository permissions: **Contents** read and write, **Pull requests** read and write, **Issues** read and
     write (Metadata read-only is added automatically).
   - Where can it be installed: **Only on this account**.
2. Note the **App ID**, then **Generate a private key** (downloads a `.pem` file).
3. **Install App** → choose only this repository.

### 2. Add repository secrets

**Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Value |
| --- | --- |
| `CLAUDE_CODE_OAUTH_TOKEN` **or** `ANTHROPIC_API_KEY` | The Claude credential (see below), e.g. `dummy_api_key` until you add the real one |
| `HEAL_APP_ID` | The GitHub App's ID, e.g. `dummy_app_id` |
| `HEAL_APP_PRIVATE_KEY` | The whole contents of the `.pem` file, including the `BEGIN`/`END` lines |
| `TEST_LOGIN_USERNAME`, `TEST_LOGIN_PASSWORD` | Already used by the Playwright workflow |

**Claude credential: set one of the two.**

- `CLAUDE_CODE_OAUTH_TOKEN` runs Claude Code on your Claude subscription (Pro or Max) at no extra cost; heal runs
  count against your plan's usage limits, shared with your own Claude Code use. Create it on your machine with
  `claude setup-token`, sign in when the browser opens, and save the printed `sk-ant-oat…` token as the secret.
- `ANTHROPIC_API_KEY` is a pay-as-you-go key from the Claude Developer Platform (https://platform.claude.com,
  **Settings → API Keys**); the account needs credits. Set a spend limit under **Settings → Limits**.

If both are set, the subscription token is used and the API key is ignored.

The workflow stops at **Check required secrets** with the list of missing names if any is empty. With placeholder
values it gets further and fails at the step that uses them (Claude Code or the app token).

Optional repository **variable** `HEAL_CLAUDE_MODEL` selects the Claude model (empty: Claude Code's default).

### 3. Merge to `main`

GitHub only triggers `workflow_run` workflows, and lists manual ones, from the default branch.

## Trying it out

After merging, open **Actions → Auto-heal Playwright failures → Run workflow** and give the ID of a failed
Playwright run (the number in its URL). **Dry run** is on by default: the run heals and reports in the job summary
and the `auto-heal` artifact, but pushes nothing and opens no pull request or issue. A dry run may target a run on
any branch; a real run only a run on `main`.

To see a heal end to end, break a locator in a page object on a branch, let its Playwright run fail, and dry-run
auto-heal against that run.

## Limits and costs

- One auto-heal at a time (`concurrency`), and none while an `auto-heal` pull request is open.
- Each heal uses Claude usage (subscription limits or API credits); the healer step is capped at 45 minutes and 150 turns, the job at 90 minutes.
- The pull request is based on the failed commit; if `main` moved since, resolve conflicts as usual.
- Pull-request and fork runs never trigger auto-heal.
- Review every auto-heal pull request like any other change: the checks catch weakened tests, not a wrong reading
  of the requirement.
