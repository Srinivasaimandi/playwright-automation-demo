import type { Locator, Page } from '@playwright/test';

/** Locators and actions for the application's sign-in page, including its two-step verification step. */
export class LoginPage {
  private readonly page: Page;
  readonly heading: Locator;
  readonly usernameInput: Locator;
  readonly passwordInput: Locator;
  /** The eye button beside the password; its name switches between "Show password" and "Hide password". */
  readonly passwordVisibilityToggle: Locator;
  readonly rememberMeCheckbox: Locator;
  readonly submitButton: Locator;
  readonly forgotPasswordLink: Locator;
  /** Why the visitor is here, e.g. "You've signed out." */
  readonly notice: Locator;
  /** Sign-in errors such as missing fields or wrong credentials. */
  readonly errorMessage: Locator;
  /** The card showing the demo account's username and password. */
  readonly demoAccount: Locator;
  readonly useDemoAccountButton: Locator;

  /** Heading of the two-step verification step. */
  readonly verifyHeading: Locator;
  /** Text naming the (masked) address the sign-in code was sent to. */
  readonly codeSentMessage: Locator;
  readonly codeInput: Locator;
  readonly verifyButton: Locator;
  /** "Send a new code", followed by the seconds left while it is waiting, e.g. "Send a new code (30)". */
  readonly resendCodeButton: Locator;
  readonly useDifferentAccountButton: Locator;

  constructor(page: Page) {
    this.page = page;
    const main = page.getByRole('main');
    this.heading = page.getByRole('heading', { name: 'Sign in', level: 1 });
    this.usernameInput = page.getByRole('textbox', { name: 'Username', exact: true });
    this.passwordInput = page.getByRole('textbox', { name: 'Password', exact: true });
    this.passwordVisibilityToggle = page.getByRole('button', { name: /^(Show|Hide) password$/ });
    this.rememberMeCheckbox = page.getByRole('checkbox', { name: 'Remember me for 30 days' });
    this.submitButton = page.getByRole('button', { name: 'Sign in', exact: true });
    this.forgotPasswordLink = page.getByRole('link', { name: 'Forgot password?' });
    this.notice = main.getByRole('status');
    this.errorMessage = main.getByRole('alert');
    // The card has no role or accessible name, so it is found by its test ID.
    this.demoAccount = page.getByTestId('demo-account');
    this.useDemoAccountButton = this.demoAccount.getByRole('button', { name: 'Use', exact: true });

    this.verifyHeading = page.getByRole('heading', { name: 'Check your email', level: 1 });
    this.codeSentMessage = main.getByText(/^We emailed a 6-digit code to /);
    this.codeInput = page.getByRole('textbox', { name: '6-digit code', exact: true });
    this.verifyButton = page.getByRole('button', { name: 'Verify', exact: true });
    this.resendCodeButton = page.getByRole('button', { name: /^Send a new code/ });
    this.useDifferentAccountButton = page.getByRole('button', {
      name: 'Use a different account',
      exact: true,
    });
  }

  /**
   * Navigates to the sign-in page at the configured base URL. A browser that is already signed in
   * is sent straight on to the users page, so tests of the form must start signed out.
   * @param params Query parameters, e.g. `{ reason: 'expired' }` for the page's notices.
   */
  async goto(params: Readonly<Record<string, string>> = {}) {
    const query = new URLSearchParams(params).toString();
    await this.page.goto(query ? `/?${query}` : '/');
  }

  /** Submits the sign-in form with the provided credentials. */
  async login(username: string, password: string) {
    await this.usernameInput.fill(username);
    await this.passwordInput.fill(password);
    await this.submitButton.click();
  }

  /** Submits a code on the two-step verification step. */
  async submitCode(code: string) {
    await this.codeInput.fill(code);
    await this.verifyButton.click();
  }

  /** Returns the text currently selected in the password field. */
  async selectedPasswordText(): Promise<string> {
    return this.passwordInput.evaluate((input: HTMLInputElement) =>
      input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0),
    );
  }
}
