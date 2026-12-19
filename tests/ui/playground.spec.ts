import { expect, signedOutState, test } from './fixtures.ts';
import {
  basicAuthCredentials,
  type PlaygroundPage,
  playgroundPaths,
  playgroundSections,
} from './pages/playground.page.ts';

/** Browser features on the playground that each need their own automation API. */
test.describe('Playground', { tag: '@playground' }, () => {
  // The playground needs no sign-in.
  test.use({ storageState: ({ baseURL }, use) => use(signedOutState(baseURL)) });

  let playground: PlaygroundPage;

  test.beforeEach(async ({ playgroundPage }) => {
    playground = playgroundPage;
    await playground.goto();
    await expect(playground.heading).toBeVisible();
  });

  test.describe('dialogs', () => {
    test('handles alert, confirm, prompt and delayed alert dialogs', async ({ page }) => {
      await test.step('alert', async () => {
        page.once('dialog', async (dialog) => {
          expect(dialog.type()).toBe('alert');
          expect(dialog.message()).toBe('Hello from the playground!');
          await dialog.accept();
        });
        await playground.alertButton.click();
        await expect(playground.dialogResult).toHaveText('You closed the alert.');
      });

      await test.step('confirm, accepted then dismissed', async () => {
        page.once('dialog', async (dialog) => {
          expect(dialog.type()).toBe('confirm');
          expect(dialog.message()).toBe('Delete the practice file?');
          await dialog.accept();
        });
        await playground.confirmButton.click();
        await expect(playground.dialogResult).toHaveText('You confirmed.');

        page.once('dialog', (dialog) => dialog.dismiss());
        await playground.confirmButton.click();
        await expect(playground.dialogResult).toHaveText('You cancelled.');
      });

      await test.step('prompt, answered then cancelled', async () => {
        page.once('dialog', async (dialog) => {
          expect(dialog.type()).toBe('prompt');
          expect(dialog.message()).toBe("What's your name?");
          expect(dialog.defaultValue()).toBe('Tester');
          await dialog.accept('Ada');
        });
        await playground.promptButton.click();
        await expect(playground.dialogResult).toHaveText('You entered “Ada”.');

        page.once('dialog', (dialog) => dialog.dismiss());
        await playground.promptButton.click();
        await expect(playground.dialogResult).toHaveText('You cancelled the prompt.');
      });

      await test.step('delayed alert', async () => {
        const dialogPromise = page.waitForEvent('dialog');
        await playground.delayedAlertButton.click();
        await expect(playground.dialogResult).toHaveText('Waiting for the alert…');
        const dialog = await dialogPromise;
        expect(dialog.type()).toBe('alert');
        expect(dialog.message()).toBe('This alert took 2 seconds to appear.');
        await dialog.accept();
        await expect(playground.dialogResult).toHaveText('You closed the late alert.');
      });
    });
  });

  test.describe('tabs and windows', () => {
    test('opens the new-tab link in a separate tab', async ({ context, page }) => {
      const newTabPromise = context.waitForEvent('page');
      await playground.newTabLink.click();
      const newTab = await newTabPromise;

      await expect(newTab).toHaveURL(/\/playground\/new-tab\.html$/);
      await expect(
        newTab.getByRole('heading', { name: 'You opened a new tab', level: 1 }),
      ).toBeVisible();
      await expect(playground.windowResult).toHaveText('Opened a new tab.');
      await expect(page).toHaveURL(/\/playground\/$/);
      expect(context.pages()).toHaveLength(2);
    });

    test('sends a message from the popup back to the opener', async ({ page }) => {
      const popupPromise = page.waitForEvent('popup');
      await playground.popupButton.click();
      const popup = await popupPromise;
      await expect(playground.windowResult).toHaveText(
        'Opened a popup. Type a message in it and send it back.',
      );

      await expect(popup.getByRole('heading', { name: 'Popup window', level: 1 })).toBeVisible();
      await popup.getByRole('textbox', { name: 'Message' }).fill('Hello opener');
      await popup.getByRole('button', { name: 'Send to the playground' }).click();
      await expect(popup.getByText('Sent.', { exact: true })).toBeVisible();
      await expect(playground.windowResult).toHaveText('The popup said: “Hello opener”');

      const closePromise = popup.waitForEvent('close');
      await popup.getByRole('button', { name: 'Close window' }).click();
      await closePromise;
      expect(popup.isClosed()).toBe(true);
    });
  });

  test.describe('frames', () => {
    test('uses the form inside nested iframes', async () => {
      await expect(playground.frameResult).toHaveText('Nothing yet.');

      await playground.frameSubmitButton.click();
      await expect(playground.frameResult).toHaveText('Type a name first.');

      await playground.frameNameInput.fill('Grace');
      await playground.frameSubmitButton.click();
      await expect(playground.frameResult).toHaveText('Hello from the inner frame, Grace!');
    });
  });

  test.describe('shadow DOM', () => {
    test('greets by name inside an open shadow root', async () => {
      await expect(playground.shadowResult).toHaveText('Type a name and press Greet.');

      await playground.shadowGreetButton.click();
      await expect(playground.shadowResult).toHaveText('Type a name first.');

      await playground.shadowNameInput.fill('Linus');
      await playground.shadowGreetButton.click();
      await expect(playground.shadowResult).toHaveText('Hello, Linus!');

      await playground.shadowNameInput.fill('Margaret');
      await playground.shadowNameInput.press('Enter');
      await expect(playground.shadowResult).toHaveText('Hello, Margaret!');
    });
  });

  test.describe('drag and drop', () => {
    test('moves a card to the done column with native drag and drop', async () => {
      const card = playground.getCard(playground.todoColumn, 'Fix the flaky test');
      await expect(playground.doneColumn.getByRole('listitem')).toHaveCount(0);

      await card.dragTo(playground.doneColumn);

      await expect(playground.getCard(playground.doneColumn, 'Fix the flaky test')).toBeVisible();
      await expect(playground.todoColumn.getByRole('listitem')).toHaveText([
        'Write tests',
        'Review the pull request',
      ]);
      await expect(playground.dragResult).toHaveText('Moved “Fix the flaky test” to Done.');

      await playground.dragResetButton.click();
      await expect(playground.doneColumn.getByRole('listitem')).toHaveCount(0);
      await expect(playground.todoColumn.getByRole('listitem')).toHaveCount(3);
      await expect(playground.dragResult).toHaveText('Reset.');
    });

    test('reorders the sortable list by pointer and by keyboard', async () => {
      await expect(playground.sortableOrder).toHaveText('Alpha, Bravo, Charlie, Delta, Echo');

      await test.step('pointer drag', async () => {
        // Dropping on the middle of Delta puts Alpha after it.
        await playground
          .getSortableItem('Alpha')
          .dragTo(playground.getSortableItem('Delta'), { steps: 5 });
        await expect(playground.sortableItems).toHaveText([
          'Bravo',
          'Charlie',
          'Delta',
          'Alpha',
          'Echo',
        ]);
        await expect(playground.sortableOrder).toHaveText('Bravo, Charlie, Delta, Alpha, Echo');
        await expect(playground.dragResult).toHaveText('Moved “Alpha” to position 4.');
      });

      await test.step('Alt and an arrow key', async () => {
        await playground.getSortableItem('Echo').focus();
        await playground.getSortableItem('Echo').press('Alt+ArrowUp');
        await expect(playground.sortableOrder).toHaveText('Bravo, Charlie, Delta, Echo, Alpha');
        await expect(playground.dragResult).toHaveText('Moved “Echo” to position 4.');
        await expect(playground.getSortableItem('Echo')).toBeFocused();
      });
    });
  });

  test.describe('mouse actions', () => {
    test('opens the hover menu and reports the chosen item', async () => {
      await expect(playground.hoverMenu).toBeHidden();

      await playground.hoverTrigger.hover();
      await expect(playground.hoverMenu).toBeVisible();
      await playground.hoverMenu.getByRole('menuitem', { name: 'Settings' }).click();

      await expect(playground.mouseResult).toHaveText('Hover menu: Settings');
    });

    test('opens the custom context menu on right-click', async () => {
      await expect(playground.contextMenu).toBeHidden();
      // The page closes the menu on scroll, so scroll the box into view first and let that
      // scroll event pass; otherwise the scroll from the click itself closes the menu it opens.
      await playground.contextArea.scrollIntoViewIfNeeded();
      await expect(playground.contextArea).toBeInViewport();

      await playground.contextArea.click({ button: 'right' });
      await expect(playground.contextMenu).toBeVisible();
      await expect(playground.contextMenu.getByRole('menuitem', { name: 'Copy' })).toBeFocused();
      await playground.contextMenu.getByRole('menuitem', { name: 'Rename' }).click();

      await expect(playground.contextMenu).toBeHidden();
      await expect(playground.mouseResult).toHaveText('Right-click menu: Rename');
    });

    test('renames the file on double-click', async () => {
      await playground.renameTarget.dblclick();
      await expect(playground.renameInput).toBeVisible();
      await expect(playground.renameInput).toHaveValue('untitled-file.txt');

      await playground.renameInput.fill('report.txt');
      await playground.renameInput.press('Enter');

      await expect(playground.renameInput).toBeHidden();
      await expect(playground.mouseSection.getByText('report.txt', { exact: true })).toBeVisible();
      await expect(playground.mouseResult).toHaveText('Renamed to report.txt');
    });
  });

  test.describe('permissions', () => {
    test('shows the location when geolocation is granted', async ({ context }) => {
      await context.grantPermissions(['geolocation']);
      await context.setGeolocation({ latitude: 51.5007, longitude: -0.1246 });

      await expect(playground.locationPermission).toHaveText('Permission: granted');
      await playground.locationButton.click();
      await expect(playground.locationResult).toHaveText('Latitude 51.5007, longitude -0.1246');
    });

    test('reports a denied location when geolocation is not granted', async ({ context }) => {
      await context.clearPermissions();

      await playground.locationButton.click();
      await expect(playground.locationResult).toHaveText('Location permission denied.');
    });

    test.fixme(
      'sends a notification when notifications are granted',
      // Headless Chromium reports the permission as granted through the Permissions API, but
      // Notification.permission stays "denied", so the page says "Notifications are blocked."
      async ({ context }) => {
        await context.grantPermissions(['notifications']);

        await expect(playground.notificationPermission).toHaveText('Permission: granted');
        await playground.notificationButton.click();
        await expect(playground.notificationResult).toHaveText('Notification sent.');
      },
    );

    test('reports blocked notifications when they are not granted', async ({ context }) => {
      await context.clearPermissions();

      await playground.notificationButton.click();
      await expect(playground.notificationResult).toHaveText('Notifications are blocked.');
    });
  });

  test.describe('basic auth', () => {
    test('signs in with practice / letmein', async ({ browser, baseURL }) => {
      const context = await browser.newContext({ baseURL, httpCredentials: basicAuthCredentials });
      try {
        const page = await context.newPage();
        const response = await page.goto(playgroundPaths.basicAuth);

        expect(response?.status()).toBe(200);
        await expect(
          page.getByRole('heading', { name: 'Basic Auth worked', level: 1 }),
        ).toBeVisible();
        await expect(
          page.getByText(`You signed in as ${basicAuthCredentials.username} with HTTP Basic Auth.`),
        ).toBeVisible();
      } finally {
        await context.close();
      }
    });

    test('refuses wrong credentials and no credentials', async ({ browser, baseURL }) => {
      for (const httpCredentials of [
        { username: basicAuthCredentials.username, password: 'wrong-password' },
        undefined,
      ]) {
        const context = await browser.newContext({ baseURL, httpCredentials });
        try {
          const page = await context.newPage();
          const response = await page.goto(playgroundPaths.basicAuth);

          expect(response?.status()).toBe(401);
          expect(response?.headers()['www-authenticate']).toContain('Basic');
          await expect(
            page.getByRole('heading', { name: 'Sign in needed', level: 1 }),
          ).toBeVisible();
        } finally {
          await context.close();
        }
      }
    });
  });

  test.describe('HTTP responses', () => {
    test('follows three temporary redirects to the landing page', async ({ page }) => {
      const response = await page.request.get(playgroundPaths.redirect(3), { maxRedirects: 0 });
      expect(response.status()).toBe(302);
      expect(response.headers()['location']).toBe(playgroundPaths.redirect(2));

      await playground.redirectLink.click();
      await expect(page).toHaveURL(/\/playground\/landing\.html\?from=redirect$/);
      await expect(
        page.getByText('You got here after three temporary redirects (302).'),
      ).toBeVisible();
    });

    test('follows a permanent redirect to the landing page', async ({ page }) => {
      const response = await page.request.get(playgroundPaths.moved, { maxRedirects: 0 });
      expect(response.status()).toBe(301);
      expect(response.headers()['location']).toBe(`${playgroundPaths.landing}?from=moved`);

      await playground.movedLink.click();
      await expect(page).toHaveURL(/\/playground\/landing\.html\?from=moved$/);
      await expect(
        page.getByText('You got here through a permanent redirect (301).'),
      ).toBeVisible();
    });

    test('shows the server error page with status 500', async ({ page }) => {
      const responsePromise = page.waitForResponse((response) =>
        response.url().endsWith(playgroundPaths.status(500)),
      );
      await playground.serverErrorLink.click();
      const response = await responsePromise;

      expect(response.status()).toBe(500);
      await expect(page.getByRole('heading', { name: 'Server error', level: 1 })).toBeVisible();
      await expect(playground.statusText()).toHaveText(
        'Something went wrong on the server. This one is on purpose, so you can check how tests handle it.',
      );
    });

    test('shows an HTML not-found page with status 404', async ({ page }) => {
      const responsePromise = page.waitForResponse((response) =>
        response.url().endsWith('/playground/no-such-page'),
      );
      await playground.notFoundLink.click();
      const response = await responsePromise;

      expect(response.status()).toBe(404);
      expect(response.headers()['content-type']).toContain('text/html');
      await expect(page.getByRole('heading', { name: 'Page not found', level: 1 })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Playground' })).toBeVisible();
    });
  });

  test.describe('broken links and images', () => {
    test('finds the broken links by their response status', async ({ page }) => {
      await expect(playground.brokenLinkCandidates).toHaveCount(6);
      const broken: string[] = [];
      for (const link of await playground.brokenLinkCandidates.all()) {
        const href = await link.getAttribute('href');
        expect(href).not.toBeNull();
        const response = await page.request.get(href as string);
        if (!response.ok()) {
          broken.push(await link.innerText());
        }
      }
      expect(broken).toEqual(['Old page', 'Archived report', 'Status page']);
    });

    test('finds the broken images by their loaded size', async () => {
      await expect(playground.brokenImageCandidates).toHaveCount(4);
      const broken: string[] = [];
      for (const image of await playground.brokenImageCandidates.all()) {
        // Wait until the browser has finished trying to load each image.
        await expect(image).toHaveJSProperty('complete', true);
        const naturalWidth = await image.evaluate((img: HTMLImageElement) => img.naturalWidth);
        if (naturalWidth === 0) {
          broken.push((await image.getAttribute('alt')) ?? '');
        }
      }
      expect(broken).toEqual(['Missing picture', 'Damaged picture']);
    });
  });

  test.describe('clipboard', () => {
    test('copies the text and pastes it back from the clipboard', async ({ context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);

      await playground.copyButton.click();
      await expect(playground.clipboardResult).toHaveText('Copied “USERS-APP-2026”.');
      await expect(playground.copyButton).toHaveAccessibleName('Copied');

      await playground.pasteButton.click();
      await expect(playground.pasteTarget).toHaveValue('USERS-APP-2026');
      await expect(playground.clipboardResult).toHaveText(
        'Pasted “USERS-APP-2026” from the clipboard.',
      );
    });
  });

  test.describe('table of contents', () => {
    test('jumps to each section from its anchor link', async ({ page }) => {
      await expect(playground.tableOfContents.getByRole('link')).toHaveText(
        playgroundSections.map((section) => section.link),
      );

      // Go bottom-up so every jump has to scroll.
      for (const section of [...playgroundSections].reverse()) {
        await playground.tableOfContents.getByRole('link', { name: section.link }).click();
        await expect(page).toHaveURL(new RegExp(`${section.hash}$`));
        await expect(page.getByRole('heading', { name: section.link, level: 2 })).toBeInViewport();
      }
    });
  });
});
