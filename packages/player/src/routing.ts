export type Route = { page: number; presenter: boolean };

// The schema reserves this word, so no page can have it as its id.
const PRESENTER = 'presenter';

/** Understands `#page-id`, `#presenter` and `#presenter/page-id`. Null: no such page. */
export function parseHash(hash: string, pageIds: readonly string[]): Route | null {
  const parts = hash.replace(/^#/, '').split('/');
  const presenter = parts[0] === PRESENTER;
  const id = presenter ? parts[1] : parts[0];
  if (!id) return { page: 0, presenter };
  const page = pageIds.indexOf(id);
  return page < 0 ? null : { page, presenter };
}

export function formatHash({ page, presenter }: Route, pageIds: readonly string[]): string {
  return `#${presenter ? `${PRESENTER}/` : ''}${pageIds[page] ?? ''}`;
}
