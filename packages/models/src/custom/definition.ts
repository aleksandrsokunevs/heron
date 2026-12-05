import { naturalStep } from '../calculator/definition.ts';
import { createTranslator } from '../i18n.ts';
import type { ModelDefinition, ParamModel, ParamSpec, ValuesInput } from '../params.ts';
import { runModelFile, symbolOf } from './engine.ts';
import type { ModelFile } from './format.ts';
import { EXAMPLE_MODEL } from './example.ts';

const t = createTranslator({
  title: 'Savs modelis',
  describe:
    'Modelis "custom" ir modelis no modeļu bāzes: laukā "config.model" ir viss modeļa fails (formāts "heron-model"), un pārējie "config" lauki ir tā parametru sākuma vērtības. Modeļa failu nemaini un neizdomā: izmanto tikai modeļus, ko skolotājs ir izvēlējies.',
});

/** The file of a block, even one with mistakes, as long as it has its parameters. */
export function fileOf(config: ValuesInput): ModelFile | null {
  const check = runModelFile(config['model']);
  return check.file;
}

export function customParams(config: ValuesInput): ParamModel | null {
  const file = fileOf(config);
  if (!file) return null;
  const find = (name: string) => file.params.find((p) => p.name === name);
  const params: Record<string, ParamSpec> = Object.fromEntries(
    file.params.map(({ name, value, min, max, step }) => [
      name,
      { default: value, min, max, step: step ?? naturalStep(min, max) },
    ]),
  );
  return {
    params,
    choices: {},
    resolve: (input) =>
      Object.fromEntries(
        file.params.map(({ name, value }) => [name, (input[name] as number | undefined) ?? value]),
      ),
    text: (name) => {
      const param = find(name);
      return {
        label: param?.label ?? name,
        symbol: symbolOf(name),
        unit: param?.unit ?? '',
      };
    },
    active: () => file.params.map(({ name }) => name),
  };
}

export const custom: ModelDefinition = {
  model: 'custom',
  title: t('title'),
  area: 'common',
  paramsOf: customParams,
  preset: { config: { model: EXAMPLE_MODEL } },
  describe: () => t('describe'),
};
