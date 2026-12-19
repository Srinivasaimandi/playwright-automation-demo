import { readFile } from 'node:fs/promises';
import type { Download, Page } from '@playwright/test';

/** Reads a finished download as UTF-8 text. */
export async function readDownload(download: Download) {
  return readFile(await download.path(), 'utf8');
}

/** Clicks a control and returns the download it starts, with the file's text. */
export async function downloadFrom(page: Page, click: () => Promise<void>) {
  const [download] = await Promise.all([page.waitForEvent('download'), click()]);
  return { download, text: await readDownload(download) };
}
