import { expect, type Page } from '@playwright/test';

/** Opens the dialog "Jauna nodarbība" on the lessons page. */
export async function openNewLesson(page: Page) {
  await page.getByRole('button', { name: 'Jauna nodarbība', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Jauna nodarbība', exact: true });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Starts an empty lesson from the lessons page. */
export async function newBlank(page: Page) {
  const dialog = await openNewLesson(page);
  await dialog.getByRole('button', { name: 'Tukša nodarbība' }).click();
}

/** Starts a draft from the sample lesson with this number. */
export async function startFromSample(page: Page, sample = 0) {
  const dialog = await openNewLesson(page);
  await dialog.getByRole('button', { name: 'Sākt no šī' }).nth(sample).click();
}
