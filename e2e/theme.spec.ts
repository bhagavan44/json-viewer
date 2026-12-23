import { Locator, expect, test } from '@playwright/test';
import { contrast, leftPanel, openShared } from './helpers';

for (const system of ['light', 'dark'] as const) {
  const other = system === 'light' ? 'dark' : 'light';

  test.describe(`on a ${system} system`, () => {
    test.use({ colorScheme: system });

    test(`starts ${system}, and Material follows a switch to ${other}`, async ({ page }) => {
      await openShared(page, '{"a":1}', '{}');
      const app = page.locator('.app-container');
      const root = page.locator('html');
      const button = leftPanel(page).getByRole('button', { name: 'More actions' });
      await expect(root).toHaveCSS('color-scheme', system);
      await expect(app).toHaveClass(system === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/);

      await page.locator('.theme-toggle').click();

      await expect(root).toHaveCSS('color-scheme', other);
      await expect(app).toHaveClass(other === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/);
      // Polled: Material fades the colour over.
      await expect.poll(() => contrast(button)).toBeGreaterThan(4.5);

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

for (const theme of ['light', 'dark'] as const) {
  test(`colours the editor like the tree, also after leaving the ${theme} theme`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await openShared(page, '{"order":"A-1","qty":2,"paid":true,"tags":[[]]}', '{}');
    const left = leftPanel(page);
    const colour = (target: Locator) => target.evaluate((el) => getComputedStyle(el).color);
    const background = (target: Locator) =>
      target.evaluate((el) => getComputedStyle(el).backgroundColor);
    /** The colour of the editor's token with exactly this text. */
    const token = (text: RegExp) =>
      colour(left.locator('.view-lines span > span').filter({ hasText: text }).first());

    for (const round of ['first', 'switched']) {
      if (round === 'switched') await page.locator('.theme-toggle').click();
      await left.getByRole('button', { name: 'Tree view' }).click();
      const tree = {
        key: await colour(left.locator('.node-key').filter({ hasText: 'order' })),
        string: await colour(left.locator('.node-value.type-string')),
        number: await colour(left.locator('.node-value.type-number')),
        boolean: await colour(left.locator('.node-value.type-boolean')),
        bracket: await colour(left.locator('.bracket').first()),
      };
      await left.getByRole('button', { name: 'Editor view' }).click();
      await expect
        .poll(async () => ({
          key: await token(/^"order"$/),
          string: await token(/^"A-1"$/),
          number: await token(/^2$/),
          boolean: await token(/^true$/),
          bracket: await token(/^\{$/),
        }))
        .toEqual(tree);
      expect(await background(left.locator('.monaco-editor-background').first())).toBe(
        await background(left),
      );
    }
  });
}
