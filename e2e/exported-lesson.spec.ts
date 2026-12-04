import { expect, test as base, type Page } from '@playwright/test';
import { readFileSync, statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const FILE = 'dist/pid-ievads.html';
const URL = pathToFileURL(FILE).href;

/** Every test runs offline and fails on any console error, page error or network request. */
const test = base.extend<{ noNetwork: undefined }>({
  noNetwork: [
    async ({ context, page }, use) => {
      const problems: string[] = [];
      await context.setOffline(true);
      page.on('console', (m) => {
        if (m.type() === 'error' || m.type() === 'warning') problems.push(`console: ${m.text()}`);
      });
      page.on('pageerror', (error) => problems.push(`page: ${error.message}`));
      page.on('request', (request) => {
        if (!/^(file|data|blob):/.test(request.url())) problems.push(`request: ${request.url()}`);
      });
      await use(undefined);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

const heading = (page: Page) => page.locator('.page:not([hidden]) h2');
const model = (page: Page) => page.locator('.page:not([hidden]) heron-pid-step');
const metric = (page: Page, name: string) =>
  model(page).locator(`[data-metric=${name}] dd`).first();

test('is one file smaller than 1 MB without external references', () => {
  expect(statSync(FILE).size).toBeLessThan(1_000_000);
  const html = readFileSync(FILE, 'utf8');
  expect(html).not.toMatch(/<(script|img|link|iframe)[^>]+(src|href)=["']?(https?:)?\/\//i);
});

test('opens from file:// with metadata in the footer', async ({ page }) => {
  await page.goto(URL);
  await expect(page).toHaveTitle('Ievads PID regulēšanā');
  await expect(heading(page)).toHaveText('Kas ir regulēšana');
  const footer = page.locator('footer');
  await expect(footer).toContainText('Autori: Aleksandrs Okuņevs');
  await expect(footer).toContainText('Tiesību īpašnieks: Aleksandrs Okuņevs');
  await expect(footer).toContainText('Licence: CC-BY-SA-4.0');
  await expect(footer).toContainText('Izcelsme: Heron paraugs');
  await expect(footer).toContainText('Izveidots ar Heron');
});

test('formulas use the embedded KaTeX fonts', async ({ page }) => {
  await page.goto(`${URL}#p-regulators`);
  await expect(page.locator('.page:not([hidden]) .katex')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const loaded = await page.evaluate(() =>
    [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family),
  );
  expect(loaded.join()).toContain('KaTeX_Math');
});

test('moving the Kp slider by keyboard redraws the curve and the metrics', async ({ page }) => {
  await page.goto(`${URL}#p-regulators`);
  await expect(metric(page, 'error')).toHaveText('0,5');
  const curve = model(page).locator('.plot path.y');
  const before = await curve.getAttribute('d');

  const slider = model(page).getByRole('slider', { name: 'Proporcionālais koeficients' });
  await expect(slider).toHaveAttribute('max', '10');
  await slider.focus();
  for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowRight');
  await expect(slider).toHaveValue('4');
  await expect(metric(page, 'error')).toHaveText('0,2');
  expect(await curve.getAttribute('d')).not.toBe(before);

  await model(page).getByRole('button', { name: 'Atiestatīt' }).click();
  await expect(metric(page, 'error')).toHaveText('0,5');
});

test('a slider change is drawn in less than 50 ms', async ({ page }) => {
  await page.goto(`${URL}#aizkave`);
  const median = await model(page).evaluate(async (element) => {
    const root = element.shadowRoot as ShadowRoot;
    const slider = root.querySelector('input[type=range]') as HTMLInputElement;
    const times: number[] = [];
    for (let i = 0; i < 21; i++) {
      const start = performance.now();
      slider.value = String(1 + i / 10);
      slider.dispatchEvent(new Event('input'));
      await (element as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
      root.querySelector('.plot')?.getBoundingClientRect();
      times.push(performance.now() - start);
    }
    return times.sort((a, b) => a - b)[10] as number;
  });
  expect(median).toBeLessThan(50);
});

test('locked parameters have no controls', async ({ page }) => {
  await page.goto(`${URL}#p-regulators`);
  await expect(model(page).getByRole('slider')).toHaveCount(1);
  await expect(model(page).getByRole('spinbutton')).toHaveCount(1);
  await expect(model(page).locator('.fixed')).toContainText('Ki');
});

test('answers and page progress survive a reload', async ({ page }) => {
  await page.goto(URL);
  await page.getByRole('radio', { name: '15 °C', exact: true }).check();
  await page.getByRole('button', { name: 'Pārbaudīt' }).click();
  await expect(page.getByText('Pareizi!')).toBeVisible();
  await page.getByRole('button', { name: 'Nākamā' }).click();
  await expect(heading(page)).toHaveText('Objekts ar inerci');

  await page.reload();
  await expect(heading(page)).toHaveText('Objekts ar inerci');
  await expect(page.getByText('Pabeigtas lapas: 1 no 6')).toBeVisible();
  await page.getByRole('link', { name: 'Kas ir regulēšana' }).click();
  await expect(page.getByText('Pareizi!')).toBeVisible();
  // Once checked, the accessible name also includes the ✓ mark.
  await expect(page.getByRole('radio', { name: /^15 °C/ })).toBeChecked();
});

test('progress can be exported and imported', async ({ page }) => {
  await page.goto(URL);
  await page.getByRole('radio', { name: '15 °C', exact: true }).check();
  await page.getByRole('button', { name: 'Pārbaudīt' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Eksportēt manu progresu' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('pid-ievads-progress.json');
  const buffer = readFileSync(await file.path());

  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByText('Pareizas atbildes: 0 no 8')).toBeVisible();
  const upload = (content: Buffer) =>
    page
      .locator('input[type=file]')
      .setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: content });
  await upload(Buffer.from('{}'));
  await expect(page.getByText('Šajā failā nav šīs nodarbības progresa.')).toBeVisible();
  await upload(buffer);
  await expect(page.getByText('Pareizas atbildes: 1 no 8')).toBeVisible();
});

test('presentation mode turns pages with arrows and hides teacher notes', async ({ page }) => {
  await page.goto(URL);
  await page.keyboard.press('p');
  await expect(page.locator('.sidebar')).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await expect(heading(page)).toHaveText('Objekts ar inerci');
  await page.keyboard.press('ArrowLeft');
  await expect(heading(page)).toHaveText('Kas ir regulēšana');
  await expect(page.locator('.note')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.sidebar')).toBeVisible();
});

test('#presenter shows teacher notes and keeps the mode between pages', async ({ page }) => {
  await page.goto(`${URL}#presenter`);
  await expect(page.locator('.page:not([hidden]) .note')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/#presenter\/objekts-ar-inerci$/);
  await expect(page.locator('.page:not([hidden]) .note')).toBeVisible();
});

test('nothing overflows sideways on a phone, laptop or projector', async ({ page }) => {
  for (const [width, height] of [
    [360, 740],
    [1280, 720],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const id of ['kas-ir-regulesana', 'p-regulators', 'i-dala', 'aizkave']) {
      for (const prefix of ['', 'presenter/']) {
        await page.goto(`${URL}#${prefix}${id}`);
        await page.reload();
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, `${prefix}${id} at ${width}px`).toBeLessThanOrEqual(0);
      }
    }
  }
});

test('printing shows every page with charts but without controls', async ({ page }) => {
  await page.goto(URL);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.page h2')).toHaveCount(6);
  for (const title of await page.locator('.page h2').all()) await expect(title).toBeVisible();
  for (const chart of await page.locator('heron-pid-step .plot').all()) {
    await expect(chart).toBeVisible();
  }
  await expect(page.locator('heron-pid-step .controls').first()).toBeHidden();
  await expect(page.locator('.sidebar')).toBeHidden();
});
