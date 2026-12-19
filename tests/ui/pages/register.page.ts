import type { Locator, Page } from '@playwright/test';
import type { NewUserData } from '../../data/users.ts';

/** The rules the registration and reset forms check a new password against, in display order. */
export const passwordRules = [
  '8 to 64 characters',
  'An uppercase letter',
  'A lowercase letter',
  'A number',
  'A symbol, such as ! or #',
  'No spaces',
  "Doesn't contain your username",
] as const;

/** Locators and actions for the self-registration page. */
export class RegisterPage {
  private readonly page: Page;
  readonly heading: Locator;
  readonly nameInput: Locator;
  readonly emailInput: Locator;
  readonly usernameInput: Locator;
  readonly passwordInput: Locator;
  readonly confirmPasswordInput: Locator;
  /** The eye button beside the password; its name switches between "Show password" and "Hide password". */
  readonly passwordVisibilityToggle: Locator;
  readonly twoFactorCheckbox: Locator;
  readonly submitButton: Locator;
  readonly signInLink: Locator;
  /** The live checklist under the password; each item has `data-met="true|false"`. */
  readonly passwordRuleItems: Locator;
  /** The server's banner, e.g. "Username jane already exists". */
  readonly errorBanner: Locator;

  constructor(page: Page) {
    this.page = page;
    const main = page.getByRole('main');
    this.heading = page.getByRole('heading', { name: 'Create an account', level: 1 });
    this.nameInput = page.getByRole('textbox', { name: 'Name', exact: true });
    this.emailInput = page.getByRole('textbox', { name: 'Email', exact: true });
    this.usernameInput = page.getByRole('textbox', { name: 'Username', exact: true });
    this.passwordInput = page.getByRole('textbox', { name: 'Password', exact: true });
    this.confirmPasswordInput = page.getByRole('textbox', {
      name: 'Confirm password',
      exact: true,
    });
    this.passwordVisibilityToggle = page.getByRole('button', { name: /^(Show|Hide) password$/ });
    this.twoFactorCheckbox = page.getByRole('checkbox', { name: /^Turn on two-step verification/ });
    this.submitButton = page.getByRole('button', { name: 'Create account', exact: true });
    this.signInLink = page.getByRole('link', { name: 'Sign in', exact: true });
    this.passwordRuleItems = page
      .getByRole('list', { name: 'Password rules' })
      .getByRole('listitem');
    this.errorBanner = main.getByRole('alert');
  }

  /** Opens the registration page. */
  async goto() {
    await this.page.goto('/register.html');
  }

  /** Fills every field, with the confirmation equal to the password unless one is given. */
  async fillForm(
    user: Pick<NewUserData, 'name' | 'email' | 'username' | 'password'>,
    confirm?: string,
  ) {
    await this.nameInput.fill(user.name);
    await this.emailInput.fill(user.email);
    await this.usernameInput.fill(user.username);
    await this.passwordInput.fill(user.password);
    await this.confirmPasswordInput.fill(confirm ?? user.password);
  }

  /** Fills and submits the form. */
  async register(user: Pick<NewUserData, 'name' | 'email' | 'username' | 'password'>) {
    await this.fillForm(user);
    await this.submitButton.click();
  }

  /** Locates one item of the password checklist. */
  getPasswordRule(rule: (typeof passwordRules)[number]) {
    return this.passwordRuleItems.filter({ hasText: rule });
  }

  /** Locates a validation message shown under a field. */
  getFieldError(message: string) {
    return this.page.getByText(message, { exact: true });
  }
}
