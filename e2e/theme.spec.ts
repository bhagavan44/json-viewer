import { expect, test } from '@playwright/test';
import { contrast, leftPanel, openShared } from './helpers';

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
