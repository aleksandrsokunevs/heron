import type { Page } from '@playwright/test';
import { addModel, expect, storedLessons, test } from './site.ts';
import { newBlank } from './start.ts';

const preview = (page: Page) => page.frameLocator('iframe');

test.beforeEach(async ({ page, site }) => {
  await page.goto(site);
  await newBlank(page);
  await page.getByRole('button', { name: '1. Jauna lapa' }).click();
});

test('every model can be added from the menu and is shown at once', async ({ page }) => {
  for (const [title, tag] of [
    ['2-pozīciju regulators', 'heron-on-off'],
    ['Cilindra spēks un ātrums', 'heron-cylinder'],
    ['Pneimatikas shēmas soļi', 'heron-sequence'],
    ['Oma likums un dalītāji', 'heron-resistors'],
    ['RC un RL uzlāde', 'heron-rc-rl'],
    ['Formulu kalkulators', 'heron-calculator'],
    ['Apakštīklu (CIDR) kalkulators', 'heron-cidr'],
    ['OSI iekapsulēšana', 'heron-osi'],
  ] as const) {
    await addModel(page, title);
    await expect(page.locator('.block h3').last()).toHaveText(title);
    await expect(preview(page).locator(tag)).toBeVisible();
  }
});

test('the subnet calculator follows the prefix in the form', async ({ page }) => {
  await addModel(page, 'Apakštīklu (CIDR) kalkulators');
  const model = preview(page).locator('heron-cidr');
  await expect(model.locator('dd').first()).toHaveText('192.168.10.0/26');
  await page
    .locator('.block.model')
    .getByLabel('Prefikss (tīkla bitu skaits): Sākuma vērtība')
    .fill('24');
  await expect(model.locator('dd').first()).toHaveText('192.168.10.0/24');
});

test('the encapsulation sends the text from the form', async ({ page }) => {
  await addModel(page, 'OSI iekapsulēšana');
  const model = preview(page).locator('heron-osi');
  await expect(model.locator('.status')).toContainText('"Sveiki!". Dati, 7 B.');
  await page.locator('.block.model').getByLabel('Sūtāmais teksts').fill('GET /index.html');
  await expect(model.locator('.status')).toContainText('"GET /index.html". Dati, 15 B.');
  // The editor may send the block once more after typing, which starts the model over.
  await expect(async () => {
    await model.getByRole('button', { name: 'Atiestatīt' }).press('Enter');
    // Firefox does not always deliver a click at the top of the frame.
    await model.getByRole('button', { name: 'Solis' }).press('Enter');
    await expect(model.locator('.status')).toContainText('Segments, 35 B.', { timeout: 3000 });
  }).toPass();
});

test('a choice that the learner may change can be locked', async ({ page }) => {
  await addModel(page, 'RC un RL uzlāde');
  const block = page.locator('.block.model');
  const model = preview(page).locator('heron-rc-rl');
  await block.getByLabel('Slēgums').selectOption('rl');
  await expect(model.locator('.legend')).toContainText('Strāva i, mA');
  await expect(block.getByLabel('Induktivitāte: Sākuma vērtība')).toBeVisible();
  await expect(model.getByText('Atslēdz avotu')).toBeVisible();
  await block.locator('.choice').getByLabel('Nemainīgs').check();
  await expect(model.getByText('Atslēdz avotu')).toBeHidden();
});

test('a wrong sequence is explained while it is typed', async ({ page }) => {
  await addModel(page, 'Pneimatikas shēmas soļi');
  const steps = page.getByLabel('Soļu secība');
  await steps.fill('');
  await steps.pressSequentially('a+ b+ a-');
  await expect(page.locator('.problems')).toContainText(
    'cilindrs B secības beigās nav atgriezies sākuma stāvoklī',
  );
  await steps.pressSequentially(' b-');
  await expect(preview(page).locator('heron-sequence .plot')).toContainText('3. A−');
  await page.getByLabel('Sākumā bojātie gala slēdži').fill('b1');
  await expect(preview(page).locator('heron-sequence').getByLabel('b1')).toBeChecked();
});

test('a formula with own variables is calculated with units', async ({ page }) => {
  await addModel(page, 'Formulu kalkulators');
  const block = page.locator('.block.model');
  await block.getByRole('textbox', { name: /^Formula/ }).fill('U^2 / R');
  await expect(page.locator('.problems')).toContainText('formulā ir "U", bet tāda mainīgā nav');
  await block.getByLabel('Rezultāta apzīmējums').fill('P');
  await block.getByLabel('Rezultāta nosaukums').fill('Jauda');
  await block.getByLabel('Vienība', { exact: true }).fill('W');
  const row = (index: number) => block.locator('tbody tr').nth(index);
  for (const [index, values] of [
    ['U', 'Spriegums', 'V', '12', '1', '24'],
    ['R', 'Pretestība', 'kΩ', '2', '1', '10'],
  ].entries()) {
    for (const [cell, value] of values.entries()) {
      await row(index).locator('input').nth(cell).fill(value);
    }
  }
  const result = preview(page).locator('heron-calculator [data-metric=result] dd');
  await expect(result).toHaveText('0,072 W');
  await block.getByLabel('Vienība', { exact: true }).fill('mW');
  await expect(result).toHaveText('72 mW');
  await block.getByLabel('Vienība', { exact: true }).fill('N');
  await expect(page.locator('.problems')).toContainText('neatbilst vienībai "N"');
});

test('a mistake is marked in an uploaded drawing', async ({ page, site }) => {
  await addModel(page, 'Atrodi kļūdu shēmā');
  const block = page.locator('.block.model');
  await block.getByRole('button', { name: 'Izvēlēties attēlu' }).click();
  const drawing =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><rect x="290" y="90" width="20" height="20"/></svg>';
  await page.getByLabel('Augšupielādēt jaunu').setInputFiles({
    name: 'Shēma.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(drawing),
  });
  const image = block.locator('.spots');
  await expect
    .poll(async () => Math.round((await image.boundingBox())?.height ?? 0))
    .toBeGreaterThan(50);
  const { width, height } = (await image.boundingBox()) as { width: number; height: number };
  await image.click({ position: { x: width * 0.75, y: height * 0.5 } });
  await block.getByLabel('Kas nav pareizi un kā jābūt').fill('Te jābūt slēdzim.');
  await block.getByLabel('1. kļūda: Rādiuss, %').fill('8');

  const model = preview(page).locator('heron-find-error');
  // The drawing is loaded and keeps its shape. (toHaveJSProperty in a frame crashes this Firefox.)
  await expect
    .poll(async () => {
      const box = await model.locator('.picture').boundingBox();
      return box && Math.round((box.width / box.height) * 10);
    })
    .toBe(20);
  // The model starts anew when the last change arrives in the preview.
  await expect(async () => {
    await model.getByRole('button', { name: 'Rādīt atbildi' }).click({ timeout: 1000 });
    await expect(model.locator('.explanations')).toHaveText('Te jābūt slēdzim.', { timeout: 1000 });
  }).toPass();

  await expect
    .poll(async () => JSON.stringify(await storedLessons(page, site)))
    .toContain('"radius":8');
  const [lesson] = await storedLessons(page, site);
  const added = lesson?.pages[0]?.blocks.at(-1);
  expect(added).toMatchObject({
    model: 'find-error',
    config: { alt: 'Shēma', spots: [{ radius: 8 }] },
  });
  expect(JSON.stringify(added)).toContain('source:');
});
