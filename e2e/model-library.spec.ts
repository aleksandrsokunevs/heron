import { EXAMPLE_MODEL } from '../packages/models/src/custom/prompt.ts';
import type { Page } from '@playwright/test';
import { fileUrl } from './offline.ts';
import { addModel, expect, test } from './site.ts';

const tank = {
  ...EXAMPLE_MODEL,
  id: 'mana-rc',
  title: 'Mana RC ķēde',
  summary: 'Pārbaudes modelis.',
};

/** Writes a model with the help of an "AI": the answer is pasted back as a chat would give it. */
async function makeModel(page: Page, site: string, file: object = tank) {
  await page.goto(`${site}models.html`);
  await page.getByRole('button', { name: 'Jauns modelis' }).click();
  const editor = page.locator('.model-editor');
  await editor.getByLabel('Kas modelim jārāda?').fill('RC ķēdes uzlāde ar laika konstanti.');
  await editor.getByRole('button', { name: 'Sagatavot uzdevumu AI' }).click();
  await expect(editor.getByLabel('Uzdevums AI')).toHaveValue(/RC ķēdes uzlāde ar laika konstanti/);
  const answer = `Lūk:\n\`\`\`json\n${JSON.stringify(file, null, 1)}\n\`\`\``;
  await editor.getByLabel('AI atbilde').fill(answer);
  await editor.getByRole('button', { name: 'Ielikt atbildi' }).click();
  return editor;
}

test('a model is made with an AI chat, checked, saved and used in a lesson', async ({
  page,
  site,
}, testInfo) => {
  const editor = await makeModel(page, site);
  await expect(editor.getByRole('status').first()).toHaveText(
    'Fails ir derīgs, un visi testi iziet (3).',
  );
  await expect(editor.locator('heron-custom [data-metric=tau] dd')).toHaveText('1 s');
  await editor.getByRole('button', { name: 'Saglabāt' }).click();
  await expect(editor.getByText('Saglabāts.')).toBeVisible();
  const mine = page.locator('section[aria-labelledby=mine]');
  await expect(mine.getByText('Mana RC ķēde')).toBeVisible();
  await expect(mine.getByLabel('Rādīt redaktorā: Mana RC ķēde')).toBeChecked();

  await page.goto(site);
  // A finished lesson, so that it can be downloaded.
  await page.getByRole('button', { name: 'Veidot savu variantu' }).first().click();
  // The first page is only a slide; this one is in the file for learners.
  await page.getByRole('button', { name: '2. Kas ir regulēšana' }).click();
  await addModel(page, 'Mana RC ķēde');
  const shown = page.frameLocator('iframe').locator('heron-custom');
  await expect(shown.locator('[data-metric=tau] dd')).toHaveText('1 s');
  await page.locator('.block.model').getByLabel('Pretestība: Sākuma vērtība').fill('20');
  await expect(shown.locator('[data-metric=tau] dd')).toHaveText('2 s');

  // The lesson keeps its own copy, so the downloaded file works without the site.
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-download=training]').click(),
  ]);
  const path = testInfo.outputPath('nodarbiba.html');
  await download.saveAs(path);
  await page.goto(fileUrl(path));
  await expect(page.locator('heron-custom [data-metric=tau] dd')).toHaveText('2 s');
});

test('a wrong file is explained and cannot be saved', async ({ page, site }) => {
  const editor = await makeModel(page, site, {
    ...tank,
    tests: [{ name: 'Nepareizi', expect: { tau: 3 } }],
  });
  await expect(editor.locator('.problems-list')).toContainText(
    'tests.0.expect.tau gaidīja tau = 3 s, bet iznāca 1 s',
  );
  await expect(editor.getByRole('button', { name: 'Saglabāt' })).toBeDisabled();
  await expect(editor.locator('heron-custom')).toContainText('Modelis nav derīgs');
  await editor.getByLabel('Fails (JSON)').fill('{ "format": ');
  await expect(editor.locator('.model-check')).toContainText('Tas nav JSON');
});

test('the editor offers only the models that the teacher has chosen', async ({ page, site }) => {
  await page.goto(`${site}models.html`);
  await page.getByLabel('Rādīt redaktorā: Pneimatikas shēmas soļi').uncheck();
  await expect
    .poll(async () => (await (await page.request.get(`${site}api/models`)).json()).choice)
    .toEqual({ hidden: ['sequence'], picked: [] });
  await page.goto(site);
  await page.getByRole('button', { name: 'Jauna nodarbība' }).click();
  await page.locator('[data-add=model]').click();
  await expect(page.getByRole('button', { name: 'Cilindra spēks un ātrums' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pneimatikas shēmas soļi' })).toHaveCount(0);
});

test('a model that needs a change of the engine can be requested', async ({ page, site }) => {
  await page.goto(`${site}models.html`);
  await page.getByRole('button', { name: 'Pieprasīt modeli' }).click();
  const form = page.locator('.model-request');
  await form.getByLabel('Kas modelim jārāda').fill('Tranzistors kā slēdzis ar LED.');
  await form.getByLabel('Ko skolēnam jāvar mainīt?').fill('Bāzes rezistoru.');
  await form.getByRole('button', { name: 'Sūtīt pieprasījumu' }).click();
  await expect(form.getByText('Paldies! Pieprasījums ir nosūtīts.')).toBeVisible();
  const [request] = (await (await page.request.get(`${site}api/feedback`)).json()) as {
    kind: string;
    page: string;
    messages: { text: string }[];
  }[];
  expect(request).toMatchObject({ kind: 'model', page: 'models' });
  expect(request?.messages[0]?.text).toContain('Kas jārāda: Tranzistors kā slēdzis ar LED.');
});

test('the bar shows where you are and leads to the other places', async ({ page, site }) => {
  await page.goto(`${site}models.html`);
  const bar = page.getByRole('navigation', { name: 'Vietne' });
  await expect(bar.getByRole('link', { name: 'Modeļi' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Modeļu bāze');
  await bar.getByRole('link', { name: 'Avoti' }).click();
  await expect(page).toHaveURL(/library\.html$/);
  await page.goto(`${site}models.html`);
  await page.getByRole('link', { name: 'Heron: uz nodarbībām' }).click();
  await expect(page.getByRole('button', { name: 'Jauna nodarbība' })).toBeVisible();
});

test('the library of models fits a phone', async ({ page, site }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await makeModel(page, site);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(wide).toBeLessThanOrEqual(375);
});
