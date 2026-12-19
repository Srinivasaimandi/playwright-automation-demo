import type { Locator, Page } from '@playwright/test';

/** Locators and actions for the forgot-password page, where a visitor asks for a reset link. */
export class ForgotPasswordPage {
  private readonly page: Page;
  readonly heading: Locator;
  readonly intro: Locator;
  readonly emailInput: Locator;
  readonly sendButton: Locator;
  /** Validation and server errors. */
  readonly errorMessage: Locator;
  /** The confirmation shown once the request is accepted, whether or not the address is known. */
  readonly confirmation: Locator;
  readonly openInboxLink: Locator;
  readonly backToSignInLink: Locator;

  constructor(page: Page) {
    this.page = page;
    const main = page.getByRole('main');
    this.heading = page.getByRole('heading', { name: 'Forgot your password?', level: 1 });
    this.intro = page.getByText(
      "Enter your account's email and we'll send you a link to choose a new one.",
    );
    this.emailInput = page.getByRole('textbox', { name: 'Email', exact: true });
    this.sendButton = page.getByRole('button', { name: 'Send reset link' });
    this.errorMessage = main.getByRole('alert');
    this.confirmation = main.getByRole('status');
    this.openInboxLink = page.getByRole('link', { name: 'Open inbox' });
    this.backToSignInLink = page.getByRole('link', { name: 'Back to sign in' });
  }

  /** Opens the forgot-password page. */
  async goto() {
    await this.page.goto('/forgot-password.html');
  }

  /** Asks for a reset link for an address. */
  async requestLink(email: string) {
    await this.emailInput.fill(email);
    await this.sendButton.click();
  }

  /** The confirmation text for an address; it does not reveal whether the address has an account. */
  static confirmationFor(email: string) {
    return `If an account uses that email, we've sent it a link to reset the password. Check the inbox for ${email}.`;
  }
}
