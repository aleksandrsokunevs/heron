import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { test as base, expect, type Page } from '@playwright/test';

const DIST = new URL('../packages/site/dist/', import.meta.url);
const NGINX = readFileSync(new URL('../deploy/nginx.conf', import.meta.url), 'utf8');
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

/** The policies that visitors really get. */
const policy = (pattern: string) => {
  const line = NGINX.split('\n').find((l) => l.trim().startsWith(`${pattern} "`));
  const value = /"(.+)"/.exec(line ?? '')?.[1];
  if (!value) throw new Error(`No policy for ${pattern} in deploy/nginx.conf`);
  return value;
};
const SITE_POLICY = policy('default');
const LESSON_POLICY = policy('~^/lessons/');

/** Serves the built site on this computer. Any other request or console error fails the test. */
export const test = base.extend<{ site: string }>({
  site: [
    async ({ context }, use) => {
      const server = createServer((request, response) => {
        const { pathname } = new URL(request.url ?? '/', 'http://site');
        const path = pathname === '/' ? 'index.html' : pathname.slice(1);
        try {
          const body = readFileSync(new URL(path, DIST));
          response.setHeader('Content-Type', TYPES[extname(path)] ?? 'text/plain');
          response.setHeader(
            'Content-Security-Policy',
            path.startsWith('lessons/') ? LESSON_POLICY : SITE_POLICY,
          );
          response.end(body);
        } catch {
          response.statusCode = 404;
          response.end();
        }
      });
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const address = server.address();
      const site = `http://127.0.0.1:${typeof address === 'object' ? address?.port : 0}/`;

      const problems: string[] = [];
      const watch = (page: Page) => {
        page.on('console', (m) => {
          // Firefox also warns about pages that are left while they are still loading.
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
      server.closeAllConnections();
      server.close();
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
