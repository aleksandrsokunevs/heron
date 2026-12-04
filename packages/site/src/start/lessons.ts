import type { Lesson } from '@heron/schema';

/** The finished lessons of the repository. The build has already checked and exported them. */
export const LESSONS = Object.values(
  import.meta.glob<Lesson>('../../../../examples/*.json', { eager: true, import: 'default' }),
);
