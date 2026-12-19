import type { Locator, Page } from '@playwright/test';

/** Labels of the response delays offered in the network settings dialog. */
export type NetworkDelayLabel = 'None' | '0.5 s' | '1 s' | '3 s' | 'Random, 0.5–3 s';

/** Locators and actions for the header's network settings button and its dialog. */
export class NetworkSettingsPage {
  /** The header button; its name gains ": Slow", ": Chaos" or ": Slow and Chaos" when either is on. */
  readonly networkButton: Locator;
  /**
   * The "Slow" / "Chaos" badge inside the header button. It is a plain span with no role, and its
   * text changes or disappears, so it is located by test ID.
   */
  readonly indicator: Locator;
  readonly dialog: Locator;
  readonly delaySelect: Locator;
  readonly chaosSwitch: Locator;
  /** The server's error, shown in the dialog when saving fails. */
  readonly error: Locator;
  readonly saveButton: Locator;
  readonly cancelButton: Locator;
  readonly closeButton: Locator;

  constructor(page: Page) {
    this.networkButton = page
      .getByRole('banner')
      .getByRole('button', { name: /^Network settings/ });
    this.indicator = page.getByTestId('network-indicator');
    this.dialog = page.getByRole('dialog', { name: 'Network' });
    this.delaySelect = this.dialog.getByRole('combobox', { name: 'Response delay' });
    // The switch's name also includes its hint text.
    this.chaosSwitch = this.dialog.getByRole('checkbox', { name: /^Chaos mode/ });
    this.error = this.dialog.getByRole('alert');
    this.saveButton = this.dialog.getByRole('button', { name: 'Save', exact: true });
    this.cancelButton = this.dialog.getByRole('button', { name: 'Cancel', exact: true });
    this.closeButton = this.dialog.getByRole('button', { name: 'Close', exact: true });
  }

  /** Opens the network settings dialog from the header. */
  async open() {
    await this.networkButton.click();
  }

  /** Opens the dialog, picks a response delay and saves. */
  async saveDelay(delay: NetworkDelayLabel) {
    await this.open();
    await this.delaySelect.selectOption({ label: delay });
    await this.saveButton.click();
  }
}
