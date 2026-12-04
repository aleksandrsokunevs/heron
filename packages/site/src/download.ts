import { buildHtml, fileName } from '@heron/export/build';
import type { Lesson, Target } from '@heron/schema';

function save(name: string, content: string, type: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

export const downloadJson = (lesson: Lesson) =>
  save(
    `${lesson.id || 'nodarbiba'}.json`,
    `${JSON.stringify(lesson, null, 2)}\n`,
    'application/json',
  );

/** Makes the same file as `heron export`. Rejects if the empty player cannot be loaded. */
export async function downloadHtml(lesson: Lesson, target: Target): Promise<void> {
  const response = await fetch(`templates/${target}.html`);
  if (!response.ok) throw new Error(String(response.status));
  save(fileName(lesson.id, target), buildHtml(await response.text(), lesson, target), 'text/html');
}
