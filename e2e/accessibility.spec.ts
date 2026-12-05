import type { Page } from '@playwright/test';
import { expectAccessible } from './audit.ts';
import { addBlockOf, expect, test } from './site.ts';
import { newBlank, openNewLesson } from './start.ts';

/** Every page and dialog of the site, as a teacher meets them. */
async function visitAll(page: Page, site: string, mode: string) {
  await page.goto(site);
  await expect(page.getByRole('button', { name: 'Sākt no šī' }).first()).toBeVisible();
  await expectAccessible(page, `${mode}: first visit`);
  await openNewLesson(page);
  await expectAccessible(page, `${mode}: new lesson`);
  await page.keyboard.press('Escape');

  await newBlank(page);
  await addBlockOf(page, 'quiz');
  await expectAccessible(page, `${mode}: editor`);
  await page.getByRole('button', { name: 'Pievienot bloku pēc: Teksts' }).click();
  await expectAccessible(page, `${mode}: block menu`);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Gatavs' }).click();
  await expectAccessible(page, `${mode}: ready`);
  await page.keyboard.press('Escape');

  await page.goto(site);
  await expect(page.locator('.drafts li')).toHaveCount(1);
  await expectAccessible(page, `${mode}: drafts`);

  await page.goto(`${site}models.html`);
  await expect(page.getByRole('heading', { name: 'Iebūvētie modeļi' })).toBeVisible();
  await expectAccessible(page, `${mode}: models`);
  await page.getByRole('button', { name: 'Pieprasīt modeli' }).click();
  await expectAccessible(page, `${mode}: request`);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Jauns modelis' }).first().click();
  await expect(page.locator('heron-custom')).toBeVisible();
  await expectAccessible(page, `${mode}: model editor`);

  for (const path of ['library.html', 'feedback.html', 'account.html', 'brand.html']) {
    await page.goto(site + path);
    await expect(page.locator('h1')).toBeVisible();
    await expectAccessible(page, `${mode}: ${path}`);
  }
}

test('every page can be read and named, in the Heron look', async ({ page, site }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await visitAll(page, site, 'Heron');
});

test('every page can be read and named with the look of a school', async ({ page, site }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${site}brand.html`);
  await page.getByLabel('Skolas nosaukums').fill('Paraugu tehnikums');
  // A light colour: Heron has to darken it for text.
  await page.getByLabel('Pamatkrāsa, kods').fill('E8A33D');
  await page.getByLabel('Pamatkrāsa, kods').press('Enter');
  await expect(page.getByText('Saglabāts.')).toBeVisible();
  await visitAll(page, site, 'school');
});

test('the bar works with the keyboard', async ({ page, site }) => {
  await page.goto(`${site}models.html`);
  const bar = page.getByRole('navigation', { name: 'Vietne' });
  await page.getByRole('link', { name: 'Heron: uz nodarbībām' }).focus();
  await page.keyboard.press('Tab');
  await expect(bar.getByRole('link', { name: 'Nodarbības' })).toBeFocused();
  await page.keyboard.press('Tab');
  const models = bar.getByRole('link', { name: 'Modeļi' });
  await expect(models).toBeFocused();
  await expect(models).toHaveAttribute('aria-current', 'page');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/library\.html$/);
});

test('the "+" between blocks shows itself to the keyboard', async ({ page, site }) => {
  await page.goto(site);
  await newBlank(page);
  await addBlockOf(page, 'quiz');
  const plus = page.getByRole('button', { name: 'Pievienot bloku pēc: Teksts' });
  const opacity = () => plus.evaluate((e) => getComputedStyle(e).opacity);
  await page.mouse.move(0, 0);
  expect(await opacity()).toBe('0');
  await plus.focus();
  await expect.poll(opacity).toBe('1');
});
