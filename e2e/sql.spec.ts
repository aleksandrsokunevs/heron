import type { Page } from '@playwright/test';
import { fileUrl } from './offline.ts';
import { addBlockOf, downloadFile, expect, test } from './site.ts';
import { startFromSample } from './start.ts';

const preview = (page: Page) => page.frameLocator('iframe');

test('an SQL block runs in the preview and in the downloaded file', async ({
  page,
  site,
}, testInfo) => {
  await page.goto(site);
  await startFromSample(page);
  // The first page of the sample is only in the presentation.
  await page.getByRole('button', { name: /^2\. / }).click();
  await addBlockOf(page, 'sql');

  // The new block brings a database that works at once.
  const sql = preview(page).locator('heron-sql');
  await expect(sql.locator('.tables')).toContainText('darbinieki (id, vards, nodala, alga)');
  await sql.getByRole('button', { name: 'Izpildīt' }).click();
  await expect(sql.locator('.result tbody tr')).toHaveCount(4);
  await expect(sql.locator('.verdict')).toContainText('Vēl nav: rezultātā ir cits rindu skaits.');
  await sql.getByLabel('Vaicājums').fill('SELECT * FROM darbinieki WHERE alga > 1600');
  await sql.getByLabel('Vaicājums').press('Control+Enter');
  await expect(sql.locator('.verdict')).toHaveText('Pareizi: rezultāts sakrīt ar gaidīto.');

  // A mistake in the database is shown to the author.
  const setup = page.getByLabel('Datubāze (SQL)');
  await setup.fill('CREATE TABLE t (a); INSERT INTO x VALUES (1);');
  await expect(sql.getByRole('alert')).toContainText('Kļūda datubāzē: no such table: x');
  await setup.fill("CREATE TABLE t (a); INSERT INTO t VALUES ('x');");
  await expect(sql.getByRole('alert')).toHaveCount(0);
  await expect(sql.locator('.tables')).toContainText('t (a)');

  const download = await downloadFile(page, 'training');
  const path = testInfo.outputPath('sql.html');
  await download.saveAs(path);
  await page.goto(fileUrl(path));
  const offline = page.locator('heron-sql');
  await offline.getByLabel('Vaicājums').fill('SELECT * FROM klienti');
  await offline.getByRole('button', { name: 'Izpildīt' }).click();
  await expect(offline.locator('.error')).toContainText('no such table: klienti');
  await expect(offline.locator('.error')).toContainText('Tādas tabulas nav.');
});
