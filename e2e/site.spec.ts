import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { fileUrl } from './offline.ts';
import { addBlockOf, addModel, downloadFile, expect, test } from './site.ts';
import { newBlank, openNewLesson, startFromSample } from './start.ts';
import { expectNoSidewaysScroll, WIDTHS } from './fit.ts';

const preview = (page: Page) => page.frameLocator('iframe');

async function newLesson(page: Page, site: string) {
  await page.goto(site);
  await newBlank(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Jauna nodarbība');
}

test('the dialog for a new lesson opens both files of a sample', async ({ page, site }) => {
  await page.goto(site);
  const dialog = await openNewLesson(page);
  await expect(dialog.getByRole('heading', { level: 3 })).toContainText([
    'Paraugi',
    'Ievads PID regulēšanā',
  ]);
  const [training] = await Promise.all([
    page.waitForEvent('popup'),
    dialog.getByRole('link', { name: 'Atvērt: Ievads PID regulēšanā, Mācību fails' }).click(),
  ]);
  await expect(training.locator('heron-training h1')).toHaveText('Ievads PID regulēšanā');
  const [slides] = await Promise.all([
    page.waitForEvent('popup'),
    dialog.getByRole('link', { name: 'Atvērt: Ievads PID regulēšanā, Prezentācija' }).click(),
  ]);
  await expect(slides.locator('.frame.current heron-slide h2')).toBeVisible();

  // Esc closes the dialog and gives the focus back.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Jauna nodarbība' })).toBeFocused();
});

test('a lesson can be written, previewed, reloaded and downloaded', async ({ page, site }) => {
  await newLesson(page, site);
  await page.getByRole('button', { name: 'Gatavs' }).click();
  const ready = page.getByRole('dialog', { name: 'Nodarbība gatava?' });
  await expect(ready.getByRole('button', { name: 'Lejupielādēt: Mācību fails' })).toBeDisabled();
  await expect(ready.getByRole('button', { name: 'Lejupielādēt: Avota fails' })).toBeEnabled();
  await ready.getByRole('button', { name: 'Par nodarbību, Autori: nedrīkst būt tukšs' }).click();
  await expect(ready).toBeHidden();
  await expect(page.getByLabel('Autori')).toBeVisible();

  await page.getByLabel('Nosaukums', { exact: true }).fill('Pneimatikas pamati');
  await page.getByLabel('Autori').pressSequentially('Anna Ozola, Jānis Bērziņš');
  await page.getByLabel('Tiesību īpašnieks').fill('Skola');
  await expect(page.getByLabel('Faila nosaukums')).toHaveValue('pneimatikas-pamati');

  await page.getByRole('button', { name: '1. Jauna lapa' }).click();
  await page.getByLabel('Nosaukums', { exact: true }).fill('Spiediens');
  await page.locator('.block.text .ProseMirror').click();
  await page.keyboard.type('Spiediens ir ');
  await page.keyboard.press('Control+b');
  await page.keyboard.type('spēks');
  await page.keyboard.press('Control+b');
  await page.keyboard.type(' uz laukumu.');
  await expect(preview(page).locator('strong')).toHaveText('spēks');

  await addBlockOf(page, 'quiz');
  await page.keyboard.type('Kurā vienībā mēra spiedienu?');
  await page.getByLabel('A variants').fill('N');
  await page.getByLabel('B variants').fill('Pa');
  await page.getByLabel('B ir pareizā atbilde').check();
  await page.getByLabel('Skaidrojums pēc atbildes').fill('1 Pa = 1 N/m².');
  await addModel(page);
  await addBlockOf(page, 'teacherNote');
  await page.keyboard.type('SLEPENS');
  await expect(preview(page).locator('heron-pid-step')).toBeVisible();

  await page.reload();
  await expect(page.locator('.block')).toHaveCount(4);

  const files: Record<string, string> = {};
  for (const target of ['training', 'presentation', 'source'] as const) {
    const download = await downloadFile(page, target);
    files[download.suggestedFilename()] = await download.path();
  }
  expect(Object.keys(files)).toEqual([
    'pneimatikas-pamati.html',
    'pneimatikas-pamati-prezentacija.html',
    'pneimatikas-pamati.json',
  ]);
  const training = files['pneimatikas-pamati.html'] ?? '';
  expect(readFileSync(training, 'utf8')).not.toContain('SLEPENS');
  expect(readFileSync(files['pneimatikas-pamati-prezentacija.html'] ?? '', 'utf8')).toContain(
    'SLEPENS',
  );

  // The source file can be opened again.
  await page.goto(site);
  await page.getByLabel('Atvērt avota failu').setInputFiles(files['pneimatikas-pamati.json'] ?? '');
  await expect(page.locator('.block')).toHaveCount(4);
});

test('the downloaded file works without the site', async ({ page, site }, testInfo) => {
  await page.goto(site);
  await startFromSample(page);
  const download = await downloadFile(page, 'training');
  const path = testInfo.outputPath('nodarbiba.html');
  await download.saveAs(path);
  await page.goto(fileUrl(path));
  await expect(page.locator('heron-training h1')).toHaveText('Ievads PID regulēšanā');
});

test('pages can be added, copied, moved, deleted and all of it undone', async ({ page, site }) => {
  await newLesson(page, site);
  const titles = page.locator('nav ol .item');
  const title = page.getByLabel('Nosaukums', { exact: true });
  const undo = page.getByRole('button', { name: 'Atsaukt' });
  await title.fill('Pirmā');
  await page.getByRole('button', { name: 'Pievienot lapu' }).click();
  await title.fill('Otrā');
  await page.getByRole('button', { name: 'Dublēt lapu' }).click();
  await expect(titles).toContainText(['Pirmā', 'Otrā', 'Otrā']);
  await page.getByRole('button', { name: 'Dzēst lapu' }).click();
  await page.getByRole('button', { name: 'Pārvietot lapu augstāk' }).click();
  await expect(titles).toContainText(['Otrā', 'Pirmā']);
  await undo.click();
  await undo.click();
  await expect(titles).toHaveCount(3);
  while (await undo.isEnabled()) await undo.click();
  await expect(titles).toHaveText([/Jauna lapa/]);
});

test('model values reach the preview while typing', async ({ page, site }) => {
  await newLesson(page, site);
  await addModel(page);
  const kp = page.getByLabel('Proporcionālais koeficients: Sākuma vērtība');
  await kp.pressSequentially('1.05');
  await expect(kp).toHaveValue('1.05');
  const slider = preview(page).locator('heron-pid-step input[type=number]').first();
  await expect(slider).toHaveValue('1.05');
  await kp.fill('20');
  await expect(page.locator('.problems')).toContainText('Kp: sākuma vērtība 20 ir ārpus');
  await page.getByLabel('Proporcionālais koeficients: Slīdnis līdz').fill('25');
  await expect(slider).toHaveValue('20');
});

test('the preview follows the open page and its target without taking the focus', async ({
  page,
  site,
}) => {
  await page.goto(site);
  await startFromSample(page);
  // The first page is a slide only, so the presentation opens by itself.
  await expect(page.locator('[data-preview=presentation]')).toHaveAttribute('aria-pressed', 'true');
  const item = page.locator('nav ol .item').nth(4);
  await item.click();
  await expect(preview(page).locator('.frame.current h2')).toContainText('P regulators un');
  await page.locator('[data-preview=training]').click();
  await expect(preview(page).locator('.page:not([hidden]) h2')).toContainText('P regulators un');
  await page.locator('nav ol .item').nth(6).click();
  await expect(preview(page).locator('.page:not([hidden]) h2')).toContainText('I daļa');
  await page.keyboard.press('Tab');
  await expect(page.locator('iframe')).not.toBeFocused();
});

test('a draft opens in a full window with a presenter window', async ({ page, site }) => {
  await page.goto(site);
  await startFromSample(page);
  const [show] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Atvērt pilnā logā' }).click(),
  ]);
  await expect(show.locator('.count')).toHaveText('2 / 14');
  const [presenter] = await Promise.all([show.waitForEvent('popup'), show.keyboard.press('s')]);
  await expect(presenter.locator('.notes')).toContainText('Laiks');
  await show.keyboard.press('ArrowRight');
  await expect(presenter.locator('.notes')).toContainText('pirkstiem');
});

test('drafts can be deleted and wrong files are explained', async ({ page, site }) => {
  await newLesson(page, site);
  await page.goto(site);
  await expect(page.locator('.drafts li')).toHaveCount(1);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Dzēst melnrakstu' }).click();
  await expect(page.locator('.drafts li')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);

  const open = (name: string, text: string) =>
    page
      .getByLabel('Atvērt avota failu')
      .setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });
  await open('x.json', 'nav json');
  await expect(page.locator('.errors')).toContainText('nav Heron avota fails');
  await open('y.json', '{"title": 5}');
  await expect(page.locator('.errors')).toContainText('title: jābūt tekstam');
});

test('a new person sees the samples and a model, and after a draft only drafts', async ({
  page,
  site,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(site);
  const first = page.getByRole('heading', { name: 'Sāc ar pirmo nodarbību' });
  await expect(first).toBeVisible();
  // The next step is seen without scrolling.
  const start = page.getByRole('button', { name: 'Sākt no šī' }).first();
  await expect(start).toBeInViewport();
  await expect(page.locator('main heron-pid-step')).toBeVisible();
  await page.getByRole('button', { name: 'Sākt ar tukšu lapu' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Jauna nodarbība');

  await page.goto(site);
  await expect(page.locator('.drafts li')).toHaveCount(1);
  await expect(first).toHaveCount(0);
  await expect(page.locator('main heron-pid-step')).toHaveCount(0);
  await expect(page.locator('main .sample')).toHaveCount(0);
});

test('the newest drafts are on top and many can be searched', async ({ page, site }) => {
  await newLesson(page, site);
  await page.goto(site);
  await expect(page.locator('.drafts li')).toHaveCount(1);
  await expect(page.getByRole('searchbox', { name: 'Meklēt melnrakstos' })).toHaveCount(0);
  // The drafts are above the samples.
  const headings = page.locator('main h2');
  await expect(headings.first()).toHaveText('Mani melnraksti');

  await page.evaluate(async () => {
    const [draft] = (await (await fetch('api/drafts')).json()) as [{ lesson: object }];
    const { id: owner } = (await (await fetch('api/me')).json()) as { id: string };
    const titles = ['Pneimatika', 'Spiediena regulēšana', 'Releji', 'Sensori', 'Motori'];
    for (const [i, title] of [...titles, 'Diodes', 'Tranzistori', 'Ķēdes'].entries()) {
      const lesson = { ...draft.lesson, title };
      await fetch(`api/drafts/00112233aabbcc${String(i).padStart(2, '0')}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ owner, version: 0, lesson }),
      });
    }
  });
  await page.reload();
  const rows = page.locator('.drafts a');
  await expect(rows).toHaveCount(9);
  await expect(rows.first()).toHaveText('Ķēdes');

  const search = page.getByRole('searchbox', { name: 'Meklēt melnrakstos' });
  await search.fill('kedes');
  await expect(rows).toHaveText(['Ķēdes']);
  await search.fill('regul');
  await expect(rows).toHaveText(['Spiediena regulēšana']);
  await search.fill('nav tāda');
  await expect(page.getByText('Neviena melnraksta nosaukumā nav "nav tāda".')).toBeVisible();
  await search.fill('');

  // The whole row opens the draft, not only its title.
  const row = page.locator('.drafts li').filter({ hasText: 'Releji' });
  await row.scrollIntoViewIfNeeded();
  const box = await row.boundingBox();
  if (!box) throw new Error('no row');
  await page.mouse.click(box.x + box.width * 0.7, box.y + box.height / 2);
  await expect(page).toHaveURL(/edit\.html\?draft=00112233aabbcc02$/);
});

test('the dialog "Gatavs" works with the keyboard', async ({ page, site }) => {
  await newLesson(page, site);
  const ready = page.getByRole('button', { name: 'Gatavs' });
  await ready.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Nodarbība gatava?' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(ready).toBeFocused();
});

test('a block is added between others with the menu and the keyboard', async ({ page, site }) => {
  await newLesson(page, site);
  await addBlockOf(page, 'quiz');
  const titles = page.locator('.block > header h3');
  await expect(titles).toHaveText(['Teksts', 'Jautājums']);
  await page.getByRole('button', { name: 'Pievienot bloku pēc: Teksts' }).focus();
  await page.keyboard.press('Enter');
  const search = page.getByRole('searchbox', { name: 'Meklēt bloku vai modeli' });
  await expect(search).toBeFocused();
  await page.keyboard.type('formul');
  await expect(page.locator('heron-block-menu .choices button')).toHaveCount(3);
  await page.keyboard.press('Enter');
  await expect(titles).toHaveText(['Teksts', 'Formula', 'Jautājums']);
  await expect(page.locator('heron-block-menu')).toHaveCount(0);

  const add = page.getByRole('button', { name: '+ Pievienot bloku' });
  await add.click();
  await page.keyboard.type('nekas tāds');
  await expect(page.getByText('Nekas neatbilst meklētajam.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('heron-block-menu')).toHaveCount(0);
  // Home and End go to the ends of the list; leaving it with Tab closes it.
  await add.click();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('End');
  await expect(page.getByRole('link', { name: 'Pārvaldīt modeļus…' })).toBeFocused();
  await page.keyboard.press('Home');
  await expect(page.getByRole('searchbox', { name: 'Meklēt bloku vai modeli' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('heron-block-menu')).toHaveCount(0);
  await expect(add).toBeFocused();
});

test('the preview can be hidden or made wider, and stays so', async ({ page, site }) => {
  await newLesson(page, site);
  const toggle = page.locator('.editor-bar').getByRole('button', { name: 'Priekšskatījums' });
  const aside = page.getByRole('complementary', { name: 'Priekšskatījums' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  const before = (await page.locator('.form').boundingBox())?.width ?? 0;
  await toggle.click();
  await expect(aside).toBeHidden();
  expect((await page.locator('.form').boundingBox())?.width).toBeGreaterThan(before);
  await page.reload();
  await expect(aside).toBeHidden();
  await toggle.click();
  await aside.getByRole('button', { name: 'Platāk' }).click();
  expect((await page.locator('.form').boundingBox())?.width).toBeLessThan(before);
  await expect(page.frameLocator('iframe').locator('body')).toBeVisible();
});

test('on a laptop the preview starts hidden', async ({ page, site }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await newLesson(page, site);
  await expect(page.getByRole('complementary', { name: 'Priekšskatījums' })).toBeHidden();
});

test('nothing overflows sideways from 1024 px up', async ({ page, site }) => {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 768 });
    await page.goto(site);
    await expectNoSidewaysScroll(page, `first visit ${width}`);
    await openNewLesson(page);
    await expectNoSidewaysScroll(page, `new lesson ${width}`);
    await page.keyboard.press('Escape');
  }
  await startFromSample(page);
  await page.locator('nav ol .item').nth(2).click();
  const preview = page.getByRole('button', { name: 'Priekšskatījums' });
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 768 });
    for (const shown of [false, true]) {
      if ((await preview.getAttribute('aria-pressed')) !== String(shown)) await preview.click();
      await expectNoSidewaysScroll(page, `editor ${width}, preview ${shown}`);
    }
    await page.getByRole('button', { name: 'Gatavs' }).click();
    await expect(page.getByRole('dialog', { name: 'Nodarbība gatava?' })).toBeInViewport();
    await expectNoSidewaysScroll(page, `ready ${width}`);
    await page.keyboard.press('Escape');
  }
  await page.goto(site);
  await expectNoSidewaysScroll(page, 'drafts');
});
