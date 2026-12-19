import type { Locator, Page } from '@playwright/test';

/** Locators and actions for the test inbox, which shows the mail sent in the browser's workspace. */
export class MailPage {
  private readonly page: Page;
  /** The page heading, whose name ends with the message count, e.g. "Inbox 2". */
  readonly heading: Locator;
  readonly inbox: Locator;
  readonly messageList: Locator;
  readonly messages: Locator;
  /** One button per message, named "<to> <time> <subject>", with `data-read` and `aria-current`. */
  readonly messageButtons: Locator;
  readonly emptyState: Locator;
  readonly emptyStateHint: Locator;
  /** Shown in place of a message until one is opened. */
  readonly choosePrompt: Locator;
  readonly refreshButton: Locator;
  readonly emptyInboxButton: Locator;
  readonly loadError: Locator;
  readonly notFoundMessage: Locator;
  readonly notFoundHint: Locator;
  /** The footer naming the workspace whose mail is shown. */
  readonly workspaceId: Locator;
  readonly mainNavigation: Locator;
  /** The message currently open beside the list. */
  readonly openMessage: Locator;
  readonly openMessageTime: Locator;
  /** The six-digit code in an open sign-in email. */
  readonly openMessageCode: Locator;
  readonly openMessageResetLink: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', { name: /^Inbox\b/, level: 1 });
    this.inbox = page.getByRole('region', { name: 'Inbox' });
    this.messageList = page.getByRole('list', { name: 'Messages' });
    this.messages = this.messageList.getByRole('listitem');
    this.messageButtons = this.messageList.getByRole('button');
    this.emptyState = this.inbox.getByText('No mail yet');
    this.emptyStateHint = page.getByText(
      'Ask for a password reset, or sign in as a user with two-step verification.',
    );
    this.choosePrompt = page.getByText('Choose a message');
    this.refreshButton = page.getByRole('button', { name: 'Refresh' });
    this.emptyInboxButton = page.getByRole('button', { name: 'Empty inbox' });
    this.loadError = page.getByText("Couldn't load the inbox");
    this.notFoundMessage = page.getByText('Message not found');
    this.notFoundHint = page.getByText('It may have been deleted.');
    // The footer text has no role or accessible name.
    this.workspaceId = page.getByTestId('workspace-id');
    this.mainNavigation = page.getByRole('navigation', { name: 'Main' });
    this.openMessage = page.getByRole('article');
    // The sent date is a <time> element, which has no implicit ARIA role Playwright can query.
    this.openMessageTime = this.openMessage.locator('time');
    this.openMessageCode = this.openMessage.getByTestId('mail-code');
    this.openMessageResetLink = this.openMessage.getByRole('link', { name: 'Reset password' });
  }

  /** Opens the inbox, with query parameters such as `{ open: 'm1' }` or `{ workspace: 'pw-…' }`. */
  async goto(params: Readonly<Record<string, string>> = {}) {
    const query = new URLSearchParams(params).toString();
    await this.page.goto(query ? `/mail.html?${query}` : '/mail.html');
  }

  /** Locates the heading showing a given message count. */
  getHeadingWithCount(count: number) {
    return this.page.getByRole('heading', { name: `Inbox ${count}`, level: 1 });
  }

  /** Locates a message in the list by its subject. */
  getMessageButton(subject: string) {
    return this.messageList.getByRole('button', { name: new RegExp(`${subject}$`) });
  }

  /** Locates the subject heading of the open message. */
  getOpenMessageHeading(subject: string) {
    return this.openMessage.getByRole('heading', { name: subject, level: 2 });
  }

  /** Locates a link in the main navigation. */
  getNavLink(name: 'Users' | 'Inbox' | 'Playground') {
    return this.mainNavigation.getByRole('link', { name });
  }
}
