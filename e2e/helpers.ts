import { Locator, Page, expect } from '@playwright/test';
import { deflateRawSync } from 'node:zlib';

/**
 * Builds a `#s=` share link, the same format `encodeShare()` writes: uncompressed, or
 * compressed for large documents (an uncompressed link is limited in length).
 */
export function shareHash(left: string, right: string, view: 'edit' | 'compare' = 'edit'): string {
  const json = Buffer.from(JSON.stringify({ v: 1, l: left, r: right, m: view }), 'utf8');
  return json.length > 50_000
    ? '#s=z.' + deflateRawSync(json).toString('base64url')
    : '#s=r.' + json.toString('base64url');
}

/** Opens the app with both panes filled from a share link. */
export async function openShared(
  page: Page,
  left: string,
  right: string,
  view: 'edit' | 'compare' = 'edit',
): Promise<void> {
  await page.goto('/' + shareHash(left, right, view));
  await page.getByText('Opened the shared documents').waitFor();
}

/** Opens the compare bar's "Options" panel and returns it. */
export async function openCompareOptions(page: Page): Promise<Locator> {
  await page
    .locator('.compare-bar')
    .getByRole('button', { name: /^Options/ })
    .click();
  return page.getByRole('dialog', { name: 'Compare options' });
}

/**
 * Opens the app with empty editors. A visit with nothing in the panes starts on the start screen,
 * so this takes the way past it.
 */
export async function openEmpty(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'start typing' }).click();
  await expect(leftPanel(page).locator('.monaco-editor')).toBeVisible();
}

/** Opens the files sidebar, which starts closed until there is a saved or recent file. */
export async function showFiles(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Files', exact: true }).click();
  await expect(page.getByRole('complementary', { name: 'Saved files' })).toBeVisible();
}

export const leftPanel = (page: Page) => page.locator('.left-panel');
export const rightPanel = (page: Page) => page.locator('.right-panel');

/** A pane as the stored session has it (see `paneSession()` in app.ts). */
export interface StoredPane {
  text?: string | null;
  fileId?: string | null;
}

/**
 * The session the app stored in IndexedDB, or null before the first save. Autosave runs
 * 500 ms after a change, so poll it: `await expect.poll(() => storedSession(page)…)`.
 */
export const storedSession = (
  page: Page,
): Promise<{ left?: StoredPane; right?: StoredPane } | null> =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open('json-viewer');
        open.onerror = () => resolve(null);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains('session')) return (resolve(null), db.close());
          const get = db.transaction('session').objectStore('session').get('current');
          get.onsuccess = () => (resolve(get.result ?? null), db.close());
          get.onerror = () => (resolve(null), db.close());
        };
      }),
  );

/** The snackbar's action button, such as Undo. */
export const snackAction = (page: Page, name: string) =>
  page.locator('.mat-mdc-snack-bar-container').getByRole('button', { name });

/**
 * The clipboard's text, with `\n` line endings (the Windows clipboard turns them into `\r\n`).
 * Needs `test.use({ permissions: ['clipboard-read', 'clipboard-write'] })`.
 */
export const readClipboard = async (page: Page): Promise<string> =>
  (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n');

/**
 * Contrast (WCAG) of an element's text or icon colour against what is behind it: the backgrounds
 * of the element and its ancestors, tints included, painted over each other.
 */
export const contrast = (target: Locator): Promise<number> =>
  target.evaluate((el) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    const paint = (color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
    };
    const luminance = () => {
      const data = ctx.getImageData(0, 0, 1, 1).data;
      const [r, g, b] = [0, 1, 2].map((i) => {
        const c = data[i] / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const chain: Element[] = [];
    for (let e: Element | null = el; e; e = e.parentElement) chain.unshift(e);
    paint('#fff');
    for (const e of chain) paint(getComputedStyle(e).backgroundColor);
    const back = luminance();
    paint(getComputedStyle(el).color);
    const front = luminance();
    return (Math.max(front, back) + 0.05) / (Math.min(front, back) + 0.05);
  });
