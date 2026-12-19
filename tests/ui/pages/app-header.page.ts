import type { Locator, Page } from '@playwright/test';

/** Header controls shared by the app's pages. */
export class AppHeader {
  /** The button's name and pressed state both change with the theme. */
  readonly themeToggle: Locator;
  /** The signed-in user's name, shown on pages that need a session. */
  readonly currentUserName: Locator;
  /** The document root, which carries the applied theme as `data-theme`. */
  readonly root: Locator;

  constructor(page: Page) {
    this.themeToggle = page.getByRole('button', { name: /^Switch to (dark|light) theme$/ });
    // The name has no role or accessible name of its own.
    this.currentUserName = page.getByTestId('current-user-name');
    // The root element has no role to query.
    this.root = page.locator('html');
  }
}
