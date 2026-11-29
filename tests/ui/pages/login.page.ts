import type { Locator, Page } from '@playwright/test';

/** Locators and actions for the application's sign-in page. */
export class LoginPage {
  private readonly page: Page;
  readonly heading: Locator;
  readonly usernameInput: Locator;
  readonly passwordInput: Locator;
  readonly submitButton: Locator;
  /** Why the visitor is here, e.g. "You've signed out." */
  readonly notice: Locator;
  /** Sign-in errors such as missing fields or wrong credentials. */
  readonly errorMessage: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', { name: 'Sign in', level: 1 });
    this.usernameInput = page.getByRole('textbox', { name: 'Username', exact: true });
    this.passwordInput = page.getByRole('textbox', { name: 'Password', exact: true });
    this.submitButton = page.getByRole('button', { name: 'Sign in', exact: true });
    this.notice = page.getByRole('main').getByRole('status');
    this.errorMessage = page.getByRole('main').getByRole('alert');
  }

  /**
   * Navigates to the sign-in page at the configured base URL. A browser that is already signed in
   * is sent straight on to the users page, so tests of the form must start signed out.
   */
  async goto() {
    await this.page.goto('/');
  }

  /** Submits the sign-in form with the provided credentials. */
  async login(username: string, password: string) {
    await this.usernameInput.fill(username);
    await this.passwordInput.fill(password);
    await this.submitButton.click();
  }
}
