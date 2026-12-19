import type { Locator, Page } from '@playwright/test';
import type { passwordRules } from './register.page.ts';

/** Locators and actions for the page a reset email links to, where the new password is chosen. */
export class ResetPasswordPage {
  private readonly page: Page;
  readonly heading: Locator;
  readonly newPasswordInput: Locator;
  readonly confirmPasswordInput: Locator;
  readonly changePasswordButton: Locator;
  /** Validation and server errors. */
  readonly errorMessage: Locator;
  /** The live checklist under the new password; each item has `data-met="true|false"`. */
  readonly passwordRuleItems: Locator;
  /** Shown when the page is opened without a token. */
  readonly needsLinkMessage: Locator;
  /** Shown for a token that is unknown, used or replaced by a newer one. */
  readonly invalidLinkMessage: Locator;
  /** Shown when the account the link was sent for has been deleted. */
  readonly accountGoneMessage: Locator;
  readonly sendNewLinkLink: Locator;
  readonly backToSignInLink: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', { name: 'Choose a new password', level: 1 });
    this.newPasswordInput = page.getByRole('textbox', { name: 'New password', exact: true });
    this.confirmPasswordInput = page.getByRole('textbox', { name: 'Confirm new password' });
    this.changePasswordButton = page.getByRole('button', { name: 'Change password' });
    this.errorMessage = page.getByRole('main').getByRole('alert');
    this.passwordRuleItems = page
      .getByRole('list', { name: 'Password rules' })
      .getByRole('listitem');
    this.needsLinkMessage = page.getByText('This page needs the link from the reset email.');
    this.invalidLinkMessage = page.getByText(
      "This reset link isn't valid. It may have been used already, or replaced by a newer one.",
    );
    this.accountGoneMessage = page.getByText('This account no longer exists.');
    this.sendNewLinkLink = page.getByRole('link', { name: 'Send me a new link' });
    this.backToSignInLink = page.getByRole('link', { name: 'Back to sign in' });
  }

  /** Opens the page from a reset link, or with no token when none is given. */
  async goto(link = '/reset-password.html') {
    await this.page.goto(link);
  }

  /** Locates the greeting naming the account the link is for. */
  getGreeting(username: string) {
    return this.page.getByText(`For ${username}. The new password must have:`);
  }

  /** Locates one item of the password checklist. */
  getPasswordRule(rule: (typeof passwordRules)[number]) {
    return this.passwordRuleItems.filter({ hasText: rule });
  }

  /** Submits a new password, with the confirmation equal to it unless one is given. */
  async changePassword(password: string, confirm = password) {
    await this.newPasswordInput.fill(password);
    await this.confirmPasswordInput.fill(confirm);
    await this.changePasswordButton.click();
  }
}
