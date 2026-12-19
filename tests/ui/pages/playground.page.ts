import type { FrameLocator, Locator, Page } from '@playwright/test';

/** Server-backed playground pages: Basic Auth, redirects and status codes. */
export const playgroundPaths = {
  home: '/playground/',
  basicAuth: '/playground/basic-auth',
  redirect: (count: number) => `/playground/redirect/${count}`,
  moved: '/playground/moved',
  status: (code: number) => `/playground/status/${code}`,
  landing: '/playground/landing.html',
} as const;

/** The username and password the playground's Basic Auth page accepts (published on the page itself). */
export const basicAuthCredentials = { username: 'practice', password: 'letmein' } as const;

/** Sections linked from the playground's table of contents, in display order. */
export const playgroundSections = [
  { link: 'Dialogs', hash: '#dialogs' },
  { link: 'Tabs and windows', hash: '#windows' },
  { link: 'Frames', hash: '#frames' },
  { link: 'Shadow DOM', hash: '#shadow' },
  { link: 'Drag and drop', hash: '#drag' },
  { link: 'Mouse actions', hash: '#mouse' },
  { link: 'Clipboard', hash: '#clipboard' },
  { link: 'Permissions', hash: '#permissions' },
  { link: 'HTTP and broken things', hash: '#http' },
] as const;

/**
 * Locators and actions for the Playground (`/playground/`), a page of browser features that need
 * their own automation API. Each example writes what happened into a result line; those lines are
 * plain paragraphs with no role or accessible name, so they are found by their test IDs.
 */
export class PlaygroundPage {
  private readonly page: Page;
  readonly heading: Locator;
  readonly tableOfContents: Locator;

  // Dialogs
  readonly dialogsSection: Locator;
  readonly alertButton: Locator;
  readonly confirmButton: Locator;
  readonly promptButton: Locator;
  readonly delayedAlertButton: Locator;
  readonly dialogResult: Locator;

  // Tabs and windows
  readonly windowsSection: Locator;
  readonly newTabLink: Locator;
  readonly popupButton: Locator;
  readonly windowResult: Locator;

  // Frames
  /** The form inside the inner frame, which is itself inside the outer frame. */
  readonly innerFrame: FrameLocator;
  readonly frameNameInput: Locator;
  readonly frameSubmitButton: Locator;
  readonly frameResult: Locator;

  // Shadow DOM (role locators pierce the open shadow root)
  readonly shadowSection: Locator;
  readonly shadowNameInput: Locator;
  readonly shadowGreetButton: Locator;
  readonly shadowResult: Locator;

  // Drag and drop
  readonly dragSection: Locator;
  /** The "To do" column; it has no role or accessible name, so it is found by its test ID. */
  readonly todoColumn: Locator;
  /** The "Done" column; it has no role or accessible name, so it is found by its test ID. */
  readonly doneColumn: Locator;
  readonly sortableList: Locator;
  readonly sortableItems: Locator;
  /** "Order: Alpha, Bravo, ..." under the sortable list. */
  readonly sortableOrder: Locator;
  readonly dragResetButton: Locator;
  readonly dragResult: Locator;

  // Mouse actions
  readonly mouseSection: Locator;
  readonly hoverTrigger: Locator;
  readonly hoverMenu: Locator;
  /** The box that opens a custom context menu; it has no role, so it is found by its text. */
  readonly contextArea: Locator;
  readonly contextMenu: Locator;
  /** The file name that turns into a text box when double-clicked. */
  readonly renameTarget: Locator;
  readonly renameInput: Locator;
  readonly mouseResult: Locator;

  // Clipboard
  readonly clipboardSection: Locator;
  readonly copySource: Locator;
  readonly copyButton: Locator;
  readonly pasteTarget: Locator;
  readonly pasteButton: Locator;
  readonly clipboardResult: Locator;

  // Permissions
  readonly permissionsSection: Locator;
  readonly locationButton: Locator;
  /** Badge such as "Permission: granted"; it has no role, so it is found by its test ID. */
  readonly locationPermission: Locator;
  readonly locationResult: Locator;
  readonly notificationButton: Locator;
  /** Badge such as "Permission: denied"; it has no role, so it is found by its test ID. */
  readonly notificationPermission: Locator;
  readonly notificationResult: Locator;

  // HTTP and broken things
  readonly httpSection: Locator;
  readonly basicAuthLink: Locator;
  readonly redirectLink: Locator;
  readonly movedLink: Locator;
  readonly notFoundLink: Locator;
  readonly serverErrorLink: Locator;
  /** The links under "Which of these links are broken?". */
  readonly brokenLinkCandidates: Locator;
  /** The images under "Which of these images are broken?". */
  readonly brokenImageCandidates: Locator;

  constructor(page: Page) {
    this.page = page;
    const main = page.getByRole('main');
    this.heading = page.getByRole('heading', { name: 'Playground', level: 1 });
    this.tableOfContents = page.getByRole('navigation', { name: 'On this page' });

    this.dialogsSection = main.getByRole('region', { name: 'Dialogs' });
    this.alertButton = this.dialogsSection.getByRole('button', { name: 'Alert', exact: true });
    this.confirmButton = this.dialogsSection.getByRole('button', { name: 'Confirm', exact: true });
    this.promptButton = this.dialogsSection.getByRole('button', { name: 'Prompt', exact: true });
    this.delayedAlertButton = this.dialogsSection.getByRole('button', {
      name: 'Alert in 2 seconds',
    });
    this.dialogResult = page.getByTestId('pg-dialog-result');

    this.windowsSection = main.getByRole('region', { name: 'Tabs and windows' });
    this.newTabLink = this.windowsSection.getByRole('link', { name: 'Open a new tab' });
    this.popupButton = this.windowsSection.getByRole('button', { name: 'Open a popup window' });
    this.windowResult = page.getByTestId('pg-window-result');

    this.innerFrame = main
      .getByRole('region', { name: 'Frames' })
      .getByTitle('Outer frame')
      .contentFrame()
      .getByTitle('Inner frame')
      .contentFrame();
    this.frameNameInput = this.innerFrame.getByRole('textbox', { name: 'Your name' });
    this.frameSubmitButton = this.innerFrame.getByRole('button', { name: 'Say hello' });
    this.frameResult = this.innerFrame.getByTestId('frame-result');

    this.shadowSection = main.getByRole('region', { name: 'Shadow DOM' });
    this.shadowNameInput = this.shadowSection.getByRole('textbox', { name: 'Your name' });
    this.shadowGreetButton = this.shadowSection.getByRole('button', { name: 'Greet' });
    this.shadowResult = this.shadowSection.getByTestId('shadow-result');

    this.dragSection = main.getByRole('region', { name: 'Drag and drop' });
    this.todoColumn = page.getByTestId('pg-drop-todo');
    this.doneColumn = page.getByTestId('pg-drop-done');
    this.sortableList = this.dragSection.getByRole('list', { name: /^Sortable list/ });
    this.sortableItems = this.sortableList.getByRole('listitem');
    this.sortableOrder = page.getByTestId('pg-sortable-order');
    this.dragResetButton = this.dragSection.getByRole('button', { name: 'Reset both' });
    this.dragResult = page.getByTestId('pg-drag-result');

    this.mouseSection = main.getByRole('region', { name: 'Mouse actions' });
    this.hoverTrigger = this.mouseSection.getByRole('button', { name: 'Account' });
    this.hoverMenu = this.mouseSection.getByRole('menu', { name: 'Account' });
    this.contextArea = this.mouseSection.getByText('Right-click this box', { exact: true });
    this.contextMenu = this.mouseSection.getByRole('menu', { name: 'File' });
    this.renameTarget = this.mouseSection.getByText('untitled-file.txt', { exact: true });
    this.renameInput = this.mouseSection.getByRole('textbox', { name: 'New name' });
    this.mouseResult = page.getByTestId('pg-mouse-result');

    this.clipboardSection = main.getByRole('region', { name: 'Clipboard' });
    this.copySource = this.clipboardSection.getByRole('textbox', { name: 'Text to copy' });
    this.copyButton = this.clipboardSection.getByRole('button', { name: /^Cop(y|ied)$/ });
    this.pasteTarget = this.clipboardSection.getByRole('textbox', { name: 'Paste here' });
    this.pasteButton = this.clipboardSection.getByRole('button', { name: 'Paste from clipboard' });
    this.clipboardResult = page.getByTestId('pg-clipboard-result');

    this.permissionsSection = main.getByRole('region', { name: 'Permissions' });
    this.locationButton = this.permissionsSection.getByRole('button', {
      name: 'Show my location',
    });
    this.locationPermission = page.getByTestId('pg-geo-permission');
    this.locationResult = page.getByTestId('pg-geo-result');
    this.notificationButton = this.permissionsSection.getByRole('button', {
      name: 'Send a notification',
    });
    this.notificationPermission = page.getByTestId('pg-notify-permission');
    this.notificationResult = page.getByTestId('pg-notify-result');

    this.httpSection = main.getByRole('region', { name: 'HTTP and broken things' });
    this.basicAuthLink = this.httpSection.getByRole('link', { name: 'Basic Auth' });
    this.redirectLink = this.httpSection.getByRole('link', { name: 'Three redirects in a row' });
    this.movedLink = this.httpSection.getByRole('link', { name: 'Moved permanently' });
    this.notFoundLink = this.httpSection.getByRole('link', { name: "A page that doesn't exist" });
    this.serverErrorLink = this.httpSection.getByRole('link', { name: 'A server error' });
    this.brokenLinkCandidates = this.httpSection
      .getByRole('list')
      .filter({ has: page.getByRole('link', { name: 'Old page' }) })
      .getByRole('link');
    this.brokenImageCandidates = this.httpSection.getByRole('img');
  }

  /** Navigates to the playground. */
  async goto() {
    await this.page.goto(playgroundPaths.home);
  }

  /** Returns a card in a drag-and-drop column by its text. */
  getCard(column: Locator, text: string): Locator {
    return column.getByRole('listitem').filter({ hasText: text });
  }

  /** Returns an item of the sortable list by its text. */
  getSortableItem(text: string): Locator {
    return this.sortableItems.filter({ hasText: text });
  }

  /** Returns the result line of a server-rendered page such as a status or 404 page. */
  statusText(page: Page = this.page): Locator {
    // Server-rendered status pages put the explanation in a plain paragraph with only a test ID.
    return page.getByTestId('status-text');
  }
}
