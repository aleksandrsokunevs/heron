import type { Page } from '@playwright/test';
import { readFileSync, statSync } from 'node:fs';
import { estimateOverflow } from '../packages/export/src/slide-size.ts';
import { lessonFor, slidesOf, type Lesson } from '../packages/schema/src/index.ts';
import { expect, fileUrl, PRESENTATION, test } from './offline.ts';

const URL = fileUrl(PRESENTATION);
const lesson = lessonFor(
  JSON.parse(readFileSync('examples/pid-ievads.json', 'utf8')) as Lesson,
  'presentation',
);
const SLIDES = slidesOf(lesson);
const TOTAL = SLIDES.length;

const current = (page: Page) => page.locator('.frame.current');
const count = (page: Page) => page.locator('.bar .count');
const kp = (page: Page) => page.getByRole('slider', { name: 'Proporcionālais koeficients' });

async function openPresenter(page: Page): Promise<Page> {
  const [presenter] = await Promise.all([
    page.context().waitForEvent('page'),
    page.keyboard.press('s'),
  ]);
  await expect(presenter.locator('.desk')).toBeVisible();
  return presenter;
}

test('is one file smaller than 1 MB with the same rights on every slide', async ({ page }) => {
  expect(statSync(PRESENTATION).size).toBeLessThan(1_000_000);
  expect(readFileSync(PRESENTATION, 'utf8')).not.toContain('heron-training');
  // Lessons are checked before export; the schema would add 100 KB to every file.
  expect(readFileSync(PRESENTATION, 'utf8')).not.toContain('ZodError');
  await page.goto(URL);
  await expect(page.locator('.rights')).toHaveCount(TOTAL);
  for (const text of [
    'Autori: Aleksandrs',
    'Tiesību īpašnieks:',
    'CC-BY-SA-4.0',
    'Heron paraugs',
  ]) {
    await expect(current(page).locator('.rights')).toContainText(text);
  }
});

test('starts with the title and the goals of the lesson', async ({ page }) => {
  await page.goto(URL);
  await expect(current(page).locator('h2')).toHaveText(lesson.title);
  await expect(current(page).locator('.goal li')).toHaveCount(2);
  await page.goto(`${URL}#kas-ir-regulesana`);
  await expect(count(page)).toHaveText(`3 / ${TOTAL}`);
});

test('the slide is 16:9 and fills the window', async ({ page }) => {
  for (const [width, height] of [
    [1920, 1080],
    [1366, 768],
    [1024, 768],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(URL);
    const box = await current(page).locator('.slide').boundingBox();
    if (!box) throw new Error('No slide');
    expect(box.width / box.height).toBeCloseTo(16 / 9, 2);
    expect(Math.max(box.width / width, box.height / height)).toBeCloseTo(1, 2);
  }
});

test('every slide fits and the estimate of the exporter is close', async ({ page }) => {
  await page.goto(URL);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const measured = await page
    .locator('heron-slide')
    .evaluateAll((slides) =>
      (slides as HTMLElementTagNameMap['heron-slide'][]).map((slide) => slide.overflow()),
    );
  measured.forEach((overflow, index) => {
    const slide = SLIDES[index];
    if (!slide) throw new Error('Unknown slide');
    expect(overflow, slide.title).toBeLessThanOrEqual(10);
    if (!slide.page) return;
    expect(Math.abs(estimateOverflow(slide.page) - overflow), slide.title).toBeLessThan(90);
  });
});

test('keys walk through the slides and the last one is remembered', async ({ page }) => {
  await page.goto(URL);
  for (const [index, key] of ['ArrowRight', ' ', 'PageDown'].entries()) {
    await page.keyboard.press(key);
    await expect(count(page)).toHaveText(`${index + 2} / ${TOTAL}`);
  }
  await page.keyboard.press('PageUp');
  await expect(count(page)).toHaveText(`3 / ${TOTAL}`);
  await page.goto('about:blank');
  await page.goto(URL);
  await expect(count(page)).toHaveText(`3 / ${TOTAL}`);
});

test('a clicker turns slides even after a slider was used', async ({ page }) => {
  await page.goto(`${URL}#p-regulators`);
  const slider = current(page).locator(kp(page));
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(slider).toHaveValue('1.1');
  await page.keyboard.press('PageDown');
  await expect(current(page).locator('h2')).toHaveText('I daļa novērš kļūdu');
});

test('the class sees the answer only after "Rādīt atbildi"', async ({ page }) => {
  await page.goto(`${URL}#kas-ir-regulesana`);
  const quiz = current(page).locator('.class-quiz');
  const explanation = quiz.getByText('Kļūda ir pozitīva');
  await expect(quiz.locator('li')).toHaveCount(3);
  await expect(explanation).toBeHidden();
  await expect(quiz.locator('.correct')).toHaveCount(0);
  const before = await quiz.boundingBox();
  await quiz.getByRole('button', { name: 'Rādīt atbildi' }).click();
  await expect(explanation).toBeVisible();
  await expect(quiz.locator('.correct')).toContainText('15 °C');
  expect(await quiz.boundingBox()).toEqual(before);
  await page.reload();
  await expect(explanation).toBeHidden();
});

test('black screen, overview and choosing a slide', async ({ page }) => {
  await page.goto(URL);
  await page.keyboard.press('b');
  await expect(page.locator('.black')).toBeVisible();
  await page.keyboard.press('b');
  await expect(page.locator('.black')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.choose')).toHaveCount(TOTAL);
  await page.getByRole('button', { name: /^7\. slaids/ }).click();
  await expect(count(page)).toHaveText(`7 / ${TOTAL}`);
});

test('the presenter window follows slides, models and answers in both directions', async ({
  page,
}) => {
  await page.goto(`${URL}#p-regulators`);
  await expect(page.locator('.notes')).toHaveCount(0);
  const presenter = await openPresenter(page);
  await expect(presenter.locator('.notes')).toContainText('Kp = 4 dod 0,2');
  await expect(presenter.locator('aside heron-slide h2')).toHaveText('I daļa novērš kļūdu');
  await expect(presenter.getByRole('timer')).toHaveText(/^00:\d\d$/);

  const here = current(page).locator(kp(page));
  const there = presenter.locator('.now').locator(kp(presenter));
  await here.fill('4');
  await expect(there).toHaveValue('4');
  await there.fill('9');
  await expect(here).toHaveValue('9');
  await expect(current(page).locator('[data-metric=error] dd').first()).toHaveText('0,1');

  await presenter.getByRole('button', { name: 'Atslēgt parametrus' }).click();
  await expect(current(page).getByRole('slider')).toHaveCount(10);
  await presenter.getByRole('button', { name: 'Slēgt parametrus' }).click();
  await expect(current(page).getByRole('slider')).toHaveCount(1);

  await presenter.keyboard.press('PageDown');
  await expect(current(page).locator('h2')).toHaveText('I daļa novērš kļūdu');
  await page.keyboard.press('PageDown');
  await expect(presenter.locator('.count')).toHaveText(`8. slaids no ${TOTAL}`);
  await presenter.keyboard.press('b');
  await expect(page.locator('.black')).toBeVisible();

  // Reloading the slides must not lose what the class was looking at.
  await page.reload();
  await expect(page.locator('.black')).toBeVisible();
  await page.keyboard.press('b');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(here).toHaveValue('9');
});

test('prints one or four slides per page', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'PDF output exists only in Chromium');
  await page.goto(URL);
  const pages = async () => {
    const pdf = await page.pdf({ preferCSSPageSize: true });
    return pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length;
  };
  expect(await pages()).toBe(TOTAL);
  await page.locator('heron-presentation').evaluate((e) => e.classList.add('print-4'));
  expect(await pages()).toBe(Math.ceil(TOTAL / 4));
});
