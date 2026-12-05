import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test as base, type Browser, type Page } from '@playwright/test';
import { listen } from '../packages/server/src/listen.ts';
import { startProvider } from '../packages/server/src/test-provider.ts';
import { newBlank } from './start.ts';
import { expectNoSidewaysScroll, WIDTHS } from './fit.ts';

const DIST = fileURLToPath(new URL('../packages/site/dist', import.meta.url));
const ANNA = { sub: 'anna', name: 'Anna Ozola', email: 'anna@example.lv', groups: ['heron'] };
const ADMIN = { sub: 'admin', name: 'Vadītāja', email: 'v@example.lv', groups: ['me'] };

type Site = { url: string; provider: Awaited<ReturnType<typeof startProvider>> };

/** The real server with accounts and a provider that signs people in without questions. */
const test = base.extend<{ site: Site }>({
  // eslint-disable-next-line no-empty-pattern
  site: async ({}, use) => {
    const data = mkdtempSync(join(tmpdir(), 'heron-'));
    const provider = await startProvider(ANNA);
    // The address must be known before the server starts.
    const port = 20_000 + Math.floor(Math.random() * 10_000);
    const url = `http://127.0.0.1:${port}/`;
    const auth = provider.options(url);
    const server = await listen({ data, site: DIST, port, hostname: '127.0.0.1', auth });
    await use({ url, provider });
    await server.stop();
    provider.stop();
    rmSync(data, { recursive: true });
  },
});

async function enter(browser: Browser, site: Site, person: typeof ANNA): Promise<Page> {
  const page = await (await browser.newContext({ locale: 'lv-LV' })).newPage();
  site.provider.person = person;
  await page.goto(site.url);
  await page.getByRole('link', { name: 'Pieteikties' }).click();
  await expect(page.getByRole('button', { name: person.name })).toBeVisible();
  return page;
}

/** Opens the menu of the account in the bar. */
async function openMenu(page: Page) {
  await page.locator('.account > button').click();
  return page.locator('.account-menu');
}

const status = (page: Page) => page.locator('.editor .status');

test('a person signs in, returns to the page and signs out', async ({ page, site }) => {
  site.provider.person = { ...ANNA, groups: [] };
  await page.goto(`${site.url}library.html`);
  await page.getByRole('link', { name: 'Pieteikties' }).click();
  await expect(page.getByRole('alert')).toContainText('nav piekļuves');
  site.provider.person = ANNA;
  await page.getByRole('link', { name: 'Pieteikties' }).click();
  await expect(page).toHaveURL(`${site.url}library.html`);
  await (await openMenu(page)).getByRole('link', { name: 'Konts' }).click();
  await expect(page.getByText('anna@example.lv')).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await page.getByRole('button', { name: 'Iziet' }).click();
  await expect(page.getByRole('heading')).toHaveText('Pieteikties Heron');
  await page.goto(site.url);
  await expect(page.getByRole('heading')).toHaveText('Pieteikties Heron');
});

test('feedback goes to the administrator and the answer comes back', async ({ browser, site }) => {
  const anna = await enter(browser, site, ANNA);
  await anna.goto(`${site.url}library.html`);
  await anna.getByRole('button', { name: 'Ieteikt uzlabojumu' }).click();
  // With the keyboard: now and then no mouse event reaches this part of the page in the test Firefox.
  await anna.getByLabel('Ideja').press('Space');
  await expect(anna.getByLabel('Ideja')).toBeChecked();
  await anna.getByLabel('Ko gribi pateikt?').fill('Vajag mapes\nun apakšmapes');
  await anna.getByRole('button', { name: 'Sūtīt' }).press('Enter');
  await expect(anna.getByText('Paldies!')).toBeVisible();

  const admin = await enter(browser, site, ADMIN);
  await expect(admin.getByRole('button', { name: /Atsauksmes: 1 jaunas/ })).toBeVisible();
  await (await openMenu(admin)).getByRole('link', { name: /Saņemtās atsauksmes/ }).click();
  await admin.getByRole('button', { name: /Vajag mapes/ }).press('Enter');
  await expect(admin.getByText(/Avotu glabātuve, (Chrome|Firefox)/)).toBeVisible();
  await admin.getByLabel('Atbilde').fill('Laba doma!');
  await admin.getByRole('button', { name: 'Sūtīt' }).click();
  await expect(admin.getByLabel('Atbilde')).toHaveValue('');
  await admin.getByLabel('Statuss').selectOption('Izdarīta');
  await expect(admin.locator('.feedback small').first()).toContainText('Izdarīta');
  await admin.reload();
  await expect(admin.getByText('Neizskatītu atsauksmju nav.')).toBeVisible();

  await anna.goto(site.url);
  await (await openMenu(anna)).getByRole('link', { name: 'Manas atsauksmes 1 jaunas' }).click();
  await anna.getByRole('button', { name: /jaunums · Ideja · Izdarīta/ }).press('Enter');
  await expect(anna.getByText('Laba doma!')).toBeVisible();
  await expect(anna.getByLabel('Statuss')).toHaveCount(0);
  await anna.goto(site.url);
  await expect((await openMenu(anna)).getByRole('link')).toHaveText(['Konts', 'Manas atsauksmes']);
});

test('a shared source can be used by others, but not changed', async ({ browser, site }) => {
  const admin = await enter(browser, site, ADMIN);
  await admin.goto(`${site.url}library.html`);
  await admin
    .getByLabel('Pievienot failus')
    .first()
    .setInputFiles({ name: 'Vārsti.txt', mimeType: 'text/plain', buffer: Buffer.from('5/2') });
  const anna = await enter(browser, site, ANNA);
  await anna.goto(`${site.url}library.html`);
  await expect(anna.getByText('Glabātuve vēl ir tukša')).toBeVisible();

  await admin.getByLabel('Kopīgot ar citiem').check();
  await expect(admin.locator('.facts')).toContainText('Saglabāts');
  await anna.reload();
  await anna.locator('.library li a').click();
  await expect(anna.getByText('Kopīgo: Vadītāja')).toBeVisible();
  await expect(anna.locator('heron-source-preview')).toContainText('5/2');
  await expect(anna.locator('.library aside input')).toHaveCount(0);
  await expect(anna.getByRole('button', { name: 'Dzēst' })).toHaveCount(0);
});

test('only an administrator changes the brand and blocks accounts', async ({ browser, site }) => {
  const anna = await enter(browser, site, ANNA);
  await expect((await openMenu(anna)).getByRole('link', { name: 'Skolas zīmols' })).toHaveCount(0);
  await anna.goto(`${site.url}brand.html`);
  await expect(anna.getByText('Zīmolu var mainīt tikai administrators.')).toBeVisible();

  const admin = await enter(browser, site, ADMIN);
  await (await openMenu(admin)).getByRole('link', { name: 'Skolas zīmols' }).click();
  await admin.getByLabel('Skolas nosaukums').fill('Paraugu tehnikums');
  await expect(admin.getByText('Saglabāts.')).toBeVisible();
  await anna.goto(`${site.url}preview-training.html?lesson=pid-ievads`);
  await expect(anna.locator('header')).toContainText('Paraugu tehnikums');

  await admin.goto(`${site.url}account.html`);
  await admin.getByRole('button', { name: 'Slēgt piekļuvi: Anna Ozola' }).click();
  await expect(admin.getByRole('row', { name: /Anna Ozola/ })).toContainText('Slēgts');
  await anna.goto(site.url);
  await expect(anna.getByRole('heading')).toHaveText('Pieteikties Heron');
});

test('the menu of the account works with the keyboard', async ({ browser, site }) => {
  const admin = await enter(browser, site, ADMIN);
  const button = admin.locator('.account > button');
  await button.focus();
  await admin.keyboard.press('ArrowDown');
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  const menu = admin.locator('.account-menu');
  await expect(menu.getByRole('link', { name: 'Konts' })).toBeFocused();
  await admin.keyboard.press('ArrowUp');
  await expect(menu.getByRole('button', { name: 'Iziet' })).toBeFocused();
  await admin.keyboard.press('ArrowDown');
  await expect(menu.getByRole('link', { name: 'Konts' })).toBeFocused();
  await admin.keyboard.press('End');
  await expect(menu.getByRole('button', { name: 'Iziet' })).toBeFocused();
  await admin.keyboard.press('Home');
  await expect(menu.getByRole('link', { name: 'Konts' })).toBeFocused();
  // Leaving the menu with Tab closes it.
  await admin.keyboard.press('End');
  await admin.keyboard.press('Tab');
  await expect(menu).toHaveCount(0);
  await button.focus();
  await admin.keyboard.press('ArrowDown');
  await admin.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(button).toBeFocused();
  await button.press('Enter');
  await expect(menu.getByRole('button', { name: 'Iziet' })).toBeVisible();
  await menu.getByRole('button', { name: 'Iziet' }).press('Enter');
  await expect(admin).toHaveURL(/login\.html$/);
  await expect(admin.getByRole('heading')).toHaveText('Pieteikties Heron');
});

test('nothing is lost without the network or the sign-in', async ({ browser, site }) => {
  const page = await enter(browser, site, ANNA);
  await newBlank(page);
  const title = page.getByLabel('Nosaukums', { exact: true });
  await title.fill('Pirmā');
  await expect(status(page)).toHaveText('Saglabāts');

  await page.context().setOffline(true);
  await title.fill('Otrā');
  await expect(status(page)).toContainText('Serverī vēl nav saglabāts');
  await expect(page.frameLocator('iframe').locator('h2').first()).toHaveText('Otrā');
  await page.context().setOffline(false);
  // At the latest with the next attempt, five seconds after the last one.
  await expect(status(page)).toHaveText('Saglabāts', { timeout: 10_000 });

  // Signed out in another window; somebody else must not get the draft either.
  const cookies = await page.context().cookies();
  await page.context().clearCookies();
  await title.fill('Trešā');
  await expect(status(page)).toContainText('Pieteikšanās beigusies');
  site.provider.person = ADMIN;
  await page.goto(site.url);
  await page.getByRole('link', { name: 'Pieteikties' }).click();
  await expect(page.getByRole('heading', { name: 'Sāc ar pirmo nodarbību' })).toBeVisible();
  await page.context().clearCookies();
  await page.context().addCookies(cookies);
  await page.goto(site.url);
  await page.locator('.drafts a').click();
  await expect(title).toHaveValue('Trešā');
  await expect(status(page)).toHaveText('Saglabāts');
});

test('a draft that was changed on two computers becomes two drafts', async ({ browser, site }) => {
  const school = await enter(browser, site, ANNA);
  await newBlank(school);
  await expect(status(school)).toHaveText('Saglabāts');
  const home = await enter(browser, site, ANNA);
  await home.goto(school.url());
  const title = (page: Page) => page.getByLabel('Nosaukums', { exact: true });
  await title(home).fill('Mājās');
  await expect(status(home)).toHaveText('Saglabāts');
  await title(school).fill('Skolā');
  await expect(status(school)).toContainText('atsevišķa kopija');
  expect(school.url()).not.toBe(home.url());
  await title(school).fill('Skolā 2');
  await expect(status(school)).toHaveText('Saglabāts');
  await home.goto(site.url);
  await expect(home.locator('.drafts a')).toHaveText([
    'Jauna nodarbība (kopija)',
    'Jauna nodarbība',
  ]);
});

test('two windows of one browser show the same draft', async ({ browser, site }) => {
  const first = await enter(browser, site, ANNA);
  await newBlank(first);
  await expect(status(first)).toHaveText('Saglabāts');
  const second = await first.context().newPage();
  await second.goto(first.url());
  const title = (page: Page) => page.getByLabel('Nosaukums', { exact: true });
  await title(first).fill('Viens');
  await expect(title(second)).toHaveValue('Viens');
  await expect(status(first)).toHaveText('Saglabāts');
  await title(second).fill('Divi');
  await expect(title(first)).toHaveValue('Divi');
  await expect(status(second)).toHaveText('Saglabāts');
});

test('drafts from before accounts can be moved into one', async ({ browser, site }) => {
  const page = await enter(browser, site, ANNA);
  await newBlank(page);
  await expect(status(page)).toHaveText('Saglabāts');
  await page.evaluate(async () => {
    const [draft] = (await (await fetch('api/drafts')).json()) as [{ lesson: object }];
    const lesson = { ...draft.lesson, title: 'Vecā' };
    localStorage.setItem('heron:draft:00112233aabbccdd', JSON.stringify({ lesson }));
  });
  await page.goto(site.url);
  await page.getByRole('button', { name: 'Pārcelt uz manu kontu' }).click();
  await expect(page.locator('.drafts a')).toHaveText(['Vecā', 'Jauna nodarbība']);
  await page.reload();
  await expect(page.locator('.drafts a')).toHaveCount(2);
  await expect(page.locator('.old')).toHaveCount(0);
});

test('the pages of an account fit from 1024 px up', async ({ browser, site }) => {
  const page = await enter(browser, site, ADMIN);
  const pages = ['', 'account.html', 'feedback.html', 'brand.html', 'library.html', 'login.html'];
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 768 });
    for (const path of pages) {
      await page.goto(site.url + path);
      await expect(page.locator('h1')).toBeVisible();
      await expectNoSidewaysScroll(page, `${path} ${width}`);
    }
    // The account menu stays in the bar.
    await page.goto(site.url);
    await page.locator('.account > button').click();
    await expect(page.locator('.account-menu')).toBeInViewport({ ratio: 1 });
    await expectNoSidewaysScroll(page, `menu ${width}`);
  }
});
