import { describeParams } from '../describe.ts';
import { createTranslator } from '../i18n.ts';
import { fillIn, type ModelDefinition, type ParamModel, type ValuesInput } from '../params.ts';
import { planSequence, switchOf, type PlanProblem } from './simulate.ts';

const t = createTranslator({
  title: 'Pneimatikas shēmas soļi',
  intro:
    'Modelis "sequence" animē pneimatikas shēmu, kurā cilindri A, B un C kustas noteiktā secībā. Katram cilindram ir 5/2 impulsa vārsts un divi gala slēdži (a0 ievilkts, a1 izbīdīts). Solis sākas tikai tad, kad nospiesti iepriekšējā soļa gala slēdži. Rāda shēmu, vārstu stāvokļus, slēdžu signālus un ceļa–soļu diagrammu. Skolēns var iet pa soļiem un "sabojāt" slēdzi, lai redzētu, kur secība apstājas.',
  notes:
    'Laukā "sequence" ir soļu saraksts, piemēram, ["A+", "B+", "B-", "A-"]: + izbīda, − ievelk; vienlaicīgas kustības raksta kopā ("A+B+"). Secībai jābeidzas sākuma stāvoklī. Laukā "failed" var uzskaitīt slēdžus, kas sākumā ir bojāti, piemēram, ["b1"].',
  syntax: '{step}. solis nav saprotams; raksti, piemēram, A+ vai A+B−',
  twice: '{step}. solī viens cilindrs kustas divas reizes',
  already: '{step}. solī cilindrs {cylinder} jau ir {position}',
  extended: 'izbīdīts',
  retracted: 'ievilkts',
  unfinished: 'cilindrs {cylinder} secības beigās nav atgriezies sākuma stāvoklī',
  noSwitch: 'secībā nav slēdža {name}',
});

export const SEQUENCE_PARAMS = {
  stepTime: { default: 1, min: 0.3, max: 5, step: 0.1 },
} as const;

export const DEFAULT_SEQUENCE: readonly string[] = ['A+', 'B+', 'B-', 'A-'];
export const MAX_STEPS = 12;

export type SequenceConfigInput = {
  sequence?: readonly string[] | undefined;
  failed?: readonly string[] | undefined;
  stepTime?: number | undefined;
};

export function explainPlan(problem: PlanProblem): string {
  if (problem.kind === 'unfinished') return t('unfinished', { cylinder: problem.cylinder });
  const step = problem.step + 1;
  if (problem.kind !== 'already') return t(problem.kind, { step });
  const position = t(problem.to === 1 ? 'extended' : 'retracted');
  return t('already', { step, cylinder: problem.cylinder, position });
}

/** Problems that no single field shows. */
export function checkSequence(config: SequenceConfigInput): { path: string; message: string }[] {
  const result = planSequence(config.sequence ?? DEFAULT_SEQUENCE);
  if (!result.ok) return [{ path: 'sequence', message: explainPlan(result.problem) }];
  const switches: string[] = result.plan.steps.flatMap((s) => s.moves.map(switchOf));
  return (config.failed ?? [])
    .filter((name) => !switches.includes(name))
    .map((name) => ({ path: 'failed', message: t('noSwitch', { name }) }));
}

export const sequenceParams: ParamModel = {
  params: SEQUENCE_PARAMS,
  choices: {},
  resolve: (input: ValuesInput) => fillIn(SEQUENCE_PARAMS, {}, input),
  text: () => ({ label: 'Viena soļa ilgums', symbol: 't', unit: 's' }),
  active: () => ['stepTime'],
};

export const sequence: ModelDefinition = {
  model: 'sequence',
  title: t('title'),
  area: 'pneumatics',
  paramsOf: () => sequenceParams,
  preset: { config: { sequence: [...DEFAULT_SEQUENCE] } },
  describe: () => describeParams(t('intro'), sequenceParams, t('notes')),
};
