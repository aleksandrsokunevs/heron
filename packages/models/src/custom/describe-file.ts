import { runModelFile } from './engine.ts';
import type { ModelFile } from './format.ts';

/** For the AI that writes a lesson: what this model of the lesson shows and what can be set. */
export function describeModelFile(file: ModelFile): string {
  const check = runModelFile(file);
  const lines = [
    `Modelis "custom" ("${file.title}", fails "${file.id}"): ${file.summary}`,
    'Parametri (sākuma vērtība; robežas):',
    ...file.params.map(
      (p) => `- ${p.name}: ${p.label}${p.unit && `, ${p.unit}`} (${p.value}; ${p.min}–${p.max})`,
    ),
    'Laukā "config" ir "model" (šis fails, nemaini to) un parametru sākuma vērtības, piemēram, {"' +
      `${file.params[0]?.name ?? 'x'}": ${file.params[0]?.value ?? 0}}. Laukā "locked" uzskaita parametrus, kurus skolēns nedrīkst mainīt.`,
  ];
  if (!check.ok) lines.push('Šis fails pašlaik nav derīgs.');
  return lines.join('\n');
}
