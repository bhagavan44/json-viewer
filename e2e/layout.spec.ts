import { Locator, Page, expect, test } from '@playwright/test';
import { leftPanel, openShared, rightPanel } from './helpers';

const LEFT = '{"name":"first","items":[1,2]}';
const RIGHT = '{"name":"second"}';

/** The element is wholly inside the window, not scrolled or pushed off it. */
async function expectOnScreen(page: Page, target: Locator): Promise<void> {
  const box = (await target.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
}

/**
 * The icons on the page that draw nothing: the icon font is a subset (`public/fonts`), and a name
 * missing from it has no glyph.
 */
const blankIcons = (page: Page) =>
  page.evaluate(async () => {
    await document.fonts.load('24px "Material Icons"');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 48;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.font = '24px "Material Icons"';
    ctx.textBaseline = 'top';
    const names = [...document.querySelectorAll('mat-icon')].map((i) => i.textContent!.trim());
    return [...new Set(names)].filter((name) => {
      ctx.clearRect(0, 0, 48, 48);
      ctx.fillText(name, 4, 4);
      return name && !ctx.getImageData(0, 0, 48, 48).data.some((channel) => channel);
    });
  });

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('keeps the name and view switch on screen, with the actions under More', async ({
    page,
  }) => {
    await openShared(page, LEFT, RIGHT);
    const left = leftPanel(page);

    const name = left.locator('.panel-name');
    expect((await name.boundingBox())!.width).toBeGreaterThan(60);
    await expectOnScreen(page, name);
    for (const view of ['Editor view', 'Tree view', 'Table view'])
      await expectOnScreen(page, left.getByRole('button', { name: view }));

    await expect(left.getByRole('button', { name: 'Format' })).toBeHidden();
    await left.getByRole('button', { name: 'More actions' }).click();
    expect(await blankIcons(page)).toEqual([]);
    await page.getByRole('menuitem', { name: 'Format' }).click();
    await expect(page.getByText('JSON formatted')).toBeVisible();
  });

  test('shows one pane at a time', async ({ page }) => {
    await openShared(page, LEFT, RIGHT);
    await expect(leftPanel(page)).toBeVisible();
    await expect(rightPanel(page)).toBeHidden();

    const shown = page.getByRole('group', { name: 'Pane shown' });
    await shown.getByRole('button', { name: 'Right' }).click();
    await expect(rightPanel(page)).toBeVisible();
    await expect(leftPanel(page)).toBeHidden();
    await expect(rightPanel(page).locator('.view-lines')).toContainText('second');
    // The pane takes the whole height below the switch.
    expect((await rightPanel(page).boundingBox())!.height).toBeGreaterThan(600);
  });
});

test('puts the actions under More when a pane is too narrow for them', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openShared(page, LEFT, RIGHT);
  const left = leftPanel(page);

  await expect(left.getByRole('button', { name: 'More actions' })).toBeVisible();
  await expect(left.getByRole('button', { name: 'Format' })).toBeHidden();
  expect((await left.locator('.panel-name').boundingBox())!.width).toBeGreaterThan(60);

  await page.setViewportSize({ width: 1600, height: 900 });
  await expect(left.getByRole('button', { name: 'Format' })).toBeVisible();
  await expect(left.getByRole('button', { name: 'More actions' })).toBeHidden();
  await expect(page.getByRole('group', { name: 'Pane shown' })).toBeHidden();
});

test('draws every icon in Compare', async ({ page }) => {
  await openShared(page, LEFT, RIGHT, 'compare');
  await expect(page.locator('.compare-bar .stepper')).toBeVisible();
  expect(await blankIcons(page)).toEqual([]);
});
