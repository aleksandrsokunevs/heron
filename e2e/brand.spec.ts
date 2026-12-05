import { readFileSync } from 'node:fs';
import type { Locator, Page } from '@playwright/test';
import { fileUrl } from './offline.ts';
import { expect, test } from './site.ts';
import { openNewLesson } from './start.ts';

const LOGO = {
  name: 'logo.svg',
  mimeType: 'image/svg+xml',
  buffer: Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="80"><circle cx="40" cy="40" r="36"/></svg>',
  ),
};

async function makeBrand(page: Page, site: string) {
  await page.goto(`${site}brand.html`);
  await page.getByLabel('Skolas nosaukums').fill('Paraugu tehnikums');
  await page.getByLabel('Izvēlēties attēlu').setInputFiles(LOGO);
  await page.getByLabel('Pamatkrāsa, kods').fill('8A1538');
  await page.getByLabel('Pamatkrāsa, kods').press('Enter');
  await page.getByLabel('Teksta fonts').selectOption('Open Sans');
  await page.getByLabel('Virsrakstu fonts').selectOption('Montserrat');
  await expect(page.getByLabel('Virsrakstu fonts')).toHaveValue('montserrat');
  await expect(page.getByText('Saglabāts.')).toBeVisible();
}

async function download(page: Page, within: Locator, name: string, path: string) {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    within.getByRole('button', { name }).click(),
  ]);
  await file.saveAs(path);
  return path;
}

test('the look of the school is in every downloaded file', async ({ page, site }, testInfo) => {
  await makeBrand(page, site);
  const preview = page.frameLocator('iframe.presentation');
  await expect(preview.locator('.frame.current .logo')).toBeVisible();

  await page.goto(site);
  const dialog = await openNewLesson(page);
  const open = { training: 'a.html', presentation: 'b.html' };
  const kinds = { training: 'Mācību fails', presentation: 'Prezentācija' };
  for (const target of ['training', 'presentation'] as const) {
    const name = `Lejupielādēt: Ievads PID regulēšanā, ${kinds[target]}`;
    const path = await download(page, dialog, name, testInfo.outputPath(open[target]));
    const lesson = await page.context().newPage();
    await lesson.goto(fileUrl(path));
    const logo = lesson.locator(target === 'training' ? 'header .logo' : '.current .logo');
    await expect(logo).toHaveAttribute('alt', 'Paraugu tehnikums');
    const heading = lesson.locator(
      target === 'training' ? '.page:not([hidden]) h2' : '.current h2',
    );
    expect(await heading.evaluate((e) => getComputedStyle(e).fontFamily)).toContain(
      'heron-heading',
    );
    // "ē" is in another part of the font than "e".
    const loaded = () =>
      lesson.evaluate(async () => {
        await document.fonts.ready;
        return ['e', 'ē'].every((text) => document.fonts.check('16px "heron-body"', text));
      });
    await expect.poll(loaded).toBe(true);
    await lesson.close();
  }
});

test('slides still fit with a logo and other fonts', async ({ page, site }) => {
  await makeBrand(page, site);
  await page.goto(`${site}preview-presentation.html?lesson=pid-ievads`);
  await expect(page.locator('heron-slide')).toHaveCount(14);
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page
    .locator('heron-slide')
    .evaluateAll((slides) =>
      slides.map((s) => (s as unknown as { overflow(): number }).overflow()),
    );
  expect(Math.max(...overflow)).toBeLessThan(25);
});

test('the brand file carries the look to another browser', async ({ page, site }, testInfo) => {
  await makeBrand(page, site);
  const path = await download(
    page,
    page.locator('body'),
    'Lejupielādēt zīmola failu',
    testInfo.outputPath('z.json'),
  );
  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Noņemt zīmolu' }).click();
  await expect(page.getByLabel('Skolas nosaukums')).toHaveValue('');
  await expect.poll(async () => (await page.request.get(`${site}api/brand`)).json()).toBeNull();

  await page.getByLabel('Atvērt zīmola failu').setInputFiles(path);
  await expect(page.getByLabel('Skolas nosaukums')).toHaveValue('Paraugu tehnikums');
  await expect(page.getByLabel('Teksta fonts')).toHaveValue('open-sans');
});

test('a font file of the school can be used, other files are explained', async ({ page, site }) => {
  await page.goto(`${site}brand.html`);
  const data = JSON.parse(
    readFileSync(new URL('../packages/site/dist/fonts/barlow.json', import.meta.url), 'utf8'),
  ) as { faces: { data: string }[] };
  const font = Buffer.from(data.faces[0]?.data.split(',')[1] ?? '', 'base64');
  const input = page.locator('#font-file-body');
  await input.setInputFiles({ name: 'Skola.woff2', mimeType: 'font/woff2', buffer: font });
  await expect(page.getByLabel('Teksta fonts')).toHaveValue('Skola');
  await input.setInputFiles({ name: 'x.docx', mimeType: 'x/x', buffer: Buffer.from('x') });
  await expect(page.locator('.message')).toContainText('"x.docx" nav WOFF2');
  await page
    .getByLabel('Izvēlēties attēlu')
    .setInputFiles({ ...LOGO, mimeType: 'text/plain', name: 'a.txt' });
  await expect(page.locator('.message')).toContainText('"a.txt" nav PNG');
});
