import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base, expect, type Page } from '@playwright/test';
import type { AiProvider } from '../packages/ai/src/provider.ts';
import type { Lesson } from '../packages/schema/src/index.ts';
import { listen } from '../packages/server/src/listen.ts';

const DIST = fileURLToPath(new URL('../packages/site/dist', import.meta.url));

/** The real server with an empty library for every test. Any other request or console error fails the test. */
export const test = base.extend<{ site: string; ai: AiProvider | null }>({
  /** The AI of the server; a spec sets a fake one. */
  ai: [null, { option: true }],
  site: [
    async ({ context, ai }, use) => {
      const data = mkdtempSync(join(tmpdir(), 'heron-'));
      const server = await listen({
        data,
        site: DIST,
        port: 0,
        hostname: '127.0.0.1',
        auth: null,
        ai: { provider: ai, dailyLimit: 3 },
      });
      const site = `http://127.0.0.1:${server.port}/`;

      const problems: string[] = [];
      const watch = (page: Page) => {
        page.on('console', (m) => {
          // Firefox also warns about pages that are left while they are still loading.
          // A refusal of the server is shown to the person, and Chromium writes it here as well.
          // 502 and 503 say that the AI service is not available, which the person is told too.
          if (m.location().url.includes('/api/') && /status of (4\d\d|50[23])/.test(m.text())) {
            return;
          }
          // Firefox reports a font as an error when the page is left before it arrives (binding aborted).
          if (/downloadable font: download failed.*status=2152398850/.test(m.text())) return;
          if (m.type() === 'error') problems.push(`console: ${m.text()}`);
        });
        page.on('pageerror', (error) => problems.push(`page: ${error.message}`));
        page.on('request', (request) => {
          const url = request.url();
          if (!url.startsWith(site) && !/^(file|data|blob|about):/.test(url)) {
            problems.push(`request: ${url}`);
          }
        });
      };
      context.on('page', watch);
      await use(site);
      await server.stop();
      rmSync(data, { recursive: true });
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

/** Lessons of the drafts as the server has them, newest first. */
export const storedLessons = async (page: Page, site: string) => {
  const drafts = (await (await page.request.get(`${site}api/drafts`)).json()) as {
    lesson: Lesson;
  }[];
  return drafts.map(({ lesson }) => lesson);
};

export { expect };

/** Downloads a file of the lesson in the editor from the dialog "Gatavs". */
export async function downloadFile(page: Page, target: 'training' | 'presentation' | 'source') {
  const dialog = page.locator('dialog.ready');
  if (!(await dialog.isVisible())) await page.getByRole('button', { name: 'Gatavs' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.locator(`[data-download=${target}]`).click(),
  ]);
  return download;
}

/** Opens the menu of blocks at the end of the open page. */
export async function openBlockMenu(page: Page) {
  await page.locator('.insert.at-end .add-block').click();
  return page.locator('heron-block-menu');
}

/** Adds a block at the end of the open page. */
export async function addBlockOf(page: Page, type: string): Promise<void> {
  await (await openBlockMenu(page)).locator(`[data-add=${type}]`).click();
}

/** Chooses a model in the menu of blocks at the end of the open page. */
export async function addModel(page: Page, title = 'PID regulators'): Promise<void> {
  await (await openBlockMenu(page)).locator('.name').getByText(title, { exact: true }).click();
}
