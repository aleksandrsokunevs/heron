import type { Page } from '@playwright/test';
import { AiError, type AiProvider } from '../packages/ai/src/lesson-draft.ts';
import { expect, storedLessons, test } from './site.ts';

const LESSON = {
  title: 'Pneimatiskā cilindra spēks',
  goal: 'Skolēns aprēķina cilindra spēku.',
  pages: [
    {
      title: 'Kāpēc spēks',
      blocks: [{ type: 'text', markdown: 'Cilindrs pārvērš spiedienu spēkā.' }],
    },
    {
      title: 'Izmēģini',
      blocks: [
        { type: 'model', model: 'cylinder', config: { pressure: 4 }, locked: ['stroke'] },
        { type: 'text', markdown: 'Maini spiedienu un vēro spēku.' },
      ],
    },
  ],
};

/** Answers in turn and remembers the prompts. */
function fakeAi(...answers: (string | AiError)[]): AiProvider & { prompts: string[] } {
  const prompts: string[] = [];
  return {
    name: 'Google Gemini',
    prompts,
    generate: async (prompt) => {
      prompts.push(prompt);
      const next = answers.shift() ?? JSON.stringify(LESSON);
      if (next instanceof AiError) throw next;
      return next;
    },
  };
}

async function openDraft(page: Page, site: string) {
  await page.goto(site);
  await page.getByRole('button', { name: 'Jauna nodarbība' }).click();
  await page.getByRole('button', { name: 'Ar AI palīdzību' }).click();
  const dialog = page.getByRole('dialog', { name: 'Melnraksts ar AI' });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe('with Gemini on the server', () => {
  // eslint-disable-next-line no-empty-pattern
  test.use({ ai: async ({}, use) => use(fakeAi()) });

  test('a lesson drafted by the AI opens in the editor', async ({ page, site, ai }) => {
    const dialog = await openDraft(page, site);
    await expect(dialog).toContainText('nosūtītas Google Gemini');
    await expect(dialog).toContainText('Šodien atlikuši 3 no 3');
    const create = dialog.getByRole('button', { name: 'Izveidot ar Google Gemini' });
    await expect(create).toBeDisabled();
    await dialog.getByLabel('Tēma').fill('Pneimatiskā cilindra spēks');
    await dialog.getByLabel('Ilgums, minūtes').fill('20');
    await dialog.getByLabel('Piezīmes (nav obligātas)').fill('1. kurss');
    await create.click();

    await expect(page).toHaveURL(/edit\.html\?draft=/);
    await expect(page.getByRole('button', { name: /^2\. Izmēģini/ })).toBeVisible();
    const [lesson] = await storedLessons(page, site);
    expect(lesson?.title).toBe('Pneimatiskā cilindra spēks');
    expect(lesson?.pages[1]?.blocks[0]).toMatchObject({ model: 'cylinder', version: 1 });
    const prompt = (ai as ReturnType<typeof fakeAi>).prompts.at(-1) ?? '';
    expect(prompt).toContain('apmēram 4 lapas');
    expect(prompt).toContain('Skolotāja piezīmes:\n1. kurss');
  });
});

test.describe('AI settings', () => {
  // eslint-disable-next-line no-empty-pattern
  test.use({ ai: async ({}, use) => use(fakeAi()) });

  test('an administrator changes them for everyone', async ({ page, site }) => {
    await page.goto(`${site}account.html`);
    const section = page.getByRole('region', { name: 'AI' });
    await expect(section).toContainText('Serverim ir Gemini API atslēga');
    await expect(section.getByRole('textbox', { name: /^Modelis/ })).toHaveValue(
      'gemini-flash-latest',
    );
    await expect(section.getByLabel('Domāšanas līmenis')).toHaveValue('medium');
    await section.getByLabel('Domāšanas līmenis').selectOption('high');
    await section.getByLabel('Melnraksti dienā vienam lietotājam').fill('1');
    await section.getByRole('button', { name: 'Saglabāt' }).click();
    await expect(section.getByRole('status')).toHaveText('Saglabāts.');
    await page.screenshot({ path: '.design/vietne/screenshots/ai-settings.png', fullPage: true });
    await page.reload();
    await expect(section.getByLabel('Domāšanas līmenis')).toHaveValue('high');
    const dialog = await openDraft(page, site);
    await expect(dialog).toContainText('Šodien atlikuši 1 no 1');
  });
});

test.describe('when the AI cannot give a lesson', () => {
  test.use({
    // eslint-disable-next-line no-empty-pattern
    ai: async ({}, use) =>
      use(fakeAi('{"title": "x", "pages": []}', 'nav JSON', new AiError('quota'))),
  });

  test('the teacher sees why and can correct the answer by hand', async ({ page, site }) => {
    const dialog = await openDraft(page, site);
    await dialog.getByLabel('Tēma').fill('Spiediens');
    await dialog.getByLabel('Tēma').press('Enter');
    const alert = dialog.getByRole('alert');
    await expect(alert).toContainText('Heron AI atbildi nepieņēma:');
    await expect(alert).toContainText('atbildē nav JSON objekta');
    await expect(dialog.getByText('Šodien atlikuši 2 no 3')).toBeVisible();

    // The answer is ready for correcting, together with the prompt for another AI.
    const answer = dialog.getByLabel('AI atbilde');
    await expect(answer).toHaveValue('nav JSON');
    await expect(dialog.getByLabel('Uzdevums AI')).toHaveValue(/Tēma: Spiediens$/);

    await dialog.getByRole('button', { name: 'Izveidot ar Google Gemini' }).click();
    await expect(alert).toContainText('AI pakalpojums šobrīd ir pārslogots');

    await answer.fill(JSON.stringify(LESSON));
    await dialog.getByRole('button', { name: 'Izveidot no atbildes' }).click();
    await expect(page).toHaveURL(/edit\.html\?draft=/);
  });
});

test('without a key the prompt can be copied into any AI', async ({ page, site }) => {
  const dialog = await openDraft(page, site);
  await expect(dialog).toContainText('Šajā serverī AI nav pieslēgts');
  await expect(dialog.getByRole('button', { name: /Izveidot ar/ })).toHaveCount(0);
  await dialog.getByText('Izmantot citu AI').click();
  const prepare = dialog.getByRole('button', { name: 'Sagatavot uzdevumu' });
  await expect(prepare).toBeDisabled();
  await dialog.getByLabel('Tēma').fill('IPv4 apakštīkli');
  await prepare.click();
  const prompt = dialog.getByLabel('Uzdevums AI');
  await expect(prompt).toHaveValue(/### cidr/);
  await expect(prompt).toHaveValue(/Tēma: IPv4 apakštīkli$/);

  const answer = dialog.getByLabel('AI atbilde');
  await answer.fill('Lūdzu: {"title": "Tīkli", "pages": [{"title": "A", "blocks": []}]}');
  await dialog.getByRole('button', { name: 'Izveidot no atbildes' }).click();
  await expect(dialog.getByRole('alert')).toContainText(
    'pages[0].blocks: lapā vajag vismaz vienu bloku',
  );

  await answer.fill(JSON.stringify({ ...LESSON, title: 'Tīkli' }));
  await dialog.getByRole('button', { name: 'Izveidot no atbildes' }).click();
  await expect(page).toHaveURL(/edit\.html\?draft=/);
  const [lesson] = await storedLessons(page, site);
  expect(lesson?.title).toBe('Tīkli');
  expect(lesson?.pages.map((p) => p.id)).toEqual(['lapa-1', 'lapa-2']);
});
