import type { Locator, Page } from '@playwright/test';
import { fileUrl } from './offline.ts';
import { addBlockOf, downloadFile, expect, test } from './site.ts';
import { startFromSample } from './start.ts';

const preview = (page: Page) => page.frameLocator('iframe');

async function run(block: Locator, program: string) {
  await block.getByLabel('Programma (JavaScript)').fill(program);
  await block.getByRole('button', { name: 'Palaist' }).click();
  await expect(block.getByRole('button', { name: 'Palaist' })).toBeEnabled();
}

test('a program runs apart from the lesson, in the preview and in the downloaded file', async ({
  page,
  site,
}, testInfo) => {
  await page.goto(site);
  await startFromSample(page);
  // The first page of the sample is only in the presentation.
  await page.getByRole('button', { name: /^2\. / }).click();
  await addBlockOf(page, 'code');

  const code = preview(page).locator('heron-code');
  await code.getByRole('button', { name: 'Palaist' }).click();
  await expect(code.getByLabel('Izvade')).toHaveText('0');
  await expect(code.locator('.verdict')).toHaveText('Vēl nav: 1. rindā gaidīts "55", bet ir "0".');
  await run(code, 'let summa = 0;\nfor (let i = 1; i <= 10; i++) summa += i;\nconsole.log(summa);');
  await expect(code.locator('.verdict')).toHaveText('Pareizi: izvade sakrīt ar gaidīto.');

  // An endless loop is stopped, and the page goes on working.
  await run(code, 'while (true) {}');
  await expect(code.locator('.error')).toContainText('ilgāk par 2 s un tika apturēta');
  await run(code, 'console.log("a");\nconsole.log(b);');
  await expect(code.getByLabel('Izvade')).toHaveText('a');
  await expect(code.locator('.error')).toContainText('Kļūda 2. rindā:');
  await expect(code.locator('.error')).toContainText('b is not defined');
  await run(code, 'console.log(typeof fetch, typeof XMLHttpRequest, typeof localStorage);');
  await expect(code.getByLabel('Izvade')).toHaveText('undefined undefined undefined');

  const download = await downloadFile(page, 'training');
  const path = testInfo.outputPath('kods.html');
  await download.saveAs(path);
  await page.goto(fileUrl(path));
  const offline = page.locator('heron-code');
  await run(offline, 'console.log([1, 2].map((x) => x * 2));');
  await expect(offline.getByLabel('Izvade')).toHaveText('[2, 4]');
  await run(offline, 'console.log(1');
  await expect(offline.locator('.error')).toContainText('SyntaxError');
  await expect(offline.locator('.error')).toContainText('Pārbaudi iekavas');
});
