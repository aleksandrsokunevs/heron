import type { Page } from '@playwright/test';
import { readFileSync, statSync } from 'node:fs';
import { docx, epub, pdf, png, pptx, SVG, xlsx } from './files.ts';
import { fileUrl } from './offline.ts';
import { expect, storedLessons, test } from './site.ts';

type File = { name: string; content: Buffer | string };

const upload = (page: Page, ...files: File[]) =>
  page.getByLabel('Pievienot failus').setInputFiles(
    files.map(({ name, content }) => ({
      name,
      mimeType: 'application/octet-stream',
      buffer: Buffer.from(content),
    })),
  );
const show = (page: Page) => page.locator('heron-source-preview');
const list = (page: Page) => page.locator('nav li');
const saved = (page: Page) => expect(page.locator('.facts')).toContainText('Saglabāts');

test('every format has a preview, and nothing inside a file can run', async ({ page, site }) => {
  await page.goto(`${site}library.html`);
  await upload(page, { name: 'Shēma.svg', content: SVG });
  await expect(show(page).getByRole('img', { name: 'Shēma' })).toBeVisible();

  await upload(page, { name: 'uzdevums.docx', content: docx() });
  await expect(show(page).getByText('Darba uzdevums')).toBeVisible();
  await expect(show(page).getByText('saite')).not.toHaveAttribute('href');

  await upload(page, { name: 'dati.xlsx', content: xlsx() });
  await expect(show(page).getByRole('cell')).toHaveText(['Kp', '1,5']);
  await show(page).getByRole('button', { name: 'Otra' }).click();
  await expect(show(page).getByRole('cell')).toHaveText(['Cita lapa']);

  await upload(page, { name: 'dati.csv', content: 'laiks;vērtība\n0;1,5' });
  await expect(show(page).getByRole('cell')).toHaveText(['laiks', 'vērtība', '0', '1,5']);

  await upload(page, { name: 'slaidi.pptx', content: pptx() });
  await expect(show(page).getByRole('article')).toContainText(['Pirmais', 'Otrais']);
  await expect(show(page).locator('article img')).toHaveCount(1);

  await upload(page, { name: 'gramata.epub', content: epub() });
  const book = show(page).frameLocator('iframe');
  await expect(book.getByRole('heading', { name: 'Spiediens' })).toHaveCSS(
    'color',
    'rgb(200, 0, 0)',
  );
  await expect(book.getByRole('img', { name: 'Manometrs' })).toHaveAttribute('src', /^data:/);
  await show(page).getByRole('combobox', { name: 'Nodaļa' }).selectOption('Vārsti');
  await expect(book.getByRole('heading', { name: 'Vārsti' })).toBeVisible();

  await upload(page, { name: 'lasi.md', content: '**Svarīgi** <script>alert(1)</script>' });
  await expect(show(page).locator('strong')).toHaveText('Svarīgi');
  await upload(page, { name: 'bojāts.docx', content: 'PK nav arhīvs' });
  await expect(show(page).getByText('Šo failu nevar parādīt')).toBeVisible();
  await expect(list(page)).toHaveCount(8);
});

test('a PDF is given to the viewer of the browser', async ({ page, site }) => {
  await page.goto(`${site}library.html`);
  const answer = page.waitForResponse((response) => response.url().endsWith('/file'));
  await upload(page, { name: 'standarts.pdf', content: pdf() });
  const { 'content-type': type, 'content-disposition': shown } = (await answer).headers();
  expect([type, shown?.split(';')[0]]).toEqual(['application/pdf', 'inline']);
  await expect(show(page).locator('iframe')).toBeVisible();
});

test('notes, tags and rights are kept, and sources are found by them', async ({ page, site }) => {
  await page.goto(`${site}library.html`);
  await upload(
    page,
    { name: 'a.txt', content: 'viens' },
    { name: 'b.txt', content: 'divi' },
    { name: 'kopija.txt', content: 'viens' },
  );
  await expect(page.getByRole('status').first()).toContainText('"kopija.txt" glabātuvē jau ir: a');
  await list(page).filter({ hasText: 'b' }).click();
  await page.getByLabel('Jauna birka').fill('pneimatika');
  await page.keyboard.press('Enter');
  await page.keyboard.type('ISO 1219,');
  await page.locator('aside .ProseMirror').click();
  await page.keyboard.type('Izmantot 3. nodarbībā, ');
  await page.keyboard.press('Control+b');
  await page.keyboard.type('shēma');
  await page.getByLabel('Autors').fill('Anna Ozola');
  await page.getByLabel('Saite uz oriģinālu').fill('nav adrese');
  await expect(page.getByText('Adresei jāsākas')).toBeVisible();
  await saved(page);

  await page.reload();
  await expect(page.locator('.tag')).toHaveText([/pneimatika/, /ISO 1219/]);
  await expect(page.locator('aside .ProseMirror strong')).toHaveText('shēma');
  await expect(page.getByLabel('Autors')).toHaveValue('Anna Ozola');
  await expect(page.getByLabel('Saite uz oriģinālu')).toHaveValue('');

  await page.getByRole('searchbox').fill('shema ozola');
  await expect(list(page)).toHaveCount(1);
  await page.getByRole('searchbox').fill('');
  await page.getByRole('combobox', { name: 'Birka', exact: true }).selectOption('pneimatika');
  await expect(list(page)).toHaveCount(1);

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Dzēst', exact: true }).click();
  await expect(list(page)).toHaveCount(0);
  await page.reload();
  await expect(list(page)).toHaveCount(1);
});

test('a refused file is explained and the others are added', async ({ page, site }) => {
  await page.goto(`${site}library.html`);
  await upload(page, { name: 'vecs.doc', content: 'x' }, { name: 'a.txt', content: 'a' });
  await expect(page.locator('.status.bad')).toContainText('vecs.doc: Šāda veida failu');
  await expect(list(page)).toHaveCount(1);
});

test('links can be kept too', async ({ page, site }) => {
  await page.goto(`${site}library.html`);
  page.once('dialog', (dialog) => dialog.accept('https://www.festo.com/lv/'));
  await page.getByRole('button', { name: 'Pievienot saiti' }).click();
  await expect(show(page).getByRole('link', { name: 'Atvērt saiti' })).toHaveAttribute(
    'href',
    'https://www.festo.com/lv/',
  );
});

test('an image goes from the library into both files and the source file', async ({
  page,
  site,
}, testInfo) => {
  await page.goto(site);
  await page.getByRole('button', { name: 'Jauna nodarbība' }).click();
  await page.locator('.block.text .ProseMirror').click();
  await page.keyboard.type('Teksts.');
  await page.locator('[data-add=image]').click();
  await page.getByRole('button', { name: 'Izvēlēties attēlu' }).click();
  // A photo of a phone has far more pixels than a slide.
  const photo = png(2600, 1300);
  expect(photo.length).toBeGreaterThan(5_000_000);
  await page
    .getByLabel('Augšupielādēt jaunu')
    .setInputFiles({ name: 'Cilindrs.png', mimeType: 'image/png', buffer: photo });
  await expect(page.getByLabel('Apraksts')).toHaveValue('Cilindrs');
  await page.getByLabel('Autors un licence').fill('Foto: A. Ozola');
  await page.getByRole('button', { name: 'Par nodarbību', exact: true }).click();
  await page.getByLabel('Autori').fill('Anna');
  await page.getByLabel('Tiesību īpašnieks').fill('Skola');
  await page.getByLabel('Mērķis').fill('Pazīt cilindru.');
  await page.getByText('Ar attēlu').click();
  const preview = page.frameLocator('iframe');
  await expect(preview.locator('.frame.current .picture .ball')).toBeVisible();
  await page.getByRole('button', { name: 'Izvēlēties attēlu' }).click();
  await page.locator('dialog li button').click();
  await expect(preview.locator('.frame.current .picture img')).toBeVisible();

  await page.getByRole('button', { name: '1. Jauna lapa' }).click();
  await page.getByText('Attēls pa labi').click();
  await expect(preview.locator('.frame.current .halves img')).toBeVisible();

  const paths: Record<string, string> = {};
  for (const target of ['training', 'presentation', 'source']) {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator(`[data-download=${target}]`).click(),
    ]);
    paths[target] = testInfo.outputPath(download.suggestedFilename());
    await download.saveAs(paths[target]);
    // Firefox has no smaller lossy format for a canvas than WebP either.
    expect(statSync(paths[target]).size).toBeLessThan(3_500_000);
  }
  await page.goto(fileUrl(paths['training'] ?? ''));
  const image = page.getByRole('img', { name: 'Cilindrs' });
  await expect(image).toHaveJSProperty('naturalWidth', 1920);
  await expect(page.locator('figcaption')).toHaveText('Foto: A. Ozola');
  await page.goto(fileUrl(paths['presentation'] ?? ''));
  await expect(page.locator('.frame.current .picture img')).toHaveJSProperty('naturalWidth', 1920);

  // On another computer the images of the source file go into the library there.
  expect(readFileSync(paths['source'] ?? '', 'utf8')).toContain('data:image/webp');
  await page.goto(site);
  await page.getByLabel('Atvērt avota failu').setInputFiles(paths['source'] ?? '');
  await page.getByRole('button', { name: '1. Jauna lapa' }).click();
  await expect(page.locator('.image-field img')).toHaveJSProperty('naturalWidth', 1920);
  const draft = JSON.stringify(await storedLessons(page, site));
  expect(draft).toContain('source:');
  expect(draft.length).toBeLessThan(20_000);
});
