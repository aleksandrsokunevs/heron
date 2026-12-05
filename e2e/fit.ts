import { expect, type Page } from '@playwright/test';

/** The widths the site is made for: designed at 1280, works from 1024. */
export const WIDTHS = [1024, 1280] as const;

/** Fails when the page can be scrolled sideways. */
export async function expectNoSidewaysScroll(page: Page, what: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, what).toBe(0);
}
