# Playwright Test Framework

TypeScript end-to-end testing with Playwright Test, plus workspace Playwright MCP servers for VS Code and Claude Code.

See the [framework developer guide](./docs/index.html) for the architecture, fixtures, API validation, environment safety rules, the requirement-to-test orchestrator, and file-by-file reference. Test conventions are in [`docs/test-writing-standards.md`](./docs/test-writing-standards.md).

## What it covers

- **UI**: login (including two-step verification), self-registration, forgot and reset password, the test mail
  inbox, the users screen (list controls, CSV export and import, bulk delete, the user form), the user detail page,
  admin and viewer roles, slow and flaky responses, the browser-feature playground, home-page smoke checks,
  end-to-end journeys, axe-core accessibility scans, and network-mocked failure states. UI tests run in Chromium
  (Firefox, WebKit and a Pixel 7 mobile viewport are configured but disabled).
- **API**: REST CRUD, bulk, export, import and bulk-delete endpoints, viewer permissions, the timing (response
  delay) API, the GraphQL API, and the published OpenAPI contract, with Zod validation of every response.
- **Tooling**: per-environment config, per-test app workspaces and safe disposable test data, a cumulative pass-rate
  history report, GitHub Actions CI, a Claude Code orchestrator that writes tests from requirements, and Playwright's
  planner and generator agents for test plans.

`specs/existing-scenarios.md` lists every automated scenario (255 in 19 files, generated from
`npx playwright test --list`); regenerate it after adding or renaming tests.

### UI suites

| Spec                                 | Tag               | Covers                                                                                        |
| ------------------------------------ | ----------------- | --------------------------------------------------------------------------------------------- |
| `tests/ui/login.spec.ts`             | `@login`          | Form, validation, failed sign-in, two-step verification codes, notices, form controls         |
| `tests/ui/register.spec.ts`          | `@register`       | Registration form, live password rules, validation, creating a viewer account                 |
| `tests/ui/password-reset.spec.ts`    | `@password-reset` | Forgot-password requests, the reset email, choosing a new password from its link              |
| `tests/ui/mail.spec.ts`              | `@mail`           | The test inbox, whose emails are kept per workspace                                           |
| `tests/ui/users.spec.ts`             | `@users`          | Table, search, filters, sort, paging, export, import, bulk delete, user form, mocked failures |
| `tests/ui/user-detail.spec.ts`       | `@user-detail`    | One user's profile page and the admin actions on it                                           |
| `tests/ui/roles.spec.ts`             | `@roles`          | What admins and self-registered viewers can see and do                                        |
| `tests/ui/resilience.spec.ts`        | `@timing`         | Slow and failing responses and the network settings dialog (delay and chaos mode)             |
| `tests/ui/playground.spec.ts`        | `@playground`     | Dialogs, permissions, Basic Auth, redirects, status codes and other browser features          |
| `tests/ui/smoke.spec.ts`             | `@smoke`          | Home page with no console or network errors, theme persistence, the shared header             |
| `tests/ui/accessibility.spec.ts`     | `@a11y`           | axe-core WCAG 2.1 A/AA scans of every screen and dialog                                       |
| `tests/ui/e2e/users-journey.spec.ts` | `@e2e`            | Login, search and logout; add, update and delete                                              |
| `tests/ui/seed.spec.ts`              | none              | Starting page for the Playwright planner and generator agents                                 |

The accessibility scans use [axe-core](https://github.com/dequelabs/axe-core). Known colour-contrast defects are
excluded from the main scans and tracked by their own `test.fail` tests, so any other violation still fails.

The `@mocked` tests use the `usersApiMock`, `accountApiMock` and `timingApiMock` fixtures (`tests/ui/mocks/`), which
share the `ApiMock` base in `api-mock.ts` and wrap `page.route()`. They simulate network failures, server errors,
rejected sessions, empty results, slow responses, and failed saves, edits, deletes and data resets, then check what
the page shows. Mocked rows use IDs no real user has, so a request that escapes its mock cannot change real data.

The playground's notification test is `test.fixme`: headless Chromium reports the permission as granted but keeps
`Notification.permission` at `denied`.

### API suites

- `tests/api/users.api.spec.ts` (`@api`) covers REST CRUD, `POST /users/bulk`, export, import and bulk delete, and
  the 403 a viewer gets for every write.
- `tests/api/users.graphql.spec.ts` (`@graphql`) covers the `/graphql` queries and mutations through the
  `graphqlApi` fixture, including viewer permissions.
- `tests/api/timing.api.spec.ts` (`@timing`) covers response delays requested with the `x-delay` header, the
  `?delay=` parameter and saved workspace timing settings.
- `tests/api/openapi.contract.spec.ts` (`@contract`) reads the OpenAPI document Swagger UI serves at `/api-docs` and
  checks it against the REST client's operation list and the suite's Zod schemas.

### Workspaces

The app keeps users in memory in **workspaces**: private copies of the sample users. Each login gets its own
workspace, chosen with the `x-workspace` header, and each browser stores its workspace name in local storage
(`users-app-workspace`). The fixtures use this to keep tests apart:

- API fixtures sign in to a new workspace for each test unless `apiWorkspace` names one.
- UI fixtures set `apiWorkspace` to the browser's workspace, so a test's API setup and clean-up reach the data its
  page shows.
- `signedOutState(baseURL)` and `signedInOwnWorkspaceState(playwright, baseURL)` in `tests/ui/fixtures.ts` build a
  browser state with a workspace of its own. Use them with `test.use({ storageState: ... })` when a test changes
  workspace-wide data or settings, such as response delays or chaos mode.

## Stack

| Concern            | Tool                                                     |
| ------------------ | -------------------------------------------------------- |
| Browser automation | Playwright Test                                          |
| Language           | TypeScript                                               |
| API testing        | Playwright `APIRequestContext`, with Zod validation      |
| Accessibility      | axe-core (`@axe-core/playwright`)                        |
| Reporting          | Playwright HTML report, plus a cumulative history report |
| Config             | `.env` files read with dotenv                            |

## Prerequisites

- Node.js 20.19+, 22.13+, or 24+
- npm
- Git (the app is a submodule)

## Setup

```bash
git submodule update --init --recursive
npm ci
npm ci --prefix app
npx playwright install chromium
```

Install `firefox` and `webkit` too only if you enable those projects (see [Browser support](#browser-support)).

The Users App source is in [`app/`](./app/) as a Git submodule, cloned from
[users-app-demo](https://github.com/srinivasaimandi/users-app-demo). Playwright starts it automatically for local
and loopback test runs with `npm --prefix app start` (port 9899). If that URL is already serving the app, local runs
reuse it; CI starts a fresh server. Remote development and staging targets are not started by Playwright.

Before each local `npm test*` run, `scripts/update-app.mjs` force-updates `app/` to the latest commit of its tracked
branch. Any local edits in `app/` are discarded, so fix app defects upstream in users-app-demo, not here. Set
`SKIP_APP_UPDATE=1` to run against the current checkout unchanged. App dependencies are reinstalled only when they
changed. If the fetch fails or takes longer than `APP_UPDATE_TIMEOUT_MS` (default 15000), the run continues on the
current checkout. Run `npm run app:update` to update the app without running tests. The update is skipped in CI (the
workflow updates the submodule itself) and by `test:dev` and `test:staging`, which target remote apps.

## Running tests

```bash
npm test
npm run test:local
npm run test:test
npm run test:api
npm run test:dev
npm run test:staging
npm run test:headed
npm run test:ui
npm run test:debug
npm run test:report
npm run test:history:report
npm run test:history:unit
npm run typecheck
npm run lint
npm run format:check
npm run app:update
```

`npm run test:local` runs the full suite; run API tests alone with `npm run test:api`. Filter by tag with
`--grep @tag` or exclude with `--grep-invert @tag` (see [Tags](#tags)).

Set `LOGIN_USERNAME` and `LOGIN_PASSWORD` in the selected environment file or CI secrets to run authenticated tests; they are skipped if either value is missing. Run one suite by its tag, for example the login tests:

```bash
npm run test:local -- --grep @login
```

## Environments

Select an environment with `npm run test:local`, `npm run test:test`, `npm run test:dev`, or `npm run test:staging`. Each run uses its matching `env/.env.<environment>` file, if present; `BASE_URL` must be set for non-local environments. Process environment variables take precedence over values in the file.

Copy the example files and set each environment's URL:

```bash
cp env/.env.example env/.env.local
cp env/.env.test.example env/.env.test
cp env/.env.dev.example env/.env.dev
cp env/.env.staging.example env/.env.staging
```

Set `AUTH_STATE_PATH` to save and load the signed-in browser state somewhere other than `.auth/user.json`, so
parallel runs against different servers keep separate sessions.

`env/.env` is also supported as a fallback for local runs. Environment files are ignored by Git; keep credentials there for local work and use your CI secret store in CI. For application tests, navigate with `page.goto('/')` so Playwright uses the selected environment's `BASE_URL`.

**Test data safety.** The `test` environment is intended for a disposable test instance. Set `BASE_URL`, `LOGIN_USERNAME`, `LOGIN_PASSWORD`, and `TEST_DATA_ALLOWED_HOSTS` in `env/.env.test` or CI. A loopback URL starts the bundled app; remote test URLs must already be reachable. The API test-data fixture creates a unique user for its test and deletes it afterward; it only permits loopback hosts under `TEST_ENV=local`, or explicitly allowlisted hosts under `TEST_ENV=test`. Do not point it at development, staging, or production data. Development and staging scripts exclude tests tagged `@test-data`, which create or delete users.

## How the suite runs

UI specs live under `tests/ui/` and run in the `chromium` project; full user journeys live under `tests/ui/e2e/`. API
specs live under `tests/api/` and run once in the `api` project.

| Project           | Runs                                          | Notes                                                        |
| ----------------- | --------------------------------------------- | ------------------------------------------------------------ |
| `setup`           | `tests/ui/auth.setup.ts`                      | Only when login credentials are set; saves `.auth/user.json` |
| `chromium`        | `tests/ui/**/*.spec.ts`                       | Depends on `setup` when credentials are set                  |
| `api`             | `tests/api/**/*.spec.ts` (not `destructive/`) | REST, GraphQL and OpenAPI specs, run once                    |
| `api-destructive` | `tests/api/destructive/**/*.spec.ts`          | Runs after all other projects; skipped if any of them fails  |

`PUT /users/reset-data` restores the sample users. The app now limits the reset to the caller's workspace, but as a
precaution its spec still lives in `tests/api/destructive/` and runs in the `api-destructive` project. That project
starts after all other projects finish and is skipped if any of them has a failing test.

`tests/ui/seed.spec.ts` runs in the `chromium` project with the other UI specs.

Note: `slowMo` is commented out in `playwright.config.ts`, so UI runs at full speed. Uncomment it (500 ms) under
`launchOptions` to slow actions down for watching. Traces are recorded on the first retry (CI only, where retries are 2); screenshots and video are kept for
failures.

## Tags

| Tag                             | Meaning                                                                 |
| ------------------------------- | ----------------------------------------------------------------------- |
| `@smoke`                        | Fast critical-path checks                                               |
| `@login`, `@users`              | Login form and users screen suites                                      |
| `@register`, `@password-reset`  | Self-registration and forgot/reset password suites                      |
| `@mail`, `@user-detail`         | Test inbox and user detail page suites                                  |
| `@roles`                        | Admin and viewer permissions                                            |
| `@playground`                   | Browser-feature playground                                              |
| `@timing`                       | Slow and flaky responses (UI) and the timing API                        |
| `@validation`, `@auth`          | Input validation; tests that need credentials                           |
| `@e2e`                          | Multi-screen journeys                                                   |
| `@a11y`                         | axe-core WCAG 2.1 A/AA scans                                            |
| `@mocked`                       | UI tests that mock app API endpoints                                    |
| `@api`, `@graphql`, `@contract` | REST, GraphQL and OpenAPI contract suites                               |
| `@test-data`                    | Creates, edits or deletes data; excluded from `test:dev`/`test:staging` |

Filter with `--grep @tag` or exclude with `--grep-invert @tag`.

## Browser support

UI tests run in Chromium by default. `firefox`, `webkit` and `mobile-chrome` (Pixel 7) are defined in
`browserProjects` in `playwright.config.ts` but commented out. Uncomment one to add it as a UI project (install its
browser with `npx playwright install`), then select it with `--project`, for example
`npm run test:local -- --project=firefox`. `api-destructive` waits for any enabled UI project automatically.

## Reports

Every Playwright run writes its raw JSON results to `test-results/results.json`, updates the ignored local store at
`.playwright-history/history.json`, and generates `reports/test-history-report.html` plus its companion pages. The report shows all-time per-test pass
rates and recent trends; skipped tests are excluded from pass-rate denominators, and flaky passes are counted
separately. The landing page shows statistics, with separate Per-test history and Recent runs pages available from
the header navigation. Per-test totals are all-time, the latest 100 run summaries are kept, and each test retains its
latest 30 outcomes. Metrics include latest and all-time pass rates, known tests, flaky outcomes, a pass-rate trend for
up to 12 runs, and the latest run's outcome breakdown. Filter per-test history by UI/API/E2E category, latest status,
or tag, or search scenario titles, paths, projects, and tags. Use `npm run test:history:report` to regenerate all
report pages from the saved history, and `npm run test:report` to open Playwright's HTML report.

## Project structure

```text
.
├── app/                      # Users App under test (Git submodule, auto-updated before local runs)
├── docs/                     # Developer guide (index.html) and test-writing standards
├── env/                      # .env.<environment>.example templates
├── requirement/              # Requirements read by the requirement-to-test orchestrator
├── scripts/                  # App updater, cumulative history reporter and report renderer
├── specs/                    # Test plans: existing scenarios and the missing-scenarios plan
├── tests/
│   ├── api/                  # REST, GraphQL, timing and OpenAPI specs, fixtures, clients and Zod schemas
│   │   └── destructive/      # Data-reset specs, run last
│   ├── data/                 # Reference data and unique-data factories
│   ├── ui/                   # UI specs, fixtures, auth setup, planner seed
│   │   ├── e2e/              # Multi-screen journeys
│   │   ├── mocks/            # page.route() network mocks (users, account, timing)
│   │   └── pages/            # Page objects
│   └── utils/                # Credentials, data-safety guards, CSV, download and regexp helpers
├── .claude/                  # Orchestrator skill; writer, healer, planner and generator agents
├── .github/                  # CI workflow and Dependabot config
├── .mcp.json                 # playwright and playwright-test MCP servers
└── playwright.config.ts      # Environments, projects, reporters, web server
```

## Writing tests

### Playwright fixtures

API fixtures (`tests/api/fixtures.ts`):

| Fixture                              | Provides                                                                                          |
| ------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `apiWorkspace`                       | The workspace the API clients sign in to; unset gives each test a new one                         |
| `apiKey`                             | One login per test, shared by the REST and GraphQL clients                                        |
| `usersApi`                           | Authenticated, schema-validating REST client                                                      |
| `graphqlApi`                         | Authenticated GraphQL client                                                                      |
| `apiTestUser`                        | A unique user created for the test and deleted afterwards                                         |
| `accountApi`                         | Registration, password reset, two-step sign-in and the test inbox                                 |
| `twoFactorUser`                      | A unique self-registered user with two-step verification on                                       |
| `viewerUser`, `viewerApiKey`         | A self-registered viewer and a login key for them                                                 |
| `viewerUsersApi`, `viewerGraphqlApi` | REST and GraphQL clients signed in as `viewerUser`                                                |
| `timingApi`                          | Saved delay and chaos settings for the workspace, turned off after the test                       |
| `seedWorkspace`                      | `seedWorkspace(n)` adds `n` made-up users via `POST /api/test/seed`; the workspace is reset after |
| `testData`                           | Read-only reference data from `tests/data/users.ts`                                               |

UI fixtures (`tests/ui/fixtures.ts`, which extends the API fixtures):

| Fixture                                               | Provides                                                                      |
| ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| `loginPage`, `usersPage`, `registerPage`              | Page objects for the current page                                             |
| `forgotPasswordPage`, `resetPasswordPage`, `mailPage` | Page objects for password reset and the test inbox                            |
| `userDetailPage`, `playgroundPage`                    | Page objects for the user detail page and the playground                      |
| `appHeader`, `networkSettings`                        | The shared header (theme, signed-in user) and its network settings dialog     |
| `authenticatedUsersPage`                              | Users screen opened with saved login state                                    |
| `isolatedUsersPage`                                   | Users screen signed in to the browser's own workspace with the `apiKey` login |
| `viewerUsersPage`                                     | Users screen after `viewerUser` has signed in through the login page          |
| `makeAxeBuilder`                                      | Factory for an axe-core builder preset to WCAG 2.1 A/AA                       |
| `usersApiMock`, `accountApiMock`, `timingApiMock`     | `fulfill`, `abort` and `hold` mocks (plus `respondWithUsers` for users)       |

When login credentials are configured, the `setup` project logs in once and saves the browser state (the HttpOnly `session` cookie and the workspace name in local storage) to `.auth/user.json`, or to `AUTH_STATE_PATH` if set; each browser project loads that state for each isolated test context. UI fixtures set `apiWorkspace` from that state, so API setup reaches the same workspace (see [Workspaces](#workspaces)). The `.auth/` directory is ignored by Git because the state contains an authentication token. Login-flow tests still exercise the login form directly. Authenticated tests are skipped when `LOGIN_USERNAME` or `LOGIN_PASSWORD` is missing. `tests/api/fixtures.ts` provides the API key and `apiTestUser` fixtures, while `testData` supplies typed shared values from `tests/data/`. The `testData` fixture itself is read-only; `apiTestUser` is the separate fixture for creating and cleaning up an application record.

Import the extended `test` in specs that use these fixtures:

```ts
import { expect, test } from './fixtures.ts';

test('filters users', async ({ authenticatedUsersPage, testData }) => {
  await authenticatedUsersPage.searchFor(testData.existingUsers.jane.name);
});
```

Fixtures are scoped to each test by default, so each authenticated test gets its own page and login session.

The API-backed `apiTestUser` fixture can seed a unique user for a test and clean it up automatically:

```ts
test('shows a created user', async ({ authenticatedUsersPage, apiTestUser }) => {
  await authenticatedUsersPage.refreshUsersButton.click();
  await authenticatedUsersPage.searchFor(apiTestUser.email);
});
```

### Shared test utilities and API schemas

- `tests/api/utils/users-api-client.ts` centralizes authenticated user API operations and lists them in
  `usersApiOperations` for the contract test.
- `tests/api/utils/graphql-client.ts` holds the GraphQL documents and an authenticated client.
- `tests/api/utils/account-api-client.ts` registers users, requests password resets, starts two-step sign-in and
  reads the test inbox (`GET /api/mail`) for a workspace.
- `tests/api/utils/timing-api-client.ts` reads and saves workspace delay and chaos settings
  (`/api/test/timing`) and sends requests with a per-request delay.
- `tests/api/utils/openapi.ts` fetches the published OpenAPI document and compares response schemas with Zod schemas.
- `tests/api/utils/schemas.ts` defines Zod schemas for login, users and full user records, counts, messages and
  errors, registration, mail, timing settings, and import and bulk-delete results. The API client validates each successful JSON response and reports status, JSON, or schema errors with the endpoint path. Unknown response fields are stripped from parsed user objects.
- `tests/data/factories.ts` creates unique user data for tests.
- `tests/utils/environment.ts` provides shared credential lookup and guards API data changes to loopback or allowlisted test hosts.
- `tests/utils/csv.ts` parses the app's CSV export; `tests/utils/download.ts` clicks a control and returns the
  download with its text; `tests/utils/regexp.ts` escapes text for use in a regular expression.

### Known app defects

Tests for app defects that are not fixed yet use `test.fail()` with an `app-defect` annotation. They pass while the
defect exists and fail once it is fixed, so they can be turned into ordinary tests. Current defects: the OpenAPI
document does not list the 403 a viewer gets for every write, and several screens and dialogs fail axe's
colour-contrast rule.

## Formatting and linting

```bash
npm run format         # format
npm run format:check   # verify
npm run lint
npm run typecheck
```

ESLint checks JavaScript configuration and utility files; TypeScript is type-checked and formatted with Prettier.

## Continuous integration

The GitHub Actions workflow (`.github/workflows/playwright.yml`, Node.js 22) runs on pushes, pull requests and manual
dispatch. It updates the `app` submodule to the latest `main`, installs the bundled app, runs lint, formatting, type
checks and the history unit tests, then runs `npm run test:local`, which starts the app through Playwright. It runs on `ubuntu-24.04`, installs only
Chromium (`playwright install --with-deps chromium`), caches browsers between runs, and sets short apt timeouts so a
slow mirror fails fast instead of stalling the job. Configure the `TEST_LOGIN_USERNAME` and `TEST_LOGIN_PASSWORD` secrets for the seeded test account. CI restores and updates `history.json` on the dedicated `test-history` branch and uploads the cumulative HTML report as a run artifact. The first non-PR run creates the branch. Ensure repository Actions settings allow the workflow's `contents: write` permission; pull-request runs report history but do not write to the branch. Dependabot (`.github/dependabot.yml`) proposes
weekly npm and GitHub Actions updates.

## Playwright MCP in VS Code

The root `.mcp.json` configures two MCP servers:

- `playwright`: the official `@playwright/mcp` browser server, for Copilot in VS Code. The orchestrator's writer and
  healer agents use it to explore the running app.
- `playwright-test`: Playwright's test server (`npx playwright run-test-mcp-server`). The planner and generator
  agents use its browser, planner and generator tools; it starts from `tests/ui/seed.spec.ts`.

Claude Code reads the same file. Open this folder in VS Code, trust the workspace/server when prompted, then start or enable the `playwright` MCP server from the MCP servers UI. If VS Code does not load workspace-root MCP configuration, enable the `chat.mcp.workspaceRootConfig.enabled` setting or add the same server through **Chat: Open Customizations → MCP Servers**.

The MCP server is an agent-facing browser tool; automated test runs use Playwright Test directly. Playwright MCP may launch browser sessions independently of the test runner.

## Requirement-to-test orchestrator (Claude Code)

`/requirement-to-test <requirement-id-or-path>` turns a requirement from the [`requirement/`](requirement/) folder
into Playwright tests. Nothing is committed or pushed until you approve. The
[developer guide](./docs/index.html#orchestrator) covers the flow in detail.

```bash
/requirement-to-test REQ-001
```

### Prerequisites

- Claude Code opened at the repository root, with the `playwright` MCP server from `.mcp.json` enabled.
- Dependencies installed as in [Setup](#setup).
- `LOGIN_USERNAME` and `LOGIN_PASSWORD` in `env/.env.local`. Without them, authenticated tests skip and the
  orchestrator reports them as not verified.

### Writing a requirement

Copy `requirement/_template.md` to `requirement/REQ-<nnn>-<slug>.md`, describe the feature, list numbered
acceptance criteria (`AC1`, `AC2`, …) as observable outcomes, and set `status: ready`. Each criterion becomes at
least one test. See [`requirement/README.md`](requirement/README.md) for the format and
[`REQ-001-user-search.md`](requirement/REQ-001-user-search.md) for an example. Generated tests carry the annotation
`{ type: 'requirement', description: 'REQ-001' }`, so you can find a requirement's tests by its ID.

### What a run does

1. **Preconditions**: finds the requirement file, warns about uncommitted test changes, and creates the branch
   `tests/<id>` (for example `tests/req-001`).
2. **Read**: extracts acceptance criteria, out-of-scope notes and test-data hints. A `draft` requirement or unclear
   criteria make it stop and ask.
3. **Plan**: maps each criterion to a test, file and tags, skipping criteria that existing tests already cover.
4. **Write**: the `playwright-test-writer` agent checks locators in the live app through Playwright MCP, then adds
   specs, page objects and test data.
5. **Verify**: runs Prettier, `npm run typecheck`, `npm run lint` and the changed specs.
6. **Heal**: on failure, the `playwright-test-healer` agent works out whether the test, the app or the environment
   is at fault, and fixes only test defects. At most three attempts; it stops early on an app or environment
   problem.
7. **Stability**: reruns passing specs with `--repeat-each=3` to catch flaky tests.
8. **Approve**: shows coverage per criterion, the diff, run results and suspected app defects, then asks you to
   **approve and commit** (no push), **request changes** (back to step 4 with your notes), or **reject and
   discard** (removes the run's changes and branch).

The healer never makes a test pass by loosening or deleting an assertion tied to a criterion, skipping the test,
adding fixed waits or `force: true`, raising timeouts, or editing `app/` or `playwright.config.ts`. The orchestrator
checks the diff after each heal and reverts any weakened assertion. Verification runs use the `list` reporter, so they
don't add entries to the cumulative test history.

| File                                          | Role                                                                      |
| --------------------------------------------- | ------------------------------------------------------------------------- |
| `requirement/*.md`                            | Requirements with numbered acceptance criteria (the orchestrator's input) |
| `.claude/skills/requirement-to-test/SKILL.md` | Orchestrator: phases, heal limit, approval step                           |
| `.claude/agents/playwright-test-writer.md`    | Explores the app with Playwright MCP and writes the tests                 |
| `.claude/agents/playwright-test-healer.md`    | Diagnoses failures and fixes test defects only (never weakens assertions) |
| `docs/test-writing-standards.md`              | The writing standard both agents follow                                   |

## Test plans (planner and generator agents)

Separately from the orchestrator, `.claude/agents/` includes Playwright's own planner and generator agents, which use
the `playwright-test` MCP server:

- `playwright-test-planner` explores the app from `tests/ui/seed.spec.ts` and saves a test plan under `specs/`.
- `playwright-test-generator` turns one scenario from a plan into a test by driving the browser and recording the
  steps.

`specs/` holds the plans: `existing-scenarios.md` lists every automated scenario, and `missing-scenarios.plan.md` is
the plan the current registration, password-reset, mail, playground, roles, resilience and user-detail suites were
written from. Tests written this way still follow `docs/test-writing-standards.md`.
