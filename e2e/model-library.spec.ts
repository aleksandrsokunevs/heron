import { EXAMPLE_MODEL } from '../packages/models/src/custom/prompt.ts';
import type { Page } from '@playwright/test';
import { fileUrl } from './offline.ts';
import { addModel, downloadFile, expect, openBlockMenu, test } from './site.ts';
import { newBlank, startFromSample } from './start.ts';
import { expectNoSidewaysScroll, WIDTHS } from './fit.ts';

const tank = {
  ...EXAMPLE_MODEL,
  id: 'mana-rc',
  title: 'Mana RC ķēde',
  summary: 'Pārbaudes modelis.',
};

/** Writes a model with the help of an "AI": the answer is pasted back as a chat would give it. */
async function makeModel(page: Page, site: string, file: object = tank) {
  await page.goto(`${site}models.html`);
  await page.getByRole('button', { name: 'Jauns modelis' }).first().click();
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
  // The editor has its own address, so a reload opens the same model.
  await expect(page).toHaveURL(/models\.html#(?!jauns)[\w-]+$/);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mana RC ķēde');
  await page.getByRole('link', { name: '‹ Modeļi' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Modeļu bāze');
  await expect(page).toHaveURL(/models\.html$/);
  // Own models come before the built-in ones.
  await expect(page.locator('main h2')).toHaveText(['Mani modeļi', 'Iebūvētie modeļi']);
  const mine = page.locator('section[aria-labelledby=mine]');
  await expect(mine.getByText('Mana RC ķēde')).toBeVisible();
  await expect(mine.getByLabel('Rādīt redaktorā: Mana RC ķēde')).toBeChecked();

  await page.goto(site);
  // A finished lesson, so that it can be downloaded.
  await startFromSample(page);
  // The first page is only a slide; this one is in the file for learners.
  await page.getByRole('button', { name: '2. Kas ir regulēšana' }).click();
  await addModel(page, 'Mana RC ķēde');
  const shown = page.frameLocator('iframe').locator('heron-custom');
  await expect(shown.locator('[data-metric=tau] dd')).toHaveText('1 s');
  await page.locator('.block.model').getByLabel('Pretestība: Sākuma vērtība').fill('20');
  await expect(shown.locator('[data-metric=tau] dd')).toHaveText('2 s');

  // The lesson keeps its own copy, so the downloaded file works without the site.
  const download = await downloadFile(page, 'training');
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
  await newBlank(page);
  const menu = await openBlockMenu(page);
  await expect(menu.getByText('Cilindra spēks un ātrums', { exact: true })).toBeVisible();
  await expect(menu.getByText('Pneimatikas shēmas soļi', { exact: true })).toHaveCount(0);
});

test('a model that needs a change of the engine can be requested', async ({ page, site }) => {
  await page.goto(`${site}models.html`);
  await page.getByRole('button', { name: 'Pieprasīt modeli' }).click();
  const form = page.getByRole('dialog', { name: 'Pieprasīt modeli' });
  await form.getByLabel('Kas modelim jārāda').fill('Tranzistors kā slēdzis ar LED.');
  await form.getByLabel('Ko skolēnam jāvar mainīt?').fill('Bāzes rezistoru.');
  await form.getByRole('button', { name: 'Sūtīt pieprasījumu' }).click();
  await expect(form.getByText('Paldies! Pieprasījums ir nosūtīts.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(form).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Pieprasīt modeli' })).toBeFocused();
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

test('the library of models fits from 1024 px up', async ({ page, site }) => {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 768 });
    await makeModel(page, site);
    await expectNoSidewaysScroll(page, `editor ${width}`);
    await page.getByRole('link', { name: '‹ Modeļi' }).click();
    await expectNoSidewaysScroll(page, `list ${width}`);
    await page.getByRole('button', { name: 'Pieprasīt modeli' }).click();
    await expect(page.getByRole('dialog', { name: 'Pieprasīt modeli' })).toBeInViewport();
    await expectNoSidewaysScroll(page, `request ${width}`);
  }
});

test('many models can be searched', async ({ page, site }) => {
  const titles = ['Ūdens tvertne', 'Spiediena krišana', 'Sūknis', 'Vārsts', 'Motors'];
  for (const [i, title] of [
    ...titles,
    'Ventilators',
    'Krāsns',
    'Siltummainis',
    'Lifts',
  ].entries()) {
    const response = await page.request.post(`${site}api/models`, {
      data: { file: { ...tank, id: `m-${i}`, title } },
    });
    expect(response.ok()).toBe(true);
  }
  await page.goto(`${site}models.html`);
  const names = page.locator('section[aria-labelledby=mine] strong');
  await expect(names).toHaveCount(9);
  const search = page.getByRole('searchbox', { name: 'Meklēt modeļos' });
  await search.fill('udens');
  await expect(names).toHaveText(['Ūdens tvertne']);
  await search.fill('nekas');
  await expect(page.getByText('Nekas neatbilst meklētajam.')).toBeVisible();
});
