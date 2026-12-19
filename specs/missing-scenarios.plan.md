# Missing scenarios: test plan

**Status:** draft from reading the code only. The planner ran without the `playwright-test` MCP browser tools, so it did not
explore the live app. Before generating tests, confirm toast texts, ARIA attributes, date-of-birth and bio limits, and
`x-delay` edge cases in a browser. Each scenario has a title, priority and tags; it still needs steps and expected results.

**Seed:** `tests/ui/seed.spec.ts` · **Conventions:** `docs/test-writing-standards.md` · Never use `PUT /users/reset-data`;
bulk-volume scenarios use `/api/test/seed` in an isolated `x-workspace`.

**New page objects needed:** register, forgot-password, reset-password, mail, user-detail, playground.
**New fixtures needed:** `viewerUser` (registered via the account API client), an inbox helper.

## A. Registration (`tests/ui/register.spec.ts`, @register): 13 scenarios
- P1 shows the registration form and a live password checklist (@smoke)
- P1 shows an error under every required field when submitted empty (@validation)
- P1 rejects each password that breaks a rule: 7 chars, 65 chars, no upper, no lower, no digit, no symbol, a space, contains the username case-insensitively (@validation)
- P1 flags a mismatched password confirmation (@validation)
- P1 shows the server banner and focuses the field when the username is taken (@validation)
- P1 creates a viewer account, redirects to login, and signs in with viewer access (@test-data @e2e)
- P2 rejects a malformed email (@validation)
- P2 accepts passwords of exactly 8 and 64 characters (@validation @test-data)
- P2 shows the server banner when the email is already registered (@validation)
- P2 requires a verification code at sign-in when two-step verification is chosen at registration, with the code read from /mail (@test-data @e2e)
- P3 disables submit while the request is in flight (@mocked)
- P3 shows a fallback banner on a server error (@mocked)
- P3 toggles password visibility and links back to sign in

## B. Forgot and reset password (`tests/ui/password-reset.spec.ts`, @password-reset): 13 scenarios
Use `apiTestUser` for accounts with an email.
- P1 rejects an empty or malformed email (@validation)
- P1 confirms the request and delivers a reset email for a known address (@test-data @e2e)
- P1 gives the same confirmation for an unknown address and sends no mail (@validation)
- P1 shows a needs-the-link message when the reset page has no token
- P1 shows the link-unusable state for an invalid token
- P1 greets a valid link with the username and the rules checklist (@test-data)
- P1 rejects weak, username-containing and mismatched new passwords (@validation)
- P1 changes the password so the new one signs in and the old one fails (@test-data @e2e)
- P1 rejects a reset link that was already used (@test-data)
- P2 shows the forgot form with a sign-in link
- P3 rejects a link whose account was deleted (@test-data)
- P3 shows a busy button and a banner on server failure (@mocked)
- P3 30-minute link expiry: documented gap, cannot be driven from the UI

## C. Mail inbox (`tests/ui/mail.spec.ts`, @mail): 12 scenarios
- P1 shows the empty state in a fresh workspace
- P1 lists a message after a password-reset request (@test-data)
- P1 opens a message showing subject, recipient, date and body, with ?open= in the URL and the read state set
- P1 follows the reset button in an email to the reset page (@e2e)
- P1 empties the inbox with one click and no confirmation (@test-data)
- P2 shows the verification code in a sign-in email
- P2 opens the message named in the ?open= parameter
- P2 picks up new mail on refresh and by the 5-second polling
- P2 keeps each workspace's inbox separate
- P3 shows "Message not found" for an unknown id
- P3 shows an inbox load error (@mocked)
- P3 navigates between inbox, users and playground

## D. User detail (`tests/ui/user-detail.spec.ts`, @user-detail): 12 scenarios
- P1 opens the detail page from a name link in the list
- P1 shows every profile field formatted: country name, "15 June 1994 (N years old)", skill chips (@test-data)
- P1 offers edit and delete to admins, and Edit opens the edit dialog (@test-data)
- P1 asks for confirmation before deleting and returns to the list on confirm (@test-data)
- P1 shows "User not found" for unknown, non-numeric or hidden ids (999999, abc, 0)
- P1 shows the protected badge and no actions for /users/3
- P2 shows dashes for empty optional fields (@test-data)
- P2 shows the uploaded avatar, or initials when there is none (@test-data)
- P2 returns to the list with search, filter and page preserved
- P3 shows a load error when the user request fails (@mocked)
- P3 keeps the user and shows an error toast when delete is refused (@mocked)
- P3 shows a loading state until a slow user response arrives (@mocked)

## E. Add/edit form depth (extend `tests/ui/users.spec.ts`): 11 scenarios
Basic add/edit/delete through the UI is already in `tests/ui/e2e/users-journey.spec.ts`.
- P1 saves every profile field and shows it on the detail page (@test-data)
- P1 rejects invalid field values with errors under the fields (@validation)
- P1 checks username availability and blocks Save until it finishes (@mocked @validation)
- P2 updates profile fields from the edit form (@test-data)
- P2 counts bio characters and enforces the limit (@validation)
- P2 filters the country combobox and picks with the keyboard
- P2 lists dropdown options matching /api/options and /api/countries
- P2 previews, removes and validates the avatar upload (@validation)
- P2 flags the server-named field on a {message, field} rejection (@mocked)
- P2 hides edit and delete on protected users
- P3 updates the slider, skill and status controls

## F. List controls, export, import, bulk delete (extend `users.spec.ts` and `tests/api/users.api.spec.ts`): 22 scenarios
- P1 sorts by a column ascending, descending and back, with sort= in the URL and aria-sort
- P1 filters by role
- P1 filters by status
- P1 pages with next/previous and page sizes 5, 10, 25 and 50
- P1 selects rows and shows the bulk bar with the count and select-all states
- P1 deletes the selected users after confirmation, covering cancel and confirm (@test-data)
- P1 exports all users to users.csv with the "Exported N users" toast
- P1 exports only the selected users
- P1 imports a valid CSV (@test-data)
- P1 shows row-level errors for an invalid CSV (@validation @test-data)
- P2 combines search with filters and clears them
- P2 restores view state from the URL
- P2 prunes hidden rows from the selection when a filter changes
- P2 leaves protected users out of the selection
- P2 requires a file and rejects a non-CSV import (@validation)
- P2 loads 10 more users per scroll in ?view=scroll until the end marker
- P2 API: GET /api/users/export returns CSV honouring filters and ids (@api)
- P2 API: POST /api/users/bulk-delete rejects bad input and spares protected users (@api @test-data)
- P3 keeps rows and shows an error when bulk delete fails (@mocked)
- P3 shows the sample-CSV link and cancels the import dialog without changes
- P3 shows a retry control when a scroll load fails (@mocked)
- P3 API: POST /api/users/import validates rows (@api @test-data)

## G. Role-based behaviour (`tests/ui/roles.spec.ts`, plus API): 7 scenarios
- P1 a viewer sees the notice and no add, import, reset, select, edit or delete controls
- P1 a viewer opening ?new=1 or ?edit=<id> gets the toast "Viewers can't add or edit users"
- P1 a viewer's detail page has no actions
- P1 API: a viewer key gets 403 on every write while GET works (@api); check for overlap with existing API specs
- P2 a viewer can search, sort, filter and export
- P2 the header shows the right access level for admin and viewer
- P3 GraphQL mutations are forbidden for a viewer (@graphql)

## H. Slow and flaky responses (`tests/ui/resilience.spec.ts`, @timing, plus API): 9 scenarios
- P1 saving a delay shows the network indicator and loading placeholders
- P1 Save stays disabled until a slow username check finishes
- P2 the network dialog validates and closes (@validation)
- P2 a chaos rate of 1 shows a load error state
- P2 Save is disabled and spinning during a slow save (@test-data)
- P2 toasts dismiss themselves after about 4 seconds, without fixed sleeps
- P2 API: x-delay and ?delay= report X-Delay-Applied, including ranges and the cap (@api)
- P2 API: PUT /api/test/timing applies to users calls but not to /api/me or /api/test/* (@api)
- P3 turning the delay off removes the indicator

## I. Playground (`tests/ui/playground.spec.ts`, @playground): 14 scenarios
- P2 alert, confirm, prompt and delayed alert dialogs
- P2 new-tab link
- P2 popup message to the opener
- P2 nested iframes
- P2 Shadow DOM
- P2 drag and drop
- P2 sortable list
- P2 hover, double-click and right-click
- P2 geolocation and notification permissions
- P2 Basic Auth with practice / letmein, and wrong credentials
- P2 redirect, moved, 500 and HTML 404 responses
- P2 broken links and images
- P3 clipboard (permission handling may be flaky)
- P3 table-of-contents anchors

## J. Accessibility (extend `tests/ui/accessibility.spec.ts`, @a11y): 5 scenarios, all P2
- register page, including an error state
- forgot and reset pages, including the invalid-link state
- inbox with a message open
- user detail page and the import dialog
- playground

## K. Shared chrome (extend `tests/ui/smoke.spec.ts`): 2 scenarios, P3
- the theme toggle persists after reload
- the signed-in user and logout work from the detail and inbox pages

**Totals:** A 13, B 13, C 12, D 12, E 11, F 22, G 7, H 9, I 14, J 5, K 2, for 120 scenarios.
