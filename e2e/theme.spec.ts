import { Locator, expect, test } from '@playwright/test';
import { leftPanel, openShared } from './helpers';

/** Contrast (WCAG) of an element's text or icon colour against the first opaque background behind it. */
const contrast = (target: Locator): Promise<number> =>
  target.evaluate((el) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    const rgba = (color: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      return ctx.getImageData(0, 0, 1, 1).data;
    };
    const luminance = (data: Uint8ClampedArray) => {
      const [r, g, b] = [0, 1, 2].map((i) => {
        const c = data[i] / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    let behind: Element | null = el;
    while (behind && rgba(getComputedStyle(behind).backgroundColor)[3] < 255)
      behind = behind.parentElement;
    const back = luminance(rgba(getComputedStyle(behind ?? document.body).backgroundColor));
    const front = luminance(rgba(getComputedStyle(el).color));
    return (Math.max(front, back) + 0.05) / (Math.min(front, back) + 0.05);
  });

for (const system of ['light', 'dark'] as const) {
  const other = system === 'light' ? 'dark' : 'light';

  test.describe(`on a ${system} system`, () => {
    test.use({ colorScheme: system });

    test(`starts ${system}, and Material follows a switch to ${other}`, async ({ page }) => {
      await openShared(page, '{"a":1}', '{}');
      const app = page.locator('.app-container');
      const root = page.locator('html');
      const paste = leftPanel(page).getByRole('button', { name: 'Paste' });
      await expect(root).toHaveCSS('color-scheme', system);
      await expect(app).toHaveClass(system === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/);

      await page.locator('.theme-toggle').click();

      await expect(root).toHaveCSS('color-scheme', other);
      await expect(app).toHaveClass(other === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/);
      // Polled: Material fades the colour over.
      await expect.poll(() => contrast(paste)).toBeGreaterThan(4.5);

      // Menus are drawn in an overlay outside the app, and must follow as well.
      await page.getByRole('button', { name: 'Share' }).click();
      const item = page.getByRole('menuitem', { name: 'Copy share link' });
      await expect.poll(() => contrast(item)).toBeGreaterThan(4.5);
      await expect(item).toHaveCSS('color-scheme', other);

      // The choice is kept over the system theme.
      await page.reload();
      await expect(root).toHaveCSS('color-scheme', other);
    });
  });
}
