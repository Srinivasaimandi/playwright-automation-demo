import type { Locator, Page } from '@playwright/test';
import type { NewUserData, UserFormProfile } from '../../data/users.ts';

/** The localStorage key under which the app keeps the browser's workspace name. */
export const workspaceStorageKey = 'users-app-workspace';

/** Locators and actions for the users list, the add/edit-user dialog and its confirmations. */
export class UsersPage {
  private readonly page: Page;
  readonly heading: Locator;
  readonly searchInput: Locator;
  readonly addUserButton: Locator;
  readonly refreshUsersButton: Locator;
  readonly resetDataButton: Locator;
  readonly logoutButton: Locator;
  readonly usersTable: Locator;
  readonly columnHeaders: Locator;
  readonly userRows: Locator;
  readonly userNameLinks: Locator;
  readonly loadingBar: Locator;
  readonly loadingRows: Locator;
  readonly loadFailedMessage: Locator;
  readonly noUsersMessage: Locator;
  readonly userDialog: Locator;
  readonly addUserDialog: Locator;
  readonly editUserDialog: Locator;
  readonly userFormError: Locator;
  readonly nameInput: Locator;
  readonly emailInput: Locator;
  readonly usernameInput: Locator;
  readonly passwordInput: Locator;
  readonly roleSelect: Locator;
  readonly countryInput: Locator;
  readonly countryOptions: Locator;
  readonly dateOfBirthInput: Locator;
  readonly saveUserButton: Locator;
  readonly cancelUserButton: Locator;
  readonly deleteUserDialog: Locator;
  readonly deleteUserMessage: Locator;
  readonly confirmDeleteButton: Locator;
  readonly cancelDeleteButton: Locator;
  readonly resetDataDialog: Locator;
  readonly confirmResetButton: Locator;
  readonly errorToasts: Locator;

  constructor(page: Page) {
    this.page = page;
    // The heading also holds the user count, whose aria-label adds "user count" to its name.
    this.heading = page.getByRole('heading', { name: /^Users\b/, level: 1 });
    this.searchInput = page.getByRole('searchbox', { name: 'Search by name, email or username' });
    // Scoped to the page head: the empty state and the add dialog have "Add user" buttons too.
    this.addUserButton = page
      .getByRole('main')
      .getByRole('button', { name: 'Add user', exact: true })
      .first();
    this.refreshUsersButton = page.getByRole('button', { name: 'Refresh', exact: true });
    this.resetDataButton = page.getByRole('main').getByRole('button', { name: 'Reset data' });
    this.logoutButton = page.getByRole('button', { name: 'Log out' });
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

    // Add and edit share one dialog; only its title and save button change.
    this.userDialog = page.getByRole('dialog', { name: /^(Add|Edit) user$/ });
    this.addUserDialog = page.getByRole('dialog', { name: 'Add user' });
    this.editUserDialog = page.getByRole('dialog', { name: 'Edit user' });
    this.userFormError = this.userDialog.getByRole('alert');
    this.nameInput = this.userDialog.getByRole('textbox', { name: 'Name', exact: true });
    this.emailInput = this.userDialog.getByRole('textbox', { name: 'Email', exact: true });
    this.usernameInput = this.userDialog.getByRole('textbox', { name: 'Username', exact: true });
    this.passwordInput = this.userDialog.getByRole('textbox', { name: 'Password', exact: true });
    this.roleSelect = this.userDialog.getByRole('combobox', { name: 'Role' });
    this.countryInput = this.userDialog.getByRole('combobox', { name: 'Country' });
    this.countryOptions = this.userDialog.getByRole('listbox', { name: 'Countries' });
    this.dateOfBirthInput = this.userDialog.getByRole('textbox', { name: 'Date of birth' });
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
  }

  /** Filters the visible users by a name, email or username query. */
  async searchFor(query: string) {
    await this.searchInput.fill(query);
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
