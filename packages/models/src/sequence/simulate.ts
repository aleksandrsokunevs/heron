// Pneumatic cylinders that move one after another, each step started by limit switches.

export const CYLINDERS = ['A', 'B', 'C'] as const;
export type Cylinder = (typeof CYLINDERS)[number];
/** Limit switch: "a0" at the retracted end of cylinder A, "a1" at the extended end. */
export type Switch = `${Lowercase<Cylinder>}${0 | 1}`;

export type Move = { cylinder: Cylinder; to: 0 | 1 };
export type Step = {
  moves: Move[];
  /** Switches that must be pressed before this step starts: the last step has arrived. */
  needs: Switch[];
  /** Positions of all cylinders before and after the step. */
  from: Positions;
  to: Positions;
};
/** Cylinder → 0 (retracted) to 1 (extended). */
export type Positions = Partial<Record<Cylinder, number>>;
export type Plan = { cylinders: Cylinder[]; steps: Step[] };

/** What is wrong with a sequence; `step` is counted from 0. */
export type PlanProblem =
  | { kind: 'syntax' | 'twice'; step: number }
  | { kind: 'already'; step: number; cylinder: Cylinder; to: 0 | 1 }
  | { kind: 'unfinished'; cylinder: Cylinder };

export const switchOf = ({ cylinder, to }: Move): Switch =>
  `${cylinder.toLowerCase() as Lowercase<Cylinder>}${to}`;

/** "A+B-" → both moves of one step. The real minus sign is accepted too. */
export function parseStep(text: string): Move[] | null {
  const compact = text
    .replace(/[\s()]/g, '')
    .replace(/[−–]/g, '-')
    .toUpperCase();
  if (!/^([ABC][+-])+$/.test(compact)) return null;
  return (compact.match(/../g) ?? []).map((move) => ({
    cylinder: move[0] as Cylinder,
    to: move[1] === '+' ? 1 : 0,
  }));
}

/** Follows the sequence once around; it must end where it began. */
export function planSequence(
  sequence: readonly string[],
): { ok: true; plan: Plan } | { ok: false; problem: PlanProblem } {
  const parsed = sequence.map(parseStep);
  const bad = parsed.indexOf(null);
  if (bad >= 0) return { ok: false, problem: { kind: 'syntax', step: bad } };
  const moves = parsed as Move[][];
  const cylinders = CYLINDERS.filter((c) => moves.some((s) => s.some((m) => m.cylinder === c)));

  // A cylinder that first retracts must be extended at the start.
  const start: Positions = {};
  for (const move of moves.flat()) start[move.cylinder] ??= 1 - move.to;

  const positions = { ...start };
  const steps: Step[] = [];
  for (const [index, step] of moves.entries()) {
    if (new Set(step.map((m) => m.cylinder)).size < step.length) {
      return { ok: false, problem: { kind: 'twice', step: index } };
    }
    const stuck = step.find((m) => positions[m.cylinder] === m.to);
    if (stuck) return { ok: false, problem: { kind: 'already', step: index, ...stuck } };
    const from = { ...positions };
    for (const move of step) positions[move.cylinder] = move.to;
    const previous = moves.at(index - 1) as Move[];
    steps.push({ moves: step, needs: previous.map(switchOf), from, to: { ...positions } });
  }
  const unfinished = cylinders.find((c) => positions[c] !== start[c]);
  if (unfinished) return { ok: false, problem: { kind: 'unfinished', cylinder: unfinished } };
  return { ok: true, plan: { cylinders, steps } };
}

/** Failed switches that keep a step from starting. */
export const blockedBy = (plan: Plan, step: number, failed: readonly string[]): Switch[] =>
  (plan.steps[step % plan.steps.length] as Step).needs.filter((name) => failed.includes(name));

/**
 * Where the motion that is at `position` has to stop: at the next step that a failed switch keeps
 * from starting. Position 2.5 is the middle of the third step; it grows on in the next cycles.
 */
export function stopAt(plan: Plan, position: number, failed: readonly string[]): number {
  const first = Math.ceil(position);
  for (let step = first; step < first + plan.steps.length; step++) {
    if (blockedBy(plan, step, failed).length > 0) return step;
  }
  return Infinity;
}

export type Motion = {
  mode: 'stopped' | 'step' | 'run';
  /** Position at the moment `at`. */
  position: number;
  /** Clock time, ms, so that two windows on one computer show the same. */
  at: number;
};

/** Position now. The motion needs no messages while it runs, only its beginning. */
export function positionAt(
  plan: Plan,
  { mode, position, at }: Motion,
  failed: readonly string[],
  stepTime: number,
  now: number,
): number {
  if (mode === 'stopped') return position;
  const whole = mode === 'step' ? Math.floor(position) + 1 : Infinity;
  const limit = Math.min(whole, stopAt(plan, position, failed));
  return Math.min(limit, position + Math.max(0, now - at) / 1000 / stepTime);
}

export type SequenceState = {
  /** Index of the step that moves, or of the next one while nothing moves. */
  step: number;
  moving: boolean;
  positions: Positions;
  /** Switches that a cylinder presses and that work. */
  pressed: Switch[];
  /** Directional valves keep their last position: cylinder → 1 extends, 0 retracts. */
  valves: Positions;
  /** Coils with a signal now. */
  signals: Move[];
};

export function stateAt(plan: Plan, position: number, failed: readonly string[]): SequenceState {
  const step = Math.floor(position) % plan.steps.length;
  const progress = position - Math.floor(position);
  const moving = progress > 0;
  const { from, to, moves } = plan.steps[step] as Step;
  const positions: Positions = {};
  for (const cylinder of plan.cylinders) {
    const [a, b] = [from[cylinder] as number, to[cylinder] as number];
    positions[cylinder] = a + (b - a) * progress;
  }
  const pressed = plan.cylinders
    .filter((c) => positions[c] === 0 || positions[c] === 1)
    .map((c) => switchOf({ cylinder: c, to: positions[c] as 0 | 1 }))
    .filter((name) => !failed.includes(name));
  return {
    step,
    moving,
    positions,
    pressed,
    valves: moving ? to : from,
    signals: moving ? moves : [],
  };
}
