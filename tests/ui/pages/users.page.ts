import type { Locator, Page } from '@playwright/test';
import type { NewUserData, UserFormProfile } from '../../data/users.ts';

/** The localStorage key under which the app keeps the browser's workspace name. */
export const workspaceStorageKey = 'users-app-workspace';

/** Columns of the users table that can be sorted, by their header text. */
export type SortableColumn = 'User' | 'Role' | 'Status' | 'Experience' | 'Username';

/** Locators and actions for the users list, the add/edit-user dialog and its confirmations. */
export class UsersPage {
  private readonly page: Page;
  readonly heading: Locator;
  readonly searchInput: Locator;
  readonly roleFilter: Locator;
  readonly statusFilter: Locator;
  readonly rowsPerPageSelect: Locator;
  readonly pagination: Locator;
  readonly addUserButton: Locator;
  readonly refreshUsersButton: Locator;
  readonly resetDataButton: Locator;
  readonly logoutButton: Locator;
  /** The header badge naming the signed-in account's access level, "Admin" or "Viewer". */
  readonly currentUserAccess: Locator;
  /** The banner a viewer sees in place of the management controls. */
  readonly viewerNotice: Locator;
  readonly usersTable: Locator;
  readonly columnHeaders: Locator;
  readonly userRows: Locator;
  readonly userNameLinks: Locator;
  readonly loadingBar: Locator;
  readonly loadingRows: Locator;
  readonly loadFailedMessage: Locator;
  readonly noUsersMessage: Locator;
  /** The load-error state's retry button, which loads the users again. */
  readonly tryAgainButton: Locator;
  readonly userDialog: Locator;
  readonly addUserDialog: Locator;
  readonly editUserDialog: Locator;
  readonly userFormError: Locator;
  readonly nameInput: Locator;
  readonly emailInput: Locator;
  readonly usernameInput: Locator;
  /**
   * The username availability message ("Checking availability…", "<name> is available"): a polite
   * live-region paragraph with no role or name of its own.
   */
  readonly usernameStatus: Locator;
  readonly passwordInput: Locator;
  readonly roleSelect: Locator;
  readonly countryInput: Locator;
  readonly countryOptions: Locator;
  readonly dateOfBirthInput: Locator;
  readonly accessSelect: Locator;
  readonly twoFactorCheckbox: Locator;
  readonly experienceSlider: Locator;
  /** The live label beside the slider, e.g. "12 years". */
  readonly experienceValue: Locator;
  readonly bioInput: Locator;
  readonly avatarInput: Locator;
  /** The avatar preview sits in a box hidden from assistive technology, so it has no role. */
  readonly avatarPreview: Locator;
  readonly removeAvatarButton: Locator;
  readonly avatarHint: Locator;
  readonly saveUserButton: Locator;
  readonly cancelUserButton: Locator;
  readonly deleteUserDialog: Locator;
  readonly deleteUserMessage: Locator;
  readonly confirmDeleteButton: Locator;
  readonly cancelDeleteButton: Locator;
  readonly resetDataDialog: Locator;
  readonly confirmResetButton: Locator;
  readonly errorToasts: Locator;
  /** The card that holds the toolbar, the table and the pager. */
  readonly usersCard: Locator;
  /** Clears the role and status filters (not the search); shown only while a filter is set. */
  readonly clearFiltersButton: Locator;
  readonly importButton: Locator;
  readonly exportButton: Locator;
  readonly selectAllCheckbox: Locator;
  readonly bulkBar: Locator;
  /** The bulk bar's "N selected" text. */
  readonly selectedCount: Locator;
  readonly exportSelectedButton: Locator;
  readonly deleteSelectedButton: Locator;
  readonly clearSelectionButton: Locator;
  /** The confirmation for deleting the selected users, e.g. "Delete 2 users?". */
  readonly bulkDeleteDialog: Locator;
  readonly cancelBulkDeleteButton: Locator;
  readonly confirmBulkDeleteButton: Locator;
  /** "Showing 1–10 of 60", or "N users" while scrolling has loaded nothing yet. */
  readonly paginationSummary: Locator;
  readonly previousPageButton: Locator;
  readonly nextPageButton: Locator;
  readonly pagesViewButton: Locator;
  readonly scrollViewButton: Locator;
  readonly scrollLoadingMessage: Locator;
  readonly scrollEndMessage: Locator;
  readonly scrollErrorMessage: Locator;
  readonly scrollRetryButton: Locator;
  readonly noMatchingUsersMessage: Locator;
  readonly clearSearchAndFiltersButton: Locator;
  readonly importDialog: Locator;
  readonly importFileInput: Locator;
  readonly importSubmitButton: Locator;
  readonly importCancelButton: Locator;
  /** The dialog's error block: a summary paragraph and, for row errors, a list. */
  readonly importError: Locator;
  readonly importErrorRows: Locator;
  readonly importSampleLink: Locator;

  /** Per-row selection checkboxes ("Select Jane Smith" or "Jane Smith can't be selected"). */
  readonly rowCheckboxes: Locator;
  /** Per-row edit and delete buttons ("Edit Jane Smith", "Delete Jane Smith"). */
  readonly rowActionButtons: Locator;
  /** The signed-in username in the header, beside the access badge. */
  readonly currentUserName: Locator;

  constructor(page: Page) {
    this.page = page;
    // The heading also holds the user count, whose aria-label adds "user count" to its name.
    this.heading = page.getByRole('heading', { name: /^Users\b/, level: 1 });
    this.searchInput = page.getByRole('searchbox', { name: 'Search by name, email or username' });
    this.roleFilter = page.getByRole('combobox', { name: 'Filter by role' });
    this.statusFilter = page.getByRole('combobox', { name: 'Filter by status' });
    this.rowsPerPageSelect = page.getByRole('combobox', { name: 'Rows per page' });
    this.pagination = page.getByRole('navigation', { name: 'Pagination' });
    // Scoped to the page head: the empty state and the add dialog have "Add user" buttons too.
    this.addUserButton = page
      .getByRole('main')
      .getByRole('button', { name: 'Add user', exact: true })
      .first();
    this.refreshUsersButton = page.getByRole('button', { name: 'Refresh', exact: true });
    this.resetDataButton = page.getByRole('main').getByRole('button', { name: 'Reset data' });
    this.logoutButton = page.getByRole('button', { name: 'Log out' });
    // Neither the badge nor the notice has a role or accessible name.
    this.currentUserAccess = page.getByTestId('current-user-access');
    this.viewerNotice = page.getByTestId('viewer-notice');
    this.usersTable = page.getByRole('table');
    this.columnHeaders = this.usersTable.getByRole('columnheader');
    // While loading, the table body holds placeholder rows; the app marks real rows "user-row".
    this.userRows = this.usersTable.getByTestId('user-row');
    this.userNameLinks = this.userRows.getByRole('link');
    this.loadingBar = page.getByRole('progressbar', { name: 'Loading users' });
    this.loadingRows = this.usersTable.getByTestId('loading-row');
    // The table's empty and error states are plain text with no accessible role.
    this.loadFailedMessage = page.getByText("Couldn't load users", { exact: true });
    this.noUsersMessage = page.getByText('No users yet', { exact: true });
    this.tryAgainButton = page.getByRole('main').getByRole('button', { name: 'Try again' });

    // Add and edit share one dialog; only its title and save button change.
    this.userDialog = page.getByRole('dialog', { name: /^(Add|Edit) user$/ });
    this.addUserDialog = page.getByRole('dialog', { name: 'Add user' });
    this.editUserDialog = page.getByRole('dialog', { name: 'Edit user' });
    this.userFormError = this.userDialog.getByRole('alert');
    this.nameInput = this.userDialog.getByRole('textbox', { name: 'Name', exact: true });
    this.emailInput = this.userDialog.getByRole('textbox', { name: 'Email', exact: true });
    this.usernameInput = this.userDialog.getByRole('textbox', { name: 'Username', exact: true });
    this.usernameStatus = this.userDialog.getByTestId('user-username-status');
    this.passwordInput = this.userDialog.getByRole('textbox', { name: 'Password', exact: true });
    this.roleSelect = this.userDialog.getByRole('combobox', { name: 'Role' });
    this.countryInput = this.userDialog.getByRole('combobox', { name: 'Country' });
    this.countryOptions = this.userDialog.getByRole('listbox', { name: 'Countries' });
    this.dateOfBirthInput = this.userDialog.getByRole('textbox', { name: 'Date of birth' });
    this.accessSelect = this.userDialog.getByLabel('Access');
    this.twoFactorCheckbox = this.userDialog.getByRole('checkbox', {
      name: 'Two-step verification',
    });
    this.experienceSlider = this.userDialog.getByRole('slider', { name: 'Experience' });
    this.experienceValue = this.userDialog.getByRole('status');
    this.bioInput = this.userDialog.getByRole('textbox', { name: 'Bio' });
    this.avatarInput = this.userDialog.getByLabel('Avatar');
    this.avatarPreview = this.userDialog.getByTestId('avatar-preview');
    this.removeAvatarButton = this.userDialog.getByRole('button', { name: 'Remove' });
    this.avatarHint = this.userDialog.getByText('PNG, JPEG, GIF or WebP, up to 2 MB', {
      exact: true,
    });
    this.saveUserButton = this.userDialog.getByRole('button', {
      name: /^(Add user|Save changes)$/,
    });
    this.cancelUserButton = this.userDialog.getByRole('button', { name: 'Cancel', exact: true });

    this.deleteUserDialog = page.getByRole('dialog', { name: /^Delete .+\?$/ });
    this.deleteUserMessage = this.deleteUserDialog.getByRole('paragraph');
    this.confirmDeleteButton = this.deleteUserDialog.getByRole('button', { name: 'Delete user' });
    this.cancelDeleteButton = this.deleteUserDialog.getByRole('button', { name: 'Cancel' });
    this.resetDataDialog = page.getByRole('dialog', { name: 'Reset all data?' });
    this.confirmResetButton = this.resetDataDialog.getByRole('button', { name: 'Reset data' });
    // Toasts share role "status" with other live regions; the app marks failures "toast-error".
    this.errorToasts = page.getByTestId('toast-error');

    // "Selected users" also contains "users", so the card's name must match exactly.
    this.usersCard = page.getByRole('region', { name: 'Users', exact: true });
    this.clearFiltersButton = this.usersCard.getByRole('button', { name: 'Clear', exact: true });
    // The import dialog has an "Import" submit button too, so the toolbar's is scoped to the card.
    this.importButton = this.usersCard.getByRole('button', { name: 'Import', exact: true });
    this.exportButton = this.usersCard.getByRole('button', { name: 'Export', exact: true });
    this.selectAllCheckbox = this.usersTable.getByRole('checkbox', {
      name: 'Select all users on this page',
    });
    this.bulkBar = page.getByRole('region', { name: 'Selected users' });
    this.selectedCount = this.bulkBar.getByText(/^\d+ selected$/);
    this.exportSelectedButton = this.bulkBar.getByRole('button', { name: 'Export selected' });
    this.deleteSelectedButton = this.bulkBar.getByRole('button', { name: 'Delete selected' });
    this.clearSelectionButton = this.bulkBar.getByRole('button', { name: 'Clear selection' });
    this.bulkDeleteDialog = page.getByRole('dialog', { name: /^Delete \d+ users?\?$/ });
    this.cancelBulkDeleteButton = this.bulkDeleteDialog.getByRole('button', { name: 'Cancel' });
    this.confirmBulkDeleteButton = this.bulkDeleteDialog.getByRole('button', {
      name: /^Delete \d+ users?$/,
    });
    // The summary is a plain paragraph with no role or accessible name.
    this.paginationSummary = this.usersCard.getByText(/^(Showing \d+–\d+ of \d+|\d+ users)$/);
    this.previousPageButton = this.pagination.getByRole('button', { name: 'Previous page' });
    this.nextPageButton = this.pagination.getByRole('button', { name: 'Next page' });
    const viewToggle = page.getByRole('group', { name: 'Show more rows by' });
    this.pagesViewButton = viewToggle.getByRole('button', { name: 'Pages', exact: true });
    this.scrollViewButton = viewToggle.getByRole('button', { name: 'Scroll', exact: true });
    // The infinite-scroll footer messages are plain paragraphs with no role.
    this.scrollLoadingMessage = this.usersCard.getByText('Loading more users…', { exact: true });
    this.scrollEndMessage = this.usersCard.getByText("That's everyone.", { exact: true });
    this.scrollErrorMessage = this.usersCard.getByText(/^Couldn't load more users: /);
    this.scrollRetryButton = this.usersCard.getByRole('button', { name: 'Try again' });
    this.noMatchingUsersMessage = page.getByText('No matching users', { exact: true });
    this.clearSearchAndFiltersButton = page.getByRole('button', {
      name: 'Clear search and filters',
    });

    this.importDialog = page.getByRole('dialog', { name: 'Import users' });
    this.importFileInput = this.importDialog.getByLabel('CSV file');
    this.importSubmitButton = this.importDialog.getByRole('button', {
      name: 'Import',
      exact: true,
    });
    this.importCancelButton = this.importDialog.getByRole('button', {
      name: 'Cancel',
      exact: true,
    });
    this.importError = this.importDialog.getByRole('alert');
    this.importErrorRows = this.importError.getByRole('listitem');
    this.importSampleLink = this.importDialog.getByRole('link', {
      name: 'Download a sample file',
    });
    this.rowCheckboxes = this.userRows.getByRole('checkbox');
    this.rowActionButtons = this.userRows.getByRole('button', { name: /^(Edit|Delete) / });
    // Like the access badge, the name has no role or accessible name of its own.
    this.currentUserName = page.getByTestId('current-user-name');
  }

  /** Opens the users screen, optionally with view parameters such as `?sort=-name`. */
  async goto(query = '') {
    await this.page.goto(`/usersPage.html${query}`);
  }

  /** Locates the sort button in a column header; the header's arrow glyph follows its text. */
  getSortButton(column: SortableColumn) {
    return this.usersTable.getByRole('button', { name: new RegExp(`^${column}\\b`) });
  }

  /** Locates a sortable column header, which carries `aria-sort`. */
  getColumnHeader(column: SortableColumn) {
    return this.usersTable.getByRole('columnheader', { name: new RegExp(`^${column}\\b`) });
  }

  /** Locates the selection checkbox of a selectable user's row. */
  getSelectCheckbox(name: string) {
    return this.usersTable.getByRole('checkbox', { name: `Select ${name}`, exact: true });
  }

  /** Locates the disabled checkbox of a protected user's row. */
  getProtectedCheckbox(name: string) {
    return this.usersTable.getByRole('checkbox', {
      name: `${name} can't be selected`,
      exact: true,
    });
  }

  /** Opens the import dialog from the toolbar. */
  async openImportDialog() {
    await this.importButton.click();
  }

  /** Chooses a file held in memory in the open import dialog. */
  async chooseImportFile(file: { name: string; mimeType: string; content: string }) {
    await this.importFileInput.setInputFiles({
      name: file.name,
      mimeType: file.mimeType,
      buffer: Buffer.from(file.content),
    });
  }

  /** Imports a CSV file held in memory through the import dialog. */
  async importCsv(name: string, content: string) {
    await this.openImportDialog();
    await this.chooseImportFile({ name, mimeType: 'text/csv', content });
    await this.importSubmitButton.click();
  }

  /** Sorts the table by a column (the first click sorts ascending, the next descending). */
  async sortBy(column: SortableColumn) {
    await this.getSortButton(column).click();
  }

  /** Filters the visible users by a name, email or username query. */
  async searchFor(query: string) {
    await this.searchInput.fill(query);
  }

  /** Locates the explanation shown under "Couldn't load users". */
  getLoadErrorText(message: string) {
    return this.page.getByRole('main').getByText(message, { exact: true });
  }

  /** Locates the pagination button for a page number. */
  getPageButton(pageNumber: number) {
    return this.pagination.getByRole('button', { name: `Page ${pageNumber}`, exact: true });
  }

  /** Opens the add-user dialog. */
  async openAddUserDialog() {
    await this.addUserButton.click();
  }

  /** Opens the edit-user dialog for a row's user. */
  async openEditUserDialog(row: Locator) {
    await this.getRowButton(row, 'Edit').click();
  }

  /**
   * Fills every field the add-user form requires: the account details, then the profile.
   * Save stays disabled until the app has checked that the username is free, so clicking it
   * afterwards waits for that check.
   */
  async fillAddUserForm(user: NewUserData, profile: UserFormProfile) {
    await this.nameInput.fill(user.name);
    await this.emailInput.fill(user.email);
    await this.usernameInput.fill(user.username);
    await this.passwordInput.fill(user.password);
    await this.roleSelect.selectOption({ label: profile.role });
    await this.chooseCountry(profile.country);
    await this.dateOfBirthInput.fill(profile.dateOfBirth);
    await this.userDialog.getByRole('radio', { name: profile.status, exact: true }).check();
    for (const skill of profile.skills) {
      await this.userDialog.getByRole('checkbox', { name: skill, exact: true }).check();
    }
  }

  /** Picks a country in the searchable country dropdown by typing and choosing the match. */
  async chooseCountry(country: string) {
    await this.countryInput.fill(country);
    await this.countryOptions.getByRole('option', { name: country, exact: true }).click();
  }

  /** Locates one cell of a row, which the app marks `user-<field>` (the cells have no names). */
  getRowCell(row: Locator, field: 'role' | 'status' | 'experience') {
    return row.getByTestId(`user-${field}`);
  }

  /** Locates a status radio in the add/edit-user form. */
  getStatusRadio(status: string) {
    return this.userDialog.getByRole('radio', { name: status, exact: true });
  }

  /** Locates a skill checkbox in the add/edit-user form. */
  getSkillCheckbox(skill: string) {
    return this.userDialog.getByRole('checkbox', { name: skill, exact: true });
  }

  /** Locates the bio counter showing a given character count, e.g. "12 / 500". */
  getBioCounter(count: number) {
    return this.userDialog.getByText(`${count} / 500`, { exact: true });
  }

  /** Locates a validation message shown under a field of the add/edit-user form. */
  getFieldError(message: string) {
    return this.userDialog.getByText(message, { exact: true });
  }

  /** Locates a toast (success or failure) with the given message. */
  getToast(message: string) {
    return this.page.getByRole('status').filter({ hasText: message });
  }

  /** Locates one of a row's action buttons; their names are e.g. "Edit Jane Smith". */
  getRowButton(row: Locator, action: 'Edit' | 'Delete') {
    return row.getByRole('button', { name: new RegExp(`^${action} `) });
  }

  /** Closes the add/edit-user dialog without saving. */
  async cancelUserDialog() {
    await this.cancelUserButton.click();
  }

  /** Deletes a row's user: clicks its delete button, then confirms in the dialog. */
  async deleteRow(row: Locator) {
    await this.getRowButton(row, 'Delete').click();
    await this.confirmDeleteButton.click();
  }

  /** Resets the workspace's data: clicks Reset data, then confirms in the dialog. */
  async resetData() {
    await this.resetDataButton.click();
    await this.confirmResetButton.click();
  }

  /** Ends the current session through the header's log out button. */
  async logout() {
    await this.logoutButton.click();
  }

  /** Locates a table row containing the supplied text, such as a user's name or email. */
  getUserRow(text: string) {
    return this.userRows.filter({ hasText: text });
  }

  /**
   * Locates a table row by its stable, server-assigned user ID.
   * No accessible attribute carries the ID, so the row's `data-user-id` is matched with CSS.
   */
  getUserRowById(id: number) {
    return this.userRows.and(this.page.locator(`[data-user-id="${id}"]`));
  }

  /** Reads the server-assigned user ID of a row. */
  async getRowUserId(row: Locator) {
    const id = await row.getAttribute('data-user-id');
    if (id === null) {
      throw new Error('The row has no data-user-id.');
    }
    return Number(id);
  }

  /** Reads the workspace (private copy of the users) this browser works on. */
  async getWorkspace() {
    return this.page.evaluate((key) => localStorage.getItem(key), workspaceStorageKey);
  }
}
