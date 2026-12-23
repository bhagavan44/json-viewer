import { Page, expect, test } from '@playwright/test';
import { leftPanel, openShared, rightPanel, showFiles } from './helpers';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

const start = (page: Page) => page.locator('app-start-screen');
const sidebar = (page: Page) => page.getByRole('complementary', { name: 'Saved files' });
const panes = (page: Page) => page.locator('.panel');

async function dropFile(page: Page, section: string, name: string, text: string): Promise<void> {
  const data = await page.evaluateHandle(
    ([fileName, content]) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([content], fileName, { type: 'application/json' }));
      return transfer;
    },
    [name, text],
  );
  const target = page.getByRole('region', { name: section });
  await target.dispatchEvent('dragover', { dataTransfer: data });
  await target.dispatchEvent('drop', { dataTransfer: data });
}

test('offers ways in instead of blank editors, with the sidebar closed', async ({ page }) => {
  await page.goto('/');
  await expect(start(page)).toContainText('Your documents stay in this browser.');
  await expect(panes(page)).toHaveCount(0);
  await expect(sidebar(page)).toBeHidden();
  for (const name of ['Paste', 'Open file', 'Try a sample', 'Add document'])
    await expect(start(page).getByRole('button', { name })).toBeVisible();
});

test('pastes into the left pane, from the button or the keyboard', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.clipboard.writeText('{"from":"button"}'));
  await start(page).getByRole('button', { name: 'Paste' }).click();
  await expect(leftPanel(page).locator('.view-lines')).toContainText('button');

  // Clearing both panes brings the start screen back.
  await leftPanel(page).getByRole('button', { name: 'Clear' }).click();
  await expect(start(page)).toBeVisible();

  await page.evaluate(() => navigator.clipboard.writeText('{"from":"keyboard"}'));
  await page.keyboard.press('ControlOrMeta+v');
  await expect(leftPanel(page).locator('.view-lines')).toContainText('keyboard');
});

test('opens a file into either side', async ({ page }) => {
  await page.goto('/');
  const chooser = page.waitForEvent('filechooser');
  await start(page).getByRole('button', { name: 'Add document' }).click();
  await (
    await chooser
  ).setFiles({ name: 'schema.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(rightPanel(page).locator('.panel-name')).toHaveText('schema.json');
});

test('takes a file dropped on either half', async ({ page }) => {
  await page.goto('/');
  await dropFile(page, 'Second document', 'second.json', '{"n":2}');
  await expect(rightPanel(page).locator('.panel-name')).toHaveText('second.json');
});

test('loads a sample in both panes, ready to compare', async ({ page }) => {
  await page.goto('/');
  await start(page).getByRole('button', { name: 'Try a sample' }).click();
  await expect(leftPanel(page).locator('.panel-name')).toHaveText('Sample order');
  await expect(rightPanel(page).locator('.panel-name')).toHaveText('Sample order, updated');
  await page.getByRole('button', { name: 'Compare' }).click();
  await expect(page.locator('.compare-bar .stat.chg')).toBeVisible();
});

test('gives empty editors with the cursor ready, and keeps them while typing', async ({ page }) => {
  await page.goto('/');
  await start(page).getByRole('button', { name: 'start typing' }).click();
  await expect(leftPanel(page).locator('.monaco-editor')).toBeVisible();
  await expect(leftPanel(page).getByRole('textbox', { name: 'Editor content' })).toBeFocused();
  await page.keyboard.type('[1');
  await expect(leftPanel(page).locator('.view-lines')).toContainText('[1');

  // Deleting everything by hand does not pull the editor away.
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await expect(leftPanel(page).locator('.status-badge')).toContainText('Empty');
  await expect(start(page)).toHaveCount(0);
});

test('opens the sidebar on a visit that has recent files', async ({ page }) => {
  await openShared(page, '{"a":1}', '{}');
  await expect(sidebar(page)).toBeHidden();
  await showFiles(page);
  await page.reload();
  await expect(sidebar(page)).toBeVisible();
});

for (const width of [1440, 1024, 390]) {
  test(`fits the start screen at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await expect(start(page)).toBeVisible();
    expect(await start(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(
      0,
    );
  });
}
