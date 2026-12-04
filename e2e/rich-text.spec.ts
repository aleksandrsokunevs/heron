import type { Page } from '@playwright/test';
import { expect, test } from './site.ts';

/** Text of the first page as the draft keeps it. */
const saved = (page: Page) =>
  page.evaluate(() => {
    window.dispatchEvent(new Event('pagehide'));
    const key = Object.keys(localStorage).find((name) => name.startsWith('heron:draft:'));
    const draft = JSON.parse(localStorage.getItem(key ?? '') ?? '{}') as {
      lesson: { pages: { blocks: { markdown?: string; latex?: string }[] }[] };
    };
    return draft.lesson.pages[0]?.blocks.map((block) => block.markdown ?? block.latex) ?? [];
  });

const preview = (page: Page) => page.frameLocator('iframe').locator('.page:not([hidden])');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test.beforeEach(async ({ page, site }) => {
  await page.goto(site);
  await button(page, 'Jauna nodarbība').click();
  await page.locator('.ProseMirror').click();
});

test('text is formatted with the toolbar and kept as Markdown', async ({ page }) => {
  await button(page, 'Apakšvirsraksts').click();
  await page.keyboard.type('Pamati');
  await page.keyboard.press('Enter');
  await button(page, 'Saraksts ar punktiem').click();
  await page.keyboard.type('viens * divi');
  await page.keyboard.press('Enter');
  await button(page, 'Treknraksts (Ctrl+B)').click();
  await page.keyboard.type('trīs');
  await expect.poll(() => saved(page)).toEqual(['# Pamati\n\n- viens \\* divi\n- **trīs**']);
  await expect(preview(page).locator('h3')).toHaveText('Pamati');
  await expect(preview(page).locator('li strong')).toHaveText('trīs');
});

test('a formula is written within the text without LaTeX', async ({ page }) => {
  await page.keyboard.type('Jauda ');
  await button(page, 'Formula tekstā').click();
  await expect(page.locator('math-field')).toBeFocused();
  await page.keyboard.type('u=K_p');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type('*e');
  await page.keyboard.press('Enter');
  await page.keyboard.type(' pieaug.');
  await expect.poll(() => saved(page)).toEqual(['Jauda $u=K_{p}\\cdot e$ pieaug.']);
  await expect(preview(page).locator('.katex')).toBeVisible();

  // Clicking the formula opens it again.
  await page.locator('.ProseMirror .math').click();
  await expect(page.locator('math-field')).toBeFocused();
  await page.keyboard.press('End');
  await page.keyboard.type('+1');
  await button(page, 'Gatavs').click();
  await expect.poll(() => saved(page)).toEqual(['Jauda $u=K_{p}\\cdot e+1$ pieaug.']);
});

test('a formula that stays empty leaves nothing behind', async ({ page }) => {
  await page.keyboard.type('Teksts');
  await button(page, 'Formula tekstā').click();
  await expect(page.locator('math-field')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.ProseMirror .math')).toHaveCount(0);
  await expect.poll(() => saved(page)).toEqual(['Teksts']);
});

test('a formula block is built with buttons or as LaTeX', async ({ page }) => {
  await page.keyboard.type('x');
  await page.locator('[data-add=formula]').click();
  await expect(page.locator('math-field')).toBeFocused();
  await page.keyboard.type('K=');
  await button(page, 'Daļa').click();
  await page.keyboard.type('1');
  await page.keyboard.press('Tab');
  await button(page, 'tau').click();
  await expect.poll(() => saved(page)).toEqual(['x', 'K=\\frac{1}{\\tau}']);

  await button(page, 'LaTeX').click();
  const source = page.locator('.block.formula textarea');
  await expect(source).toHaveValue('K=\\frac{1}{\\tau}');
  await source.fill('\\int_0^t e(s)\\,ds');
  await button(page, 'LaTeX').click();
  await expect(page.locator('math-field')).toBeVisible();
  // Looking at a formula in the other form does not rewrite it.
  await expect.poll(() => saved(page)).toEqual(['x', '\\int_0^t e(s)\\,ds']);
});

test('tables and links', async ({ page }) => {
  await button(page, 'Ievietot tabulu').click();
  await page.keyboard.type('A');
  await page.keyboard.press('Tab');
  await page.keyboard.type('B');
  await button(page, 'Dzēst šo kolonnu').click();
  await button(page, 'Pievienot rindu zem šīs').click();
  await expect(page.locator('.ProseMirror tr')).toHaveCount(4);
  await button(page, 'Dzēst visu tabulu').click();
  await page.keyboard.type('Heron');
  await page.keyboard.press('Control+a');
  await button(page, 'Saite').click();
  await page.getByLabel('Saites adrese').fill('example.com/a');
  await button(page, 'Pielikt saiti').click();
  await expect.poll(() => saved(page)).toEqual(['[Heron](https://example.com/a)']);
  // Nothing that runs a script can be a link.
  await page.keyboard.press('Control+a');
  await button(page, 'Saite').click();
  await page.getByLabel('Saites adrese').fill('javascript:alert(1)');
  await button(page, 'Pielikt saiti').click();
  await expect.poll(() => saved(page)).toEqual(['Heron']);
});

test('Markdown can be pasted as source, and the undo button works for both', async ({ page }) => {
  await button(page, 'Markdown').click();
  const source = page.locator('.block.text textarea');
  await source.fill('# Virsraksts\n\n1. viens\n2. $x^2$');
  await button(page, 'Markdown').click();
  await expect(page.locator('.ProseMirror h3')).toHaveText('Virsraksts');
  await expect(page.locator('.ProseMirror li')).toHaveCount(2);
  await expect(page.locator('.ProseMirror .katex')).toBeVisible();
  await button(page, 'Atsaukt').click();
  await expect(page.locator('.ProseMirror')).toHaveText('');
});

test('looking at the sample lesson changes nothing in it', async ({ page, site }) => {
  await page.goto(site);
  await button(page, 'Veidot savu variantu').click();
  for (const item of await page.locator('nav ol .item').all()) {
    await item.click();
    await expect(page.locator('.sourceOnly')).toHaveCount(0);
    for (const editor of await page.locator('.ProseMirror').all()) await editor.click();
  }
  await expect(button(page, 'Atsaukt')).toBeDisabled();
});
