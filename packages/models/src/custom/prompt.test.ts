import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkModelFile } from './engine.ts';
import { describeModelFile, EXAMPLE_MODEL, jsonFromAnswer, modelPrompt } from './prompt.ts';

describe('the prompt for an AI chat', () => {
  it('shows an example that passes its own tests', () => {
    const check = checkModelFile(EXAMPLE_MODEL);
    expect(check.ok && check.tests).toBe(3);
  });

  it('carries the task, the rules and the example', () => {
    const prompt = modelPrompt('Ūdens tvertne ar ieplūdi un noplūdi.');
    expect(prompt).toContain('Uzdevums: izveido modeli.\nŪdens tvertne ar ieplūdi un noplūdi.');
    expect(prompt).toContain('"format": "heron-model"');
    expect(prompt).toContain('min, max, step');
    expect(prompt).not.toMatch(/\{(example|areas)\}/);
  });

  it('can ask for a change of a model', () => {
    const check = checkModelFile(EXAMPLE_MODEL);
    const prompt = modelPrompt('Pievieno izlādi.', check.ok ? check.file : null);
    expect(prompt).toContain('Uzdevums: izmaini šo modeli.\nPievieno izlādi.');
    expect(prompt).toContain('Pašreizējais fails:');
  });

  it('finds the file in an answer with a code block and a sentence around it', () => {
    const answer = `Lūk, modelis:\n\`\`\`json\n${JSON.stringify(EXAMPLE_MODEL)}\n\`\`\`\nVeiksmi!`;
    expect(jsonFromAnswer(answer)).toEqual(EXAMPLE_MODEL);
    expect(() => jsonFromAnswer('Nevar.')).toThrow(SyntaxError);
  });

  it('describes a model of a lesson for the AI that writes the lesson', () => {
    const check = checkModelFile(EXAMPLE_MODEL);
    if (!check.ok) return expect.fail('example');
    expect(describeModelFile(check.file)).toContain('- R: Pretestība, kΩ (10; 1–100)');
  });
});

describe('the example files of the community', () => {
  const folder = new URL('../../../../examples/models/', import.meta.url);
  const files = readdirSync(folder).filter((name) => name.endsWith('.heron-model.json'));

  it('are there', () => expect(files.length).toBeGreaterThanOrEqual(3));

  it.each(files)('%s passes its tests and is named after its id', (name) => {
    const input = JSON.parse(readFileSync(new URL(name, folder), 'utf8')) as unknown;
    const check = checkModelFile(input);
    expect(check.ok ? [] : check.problems).toEqual([]);
    expect(check.file?.id).toBe(name.replace('.heron-model.json', ''));
  });
});
