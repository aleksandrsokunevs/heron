/** Single source of truth for PID parameter defaults, limits and slider steps. */
export const PID_PARAMS = {
  kp: { default: 1, min: 0, max: 50, step: 0.1 },
  ki: { default: 0, min: 0, max: 20, step: 0.01 },
  kd: { default: 0, min: 0, max: 20, step: 0.1 },
  plantGain: { default: 1, min: 0.1, max: 10, step: 0.1 },
  tau: { default: 5, min: 0.1, max: 100, step: 0.1 },
  deadTime: { default: 0, min: 0, max: 50, step: 0.1 },
  setpoint: { default: 1, min: 0.1, max: 100, step: 0.1 },
  uMin: { default: -10, min: -1000, max: 0, step: 1 },
  uMax: { default: 10, min: 0, max: 1000, step: 1 },
  /** Default depends on tau and deadTime, see `defaultDuration`. */
  duration: { default: undefined, min: 1, max: 1000, step: 1 },
} as const;

export type PidParam = keyof typeof PID_PARAMS;
export const PID_PARAM_NAMES = Object.keys(PID_PARAMS) as PidParam[];

export type ParamRange = { min?: number | undefined; max?: number | undefined };
/** Narrower limits chosen by the lesson, so that the useful values fill the whole slider. */
export type PidRanges = { [K in PidParam]?: ParamRange | undefined };

export function paramLimits(name: PidParam, ranges: PidRanges = {}): { min: number; max: number } {
  const { min, max } = PID_PARAMS[name];
  return { min: ranges[name]?.min ?? min, max: ranges[name]?.max ?? max };
}

/** "closed": PID loop. "open": plant only, its input is `setpoint`. */
export type PidMode = 'closed' | 'open';

export type PidConfig = { mode: PidMode } & Record<PidParam, number>;
export type PidConfigInput = { [K in keyof PidConfig]?: PidConfig[K] | undefined };

export function defaultDuration(tau: number, deadTime: number): number {
  const { min, max } = PID_PARAMS.duration;
  return Math.min(max, Math.max(min, 10 * tau + deadTime));
}

/** Fills in defaults. Assumes the values that are present are already validated. */
export function resolvePidConfig(input: PidConfigInput = {}): PidConfig {
  const tau = input.tau ?? PID_PARAMS.tau.default;
  const deadTime = input.deadTime ?? PID_PARAMS.deadTime.default;
  return {
    mode: input.mode ?? 'closed',
    kp: input.kp ?? PID_PARAMS.kp.default,
    ki: input.ki ?? PID_PARAMS.ki.default,
    kd: input.kd ?? PID_PARAMS.kd.default,
    plantGain: input.plantGain ?? PID_PARAMS.plantGain.default,
    tau,
    deadTime,
    setpoint: input.setpoint ?? PID_PARAMS.setpoint.default,
    uMin: input.uMin ?? PID_PARAMS.uMin.default,
    uMax: input.uMax ?? PID_PARAMS.uMax.default,
    duration: input.duration ?? defaultDuration(tau, deadTime),
  };
}
