import { test as base, type Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { pathToFileURL } from 'node:url';

export const TRAINING = 'dist/pid-ievads.html';
export const PRESENTATION = 'dist/pid-ievads-prezentacija.html';
export const fileUrl = (file: string) => pathToFileURL(file).href;

/** Every test runs offline and fails on any console error, page error or network request. */
export const test = base.extend<{ noNetwork: undefined }>({
  noNetwork: [
    async ({ context }, use) => {
      const problems: string[] = [];
      const watch = (page: Page) => {
        page.on('console', (m) => {
          if (['error', 'warning'].includes(m.type())) problems.push(`console: ${m.text()}`);
        });
        page.on('pageerror', (error) => problems.push(`page: ${error.message}`));
        page.on('request', (request) => {
          if (!/^(file|data|blob):/.test(request.url())) problems.push(`request: ${request.url()}`);
        });
      };
      await context.setOffline(true);
      context.on('page', watch);
      await use(undefined);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
