# Existing test scenarios

Every scenario that is already automated under `tests/`, grouped by spec file and `describe` block. Generated from `npx playwright test --list` on 2026-12-19; regenerate it after adding or renaming tests.

**Total:** 255 scenarios in 19 files.

**Notes:** _skipped_ means the test is declared with `test.skip`, and _fixme_ with `test.fixme` (the scenario cannot be driven yet); _expected to fail_ means it is marked `test.fail` for a known app defect. Many authenticated UI tests also skip at run time when `LOGIN_USERNAME` and `LOGIN_PASSWORD` are not set.

## Summary

| File | Project | Scenarios |
| --- | --- | ---: |
| [`tests/api/destructive/reset-data.api.spec.ts`](#testsapidestructivereset-dataapispects) | api-destructive | 1 |
| [`tests/api/openapi.contract.spec.ts`](#testsapiopenapicontractspects) | api | 7 |
| [`tests/api/timing.api.spec.ts`](#testsapitimingapispects) | api | 2 |
| [`tests/api/users.api.spec.ts`](#testsapiusersapispects) | api | 25 |
| [`tests/api/users.graphql.spec.ts`](#testsapiusersgraphqlspects) | api | 17 |
| [`tests/ui/accessibility.spec.ts`](#testsuiaccessibilityspects) | chromium | 16 |
| [`tests/ui/auth.setup.ts`](#testsuiauthsetupts) | setup | 1 |
| [`tests/ui/e2e/users-journey.spec.ts`](#testsuie2eusers-journeyspects) | chromium | 2 |
| [`tests/ui/login.spec.ts`](#testsuiloginspects) | chromium | 30 |
| [`tests/ui/mail.spec.ts`](#testsuimailspects) | chromium | 12 |
| [`tests/ui/password-reset.spec.ts`](#testsuipassword-resetspects) | chromium | 13 |
| [`tests/ui/playground.spec.ts`](#testsuiplaygroundspects) | chromium | 24 |
| [`tests/ui/register.spec.ts`](#testsuiregisterspects) | chromium | 13 |
| [`tests/ui/resilience.spec.ts`](#testsuiresiliencespects) | chromium | 7 |
| [`tests/ui/roles.spec.ts`](#testsuirolesspects) | chromium | 5 |
| [`tests/ui/seed.spec.ts`](#testsuiseedspects) | chromium | 1 |
| [`tests/ui/smoke.spec.ts`](#testsuismokespects) | chromium | 5 |
| [`tests/ui/user-detail.spec.ts`](#testsuiuser-detailspects) | chromium | 12 |
| [`tests/ui/users.spec.ts`](#testsuiusersspects) | chromium | 62 |
| **Total** | | **255** |

## API tests

### tests/api/destructive/reset-data.api.spec.ts

Project: `api-destructive`

**PUT /users/reset-data**

- restores the seeded users and removes added ones `@api` `@test-data`

### tests/api/openapi.contract.spec.ts

Project: `api`

**Users API OpenAPI contract**

- documents every operation the API client calls `@api` `@contract`
- documents POST /login as not needing an API key `@api` `@contract`
- documents the x-api-key header the clients authenticate with `@api` `@contract`
- gives every documented JSON response of the client operations a test schema `@api` `@contract`
- describes each documented response with the same fields as the test schema `@api` `@contract`
- documents every status the API returns `@api` `@contract`

**Users API OpenAPI contract › known app defects**

- documents the 403 a viewer gets for every write `@api` `@contract` — _expected to fail: known app defect_

### tests/api/timing.api.spec.ts

Project: `api`

**Timing API**

- x-delay and ?delay= report X-Delay-Applied, including ranges and the cap `@api` `@timing`
- PUT /api/test/timing applies to users calls but not to /api/me or /api/test/* `@api` `@timing`

### tests/api/users.api.spec.ts

Project: `api`

**Users API**

- GET /users rejects requests without an API key `@api`
- GET /users returns the seeded users `@api`
- GET /users/search filters by email `@api`
- GET /users/count returns a positive count `@api`
- POST /users rejects incomplete payloads with a schema-valid error `@api`
- GET, PUT, and DELETE /users/{id} return schema-valid errors for missing users `@api`
- GET /users/{id} returns a created user `@api` `@test-data`
- PUT /users/{id} updates only the supplied fields of a created user `@api` `@test-data`
- DELETE /users/{id} removes a created user `@api` `@test-data`
- POST /login rejects invalid credentials `@api`
- GET /users rejects an unknown API key `@api`
- POST /logout revokes the API key it is sent with `@api`
- GET /users/search returns 204 No Content when nothing matches `@api`
- POST /users rejects a duplicate email `@api` `@test-data`
- POST /users rejects a duplicate username `@api` `@test-data`
- DELETE /users/{id} refuses to delete the protected seeded user `@api` `@test-data`

**Users API › POST /users/bulk**

- creates every user in the batch `@api` `@test-data`
- rejects the batch and saves no one when a user is missing a field `@api` `@test-data`
- rejects the batch when a user duplicates an existing email `@api` `@test-data`
- rejects a batch that repeats the same username `@api` `@test-data`

**Users API › export, import and bulk delete**

- GET /api/users/export returns CSV honouring filters and ids `@api`
- POST /api/users/bulk-delete rejects bad input and spares protected users `@api` `@test-data`
- POST /api/users/import validates rows `@api` `@test-data`

**Users API › as a viewer**

- a viewer key reads users through every GET endpoint `@api` `@test-data`
- a viewer key gets 403 on every write and changes nothing `@api` `@test-data`

### tests/api/users.graphql.spec.ts

Project: `api`

**Users GraphQL API**

- users returns the seeded users `@api` `@graphql`
- user returns the user with the requested id `@api` `@graphql`
- user returns null for an id that does not exist `@api` `@graphql`
- searchUsers filters by email without case sensitivity `@api` `@graphql`
- searchUsers returns an empty list when nothing matches `@api` `@graphql`
- userCount matches the number of users returned `@api` `@graphql`
- rejects a query for a field the schema does not define `@api` `@graphql`
- deleteUser returns false for an id that does not exist `@api` `@graphql`
- createUser adds a user that the REST API can read `@api` `@graphql` `@test-data`
- createUser rejects an email that already exists `@api` `@graphql` `@test-data`
- deleteUser removes a user and reports success `@api` `@graphql` `@test-data`
- deleteUser refuses to delete the protected seeded user `@api` `@graphql` `@test-data`
- updateUser returns null for an id that does not exist `@api` `@graphql`
- updateUser changes only the supplied fields `@api` `@graphql` `@test-data`
- bulkAddUsers creates every user in the batch `@api` `@graphql` `@test-data`
- rejects requests without an API key `@api` `@graphql`

**Users GraphQL API › as a viewer**

- graphql mutations are forbidden for a viewer while queries work `@api` `@graphql` `@test-data`

## UI tests

### tests/ui/accessibility.spec.ts

Project: `chromium`

**Accessibility**

- users page has no detectable WCAG violations apart from known defects `@a11y`
- add-user dialog has no detectable WCAG violations apart from known defects `@a11y`
- user detail page and the import dialog have no detectable WCAG violations apart from known defects `@a11y`

**Accessibility › when signed out**

- login page has no detectable WCAG violations `@a11y`
- register page and its error state have no detectable WCAG violations apart from known defects `@a11y`
- forgot and reset password pages, including the invalid-link state, have no detectable WCAG violations apart from known defects `@a11y` `@test-data`
- inbox with a message open has no detectable WCAG violations apart from known defects `@a11y` `@test-data`
- playground has no detectable WCAG violations apart from known defects `@a11y`

**Accessibility › known app defects**

- users page text has enough colour contrast `@a11y` — _expected to fail: known app defect_
- add-user dialog text has enough colour contrast `@a11y` — _expected to fail: known app defect_
- import dialog text has enough colour contrast `@a11y` — _expected to fail: known app defect_
- user detail page text has enough colour contrast `@a11y` — _expected to fail: known app defect_

**Accessibility › known app defects › when signed out**

- register page text has enough colour contrast `@a11y` — _expected to fail: known app defect_
- forgot password error text has enough colour contrast `@a11y` — _expected to fail: known app defect_
- inbox text has enough colour contrast `@a11y` `@test-data` — _expected to fail: known app defect_
- playground text has enough colour contrast `@a11y` — _expected to fail: known app defect_

### tests/ui/auth.setup.ts

Project: `setup`

- authenticate and save browser storage state

### tests/ui/e2e/users-journey.spec.ts

Project: `chromium`

**Users end-to-end journey**

- logs in, searches for a user, and logs out `@e2e`
- logs in, adds a user, updates it, and deletes it `@e2e` `@test-data`

### tests/ui/login.spec.ts

Project: `chromium`

**Login flow**

- shows the login form with accessible fields and an enabled submit button `@login` `@smoke`
- requires username and password before submitting `@login` `@validation`
- logs in with valid credentials and opens the users list `@login` `@auth`

**Login flow › failed sign-in**

- rejects an unknown username and selects the password to retype `@login` `@validation`
- rejects a wrong password for an existing user `@login` `@validation` `@auth`
- marks only the missing password as invalid `@login` `@validation`
- marks only the missing username as invalid `@login` `@validation`
- treats a username of only spaces as missing `@login` `@validation`
- clears the invalid markers when the form is submitted again `@login` `@validation`
- ignores spaces around the username `@login` `@auth`

**Login flow › two-step verification**

- asks for the emailed code after the password `@login` `@auth` `@test-data`
- signs in with the code from the email `@login` `@auth` `@test-data`
- rejects a wrong code and lets the user try again `@login` `@validation` `@test-data`
- cancels the sign-in after five wrong codes `@login` `@validation` `@test-data`
- accepts only digits in the code, up to six `@login` `@validation` `@test-data`
- requires all six digits before verifying `@login` `@validation` `@test-data`
- waits 30 seconds before a new code can be sent `@login` `@auth` `@test-data`
- sends a new code that replaces the earlier one `@login` `@auth` `@test-data`
- goes back to the password step to use a different account `@login` `@auth` `@test-data`

**Login flow › notices**

- explains a "expired" redirect `@login`
- explains a "signed-out" redirect `@login`
- shows no notice for an unknown reason `@login`
- fills in the username of a newly registered account `@login`
- fills in the username after a password reset `@login`
- hides the notice once the form is submitted `@login`

**Login flow › form controls**

- shows and hides the password `@login`
- fills in the demo account shown on the page `@login`
- submits the form when Enter is pressed in the password field `@login` `@validation`
- keeps the session for 30 days with remember me `@login` `@auth`
- ends the session with the browser without remember me `@login` `@auth`

### tests/ui/mail.spec.ts

Project: `chromium`

**Mail inbox**

- navigates between inbox, users and playground `@mail`

**Mail inbox › in a fresh workspace**

- shows the empty state in a fresh workspace `@mail`
- lists a message after a password-reset request `@mail` `@test-data`
- opens a message showing subject, recipient, date and body, with ?open= in the URL and the read state set `@mail` `@test-data`
- follows the reset button in an email to the reset page `@mail` `@test-data` `@e2e`
- empties the inbox with one click and no confirmation `@mail` `@test-data`
- shows the verification code in a sign-in email `@mail` `@test-data`
- opens the message named in the ?open= parameter `@mail` `@test-data`
- picks up new mail on refresh and by the 5-second polling `@mail` `@test-data`
- keeps each workspace's inbox separate `@mail` `@test-data`
- shows "Message not found" for an unknown id `@mail` `@mocked` `@test-data`
- shows an inbox load error `@mail` `@mocked`

### tests/ui/password-reset.spec.ts

Project: `chromium`

**Password reset › forgot password**

- shows the forgot form with a sign-in link `@password-reset`
- rejects an empty or malformed email `@password-reset` `@validation`
- confirms the request and delivers a reset email for a known address `@password-reset` `@test-data` `@e2e`
- gives the same confirmation for an unknown address and sends no mail `@password-reset` `@validation`
- shows a busy button and a banner on server failure `@password-reset` `@mocked`

**Password reset › reset link**

- shows a needs-the-link message when the reset page has no token `@password-reset`
- shows the link-unusable state for an invalid token `@password-reset`
- greets a valid link with the username and the rules checklist `@password-reset` `@test-data`
- rejects weak, username-containing and mismatched new passwords `@password-reset` `@validation` `@test-data`
- changes the password so the new one signs in and the old one fails `@password-reset` `@test-data` `@e2e`
- rejects a reset link that was already used `@password-reset` `@test-data`
- rejects a link whose account was deleted `@password-reset` `@test-data`
- rejects a reset link after 30 minutes `@password-reset` `@test-data` — _fixme_

### tests/ui/playground.spec.ts

Project: `chromium`

**Playground › dialogs**

- handles alert, confirm, prompt and delayed alert dialogs `@playground`

**Playground › tabs and windows**

- opens the new-tab link in a separate tab `@playground`
- sends a message from the popup back to the opener `@playground`

**Playground › frames**

- uses the form inside nested iframes `@playground`

**Playground › shadow DOM**

- greets by name inside an open shadow root `@playground`

**Playground › drag and drop**

- moves a card to the done column with native drag and drop `@playground`
- reorders the sortable list by pointer and by keyboard `@playground`

**Playground › mouse actions**

- opens the hover menu and reports the chosen item `@playground`
- opens the custom context menu on right-click `@playground`
- renames the file on double-click `@playground`

**Playground › permissions**

- shows the location when geolocation is granted `@playground`
- reports a denied location when geolocation is not granted `@playground`
- sends a notification when notifications are granted `@playground` — _fixme_
- reports blocked notifications when they are not granted `@playground`

**Playground › basic auth**

- signs in with practice / letmein `@playground`
- refuses wrong credentials and no credentials `@playground`

**Playground › HTTP responses**

- follows three temporary redirects to the landing page `@playground`
- follows a permanent redirect to the landing page `@playground`
- shows the server error page with status 500 `@playground`
- shows an HTML not-found page with status 404 `@playground`

**Playground › broken links and images**

- finds the broken links by their response status `@playground`
- finds the broken images by their loaded size `@playground`

**Playground › clipboard**

- copies the text and pastes it back from the clipboard `@playground`

**Playground › table of contents**

- jumps to each section from its anchor link `@playground`

### tests/ui/register.spec.ts

Project: `chromium`

**Registration**

- shows the registration form and a live password checklist `@register` `@smoke`
- shows an error under every required field when submitted empty `@register` `@validation`
- rejects each password that breaks a rule `@register` `@validation`
- flags a mismatched password confirmation `@register` `@validation`
- shows the server banner and focuses the field when the username is taken `@register` `@validation` `@test-data`
- creates a viewer account, redirects to login, and signs in with viewer access `@register` `@test-data` `@e2e`
- rejects a malformed email `@register` `@validation`
- accepts passwords of exactly 8 and 64 characters `@register` `@validation` `@test-data`
- shows the server banner when the email is already registered `@register` `@validation` `@test-data`
- requires a verification code at sign-in when two-step verification is chosen at registration `@register` `@test-data` `@e2e`
- disables submit while the request is in flight `@register` `@mocked`
- shows a fallback banner on a server error `@register` `@mocked`
- toggles password visibility and links back to sign in `@register`

### tests/ui/resilience.spec.ts

Project: `chromium`

**Slow and flaky responses**

- saving a delay shows the network indicator and loading placeholders `@timing`
- save stays disabled until a slow username check finishes `@timing`
- the network dialog validates and closes `@timing` `@validation` `@mocked`
- a chaos rate of 1 shows a load error state `@timing`
- save is disabled and spinning during a slow save `@timing` `@test-data`
- toasts dismiss themselves after about 4 seconds, without fixed sleeps `@timing`
- turning the delay off removes the indicator `@timing`

### tests/ui/roles.spec.ts

Project: `chromium`

**Roles**

- a viewer sees the notice and no add, import, reset, select, edit or delete controls `@roles` `@test-data`
- a viewer opening ?new=1 or ?edit=<id> gets the toast "Viewers can't add or edit users" `@roles` `@test-data`
- a viewer's detail page has no actions `@roles` `@test-data`
- a viewer can search, sort, filter and export `@roles` `@test-data`
- the header shows the right access level for admin and viewer `@roles` `@test-data`

### tests/ui/seed.spec.ts

Project: `chromium`

**Seed**

- seed

### tests/ui/smoke.spec.ts

Project: `chromium`

**Application home smoke tests**

- loads the application home page and login form `@smoke`
- opens the Swagger documentation from the home page `@smoke` — _skipped_

**Shared chrome**

- keeps the chosen theme after a reload and on other pages `@smoke`
- shows the signed-in user and logs out from the user detail page `@smoke`
- shows the signed-in user and logs out from the inbox page `@smoke` — _fixme_

### tests/ui/user-detail.spec.ts

Project: `chromium`

**User detail**

- opens the detail page from a name link in the list `@user-detail`
- shows every profile field formatted: country name, date of birth with age, skill chips `@user-detail` `@test-data`
- offers edit and delete to admins, and edit opens the edit dialog `@user-detail` `@test-data`
- asks for confirmation before deleting and returns to the list on confirm `@user-detail` `@test-data`
- shows "User not found" for unknown, non-numeric or hidden ids `@user-detail`
- shows the protected badge and no actions for the protected user `@user-detail`
- shows dashes for empty optional fields `@user-detail` `@test-data`
- shows the uploaded avatar, or initials when there is none `@user-detail` `@test-data`
- returns to the list with search, filter and page preserved `@user-detail`

**User detail › with a mocked user**

- shows a load error when the user request fails `@user-detail` `@mocked`
- keeps the user and shows an error toast when delete is refused `@user-detail` `@mocked`
- shows a loading state until a slow user response arrives `@user-detail` `@mocked`

### tests/ui/users.spec.ts

Project: `chromium`

**Users screen**

- shows the users table and management controls `@users` `@smoke`
- filters users by part of a name `@users`
- filters users by email without case sensitivity `@users`
- shows an API-created user in the users list `@users` `@test-data`
- shows no rows for an unmatched search and restores results when cleared `@users`
- opens the add-user form and can cancel without changes `@users`
- shows validation when saving the add-user form empty `@users` `@validation`
- opens the edit-user form with the user existing values `@users`

**Users screen › when signed out**

- sends a visitor without a session to the login page `@users`
- logs out, returns to the login form, and revokes the session `@users`

**Users screen › when the users API fails**

- shows a load error when the users request fails at the network level `@users` `@mocked`
- shows a load error when the users API returns a server error page `@users` `@mocked`
- returns to the login page with a notice when the session has expired `@users` `@mocked`
- shows an empty-state message when the API returns no users `@users` `@mocked`
- shows an empty-state message when the API returns an empty list `@users` `@mocked`
- keeps the add-user dialog open and shows the server rejection message `@users` `@mocked`
- keeps the add-user dialog open with an error when saving fails at the network level `@users` `@mocked`

**Users screen › with mocked users**

- lists exactly the users the API returns, except the admin account `@users` `@mocked`
- shows loading placeholders and no users until a slow users response arrives `@users` `@mocked`
- disables save while an edit is in flight, then shows the saved values `@users` `@mocked`
- keeps the edit dialog open and shows the server message when an edit is rejected `@users` `@mocked`
- keeps the edit dialog open with an error when an edit fails at the network level `@users` `@mocked`
- does not show user IDs in the table `@users` `@mocked`
- asks for confirmation naming the user before deleting `@users` `@mocked`
- keeps the row and sends no request when the delete is cancelled `@users` `@mocked`
- removes a row once the API confirms the delete `@users` `@mocked`
- keeps a row and shows the server message when a delete is refused `@users` `@mocked`
- keeps a row and shows an error when a delete fails at the network level `@users` `@mocked`
- keeps the data and sends no request when a data reset is cancelled `@users` `@mocked`
- reloads the users list after a data reset succeeds `@users` `@mocked`
- shows an error when a data reset returns a server error `@users` `@mocked`
- shows an error when a data reset fails at the network level `@users` `@mocked`

**Users screen › list, export and import › list controls**

- sorts by a column ascending, descending and back, with sort= in the URL and aria-sort `@users`
- filters by role `@users`
- filters by status `@users`
- pages with next/previous and page sizes 5, 10, 25 and 50 `@users` `@test-data`
- selects rows and shows the bulk bar with the count and select-all states `@users`
- combines search with filters and clears them `@users`
- restores view state from the URL `@users`
- prunes hidden rows from the selection when a filter changes `@users`
- leaves protected users out of the selection `@users`
- loads 10 more users per scroll in ?view=scroll until the end marker `@users` `@test-data`
- shows a retry control when a scroll load fails `@users` `@mocked`

**Users screen › list, export and import › bulk delete**

- deletes the selected users after confirmation, covering cancel and confirm `@users` `@test-data`

**Users screen › list, export and import › export**

- exports all users to users.csv with the "Exported N users" toast `@users`
- exports only the selected users `@users`

**Users screen › list, export and import › import**

- imports a valid CSV `@users` `@test-data`
- shows row-level errors for an invalid CSV `@users` `@validation` `@test-data`
- requires a file and rejects a non-CSV import `@users` `@validation`
- shows the sample-CSV link and cancels the import dialog without changes `@users`

**Users screen › Users screen › bulk delete**

- keeps rows and shows an error when bulk delete fails `@users` `@users` `@mocked`

**Users screen › user form**

- saves every profile field and shows it on the detail page `@users` `@test-data`
- rejects invalid field values with errors under the fields `@users` `@validation`
- checks username availability and blocks save until it finishes `@users` `@mocked` `@validation`
- updates profile fields from the edit form `@users` `@test-data`
- counts bio characters and enforces the limit `@users` `@validation`
- filters the country combobox and picks with the keyboard `@users`
- lists dropdown options matching /api/options and /api/countries `@users`
- previews, removes and validates the avatar upload `@users` `@validation`
- flags the server-named field on a message and field rejection `@users` `@mocked`
- hides edit and delete on protected users `@users`
- updates the slider, skill and status controls `@users`
