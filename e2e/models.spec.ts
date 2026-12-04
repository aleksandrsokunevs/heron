import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { estimateOverflow } from '../packages/export/src/slide-size.ts';
import { lessonFor, slidesOf, type Lesson } from '../packages/schema/src/index.ts';
import { expect, fileUrl, test } from './offline.ts';

const PNEUMATICS = 'pneimatikas-pamati';
const file = (id: string, target = '') => fileUrl(`dist/${id}${target}.html`);
const current = (page: Page) => page.locator('.frame.current');
const visible = (page: Page) => page.locator('.page:not([hidden])');

for (const id of [PNEUMATICS, 'rc-kedes']) {
  test(`every slide of ${id} fits and the estimate is close`, async ({ page }) => {
    await page.goto(file(id, '-prezentacija'));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    const lesson = JSON.parse(readFileSync(`examples/${id}.json`, 'utf8')) as Lesson;
    const measured = await page
      .locator('heron-slide')
      .evaluateAll((slides) =>
        (slides as HTMLElementTagNameMap['heron-slide'][]).map((slide) => slide.overflow()),
      );
    for (const [index, slide] of slidesOf(lessonFor(lesson, 'presentation')).entries()) {
      const overflow = measured[index] as number;
      expect(overflow, slide.title).toBeLessThanOrEqual(10);
      if (!slide.page) continue;
      expect(Math.abs(estimateOverflow(slide.page) - overflow), slide.title).toBeLessThan(90);
    }
  });
}

test('a comparison that needs more room shrinks the slide only a little', async ({ page }) => {
  await page.goto(`${file(PNEUMATICS, '-prezentacija')}#atrums`);
  await current(page).getByRole('button', { name: 'Salīdzināt' }).click();
  await page.waitForTimeout(500);
  const zoom = await current(page)
    .locator('.blocks')
    .evaluate((blocks) => Number((blocks as HTMLElement).style.zoom));
  expect(zoom).toBeGreaterThan(0.75);
});

test('the cylinder moves as long as it says', async ({ page }) => {
  await page.goto(`${file(PNEUMATICS)}#atrums`);
  const model = visible(page).locator('heron-cylinder');
  const air = model.locator('.air');
  const width = async () => Number(await air.getAttribute('width'));
  expect(await width()).toBe(0);
  await model.getByRole('button', { name: 'Kustināt' }).click();
  await expect.poll(width).toBeGreaterThan(10);
  await page.waitForTimeout(2200);
  const end = await width();
  await page.waitForTimeout(200);
  expect(await width()).toBe(end);
});

test('the presenter runs the sequence and the class sees the same step', async ({ page }) => {
  await page.goto(`${file(PNEUMATICS, '-prezentacija')}#seciba`);
  const [presenter] = await Promise.all([
    page.context().waitForEvent('page'),
    page.keyboard.press('s'),
  ]);
  const shown = current(page).locator('heron-sequence .status');
  const model = presenter.locator('heron-sequence:visible').first();
  await model.getByLabel('b1').check();
  await model.getByRole('button', { name: 'Palaist' }).click();
  await expect(shown).toContainText('Secība stāv. 3. solim (B−) vajag signālu no b1');
  await model.getByLabel('b1').uncheck();
  await expect(shown).toContainText('3. solis: B−');
});

test('the mistake in a drawing is found with the mouse and the keyboard', async ({ page }) => {
  await page.goto(`${file(PNEUMATICS)}#kluda`);
  const model = visible(page).locator('heron-find-error');
  const picture = model.locator('.picture');
  const box = async () => (await picture.boundingBox()) ?? { width: 0, height: 0 };
  await expect
    .poll(async () => Math.round(((await box()).width / (await box()).height) * 10))
    .toBe(15);
  const { width, height } = await box();
  await picture.click({ position: { x: width * 0.2, y: height * 0.2 } });
  await expect(model.locator('.feedback')).toContainText('Šeit kļūdas nav');
  await picture.click({ position: { x: width * 0.488, y: height * 0.84 } });
  await expect(model.locator('.feedback')).toHaveText('Pareizi!');
  await expect(model.locator('.explanations')).toContainText('1. pieslēguma');

  await model.getByRole('button', { name: 'Atiestatīt' }).click();
  await picture.focus();
  // From the middle to 84 % of the height, in steps of 2 % of the width.
  for (let i = 0; i < 11; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(model.locator('.score')).toContainText('Atrasts: 1 no 1');
});

test('arrows in a drawing on a slide do not turn the slide', async ({ page }) => {
  await page.goto(`${file(PNEUMATICS, '-prezentacija')}#kluda`);
  await current(page).locator('.picture').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(current(page).locator('h2')).toHaveText('Atrodi kļūdu shēmā');
});

test('no model is wider than a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const [id, pages] of [
    [PNEUMATICS, ['speks', 'atrums', 'seciba', 'kluda']],
    ['rc-kedes', ['dalitajs', 'uzlade', 'spole', 'kluda']],
  ] as const) {
    for (const name of pages) {
      await page.goto(`${file(id)}#${name}`);
      await expect(visible(page).locator('.model')).toBeVisible();
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(width, name).toBeLessThanOrEqual(360);
    }
  }
});
