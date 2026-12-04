import type { PidConfig } from './config.ts';

/** Derivative filter coefficient N in Kd·N·s / (s + N), 1/s. */
export const DERIVATIVE_FILTER_N = 10;
/** Hard limit on simulation length so that extreme configurations stay interactive. */
export const MAX_STEPS = 50_000;

export type Metrics = {
  /** Peak above the steady-state value, % of that value. */
  overshootPct: number;
  /** Time from 10 % to 90 % of the steady-state value; null if never reached. */
  riseTime10_90: number | null;
  /** Time after which y stays within ±2 % of the steady-state value; null if it does not settle. */
  settlingTime2pct: number | null;
  /** Setpoint minus y at the end of the simulation. */
  steadyStateError: number;
  /** Theoretical steady-state value of y, assuming the loop is stable. */
  finalValue: number;
};

export type PidSeries = { t: number[]; y: number[]; u: number[]; sp: number[]; metrics: Metrics };

export type SimulateOptions = {
  /** Only for demonstrating integrator windup in tests; lessons always use anti-windup. */
  antiWindup?: boolean;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

type Grid = { dt: number; steps: number; delaySteps: number };

/** Chooses dt so that the plant, dead time, loop gain and derivative filter are all resolved. */
function chooseGrid(cfg: PidConfig): Grid {
  const { tau, deadTime, duration } = cfg;
  let dt = Math.min(tau / 500, deadTime > 0 ? deadTime / 100 : Infinity);
  if (cfg.mode === 'closed') {
    const loopGain = cfg.plantGain * (cfg.kp + cfg.kd * DERIVATIVE_FILTER_N);
    dt = Math.min(dt, (0.02 * tau) / (1 + loopGain));
    if (cfg.kd > 0) dt = Math.min(dt, 0.1 / DERIVATIVE_FILTER_N);
  }
  dt = Math.max(dt, duration / MAX_STEPS);

  // The dead time must be a whole number of steps; below half a step it is negligible.
  const delaySteps = Math.round(deadTime / dt);
  if (delaySteps > 0) {
    dt = deadTime / delaySteps;
    return { dt, steps: Math.ceil(duration / dt - 1e-9), delaySteps };
  }
  const steps = Math.ceil(duration / dt - 1e-9);
  return { dt: duration / steps, steps, delaySteps };
}

/**
 * Step response of a first-order plant with dead time, G(s) = K / (τs + 1) · e^(−θs), controlled
 * by a parallel PID with filtered derivative, output limits and conditional-integration anti-windup.
 *
 * The plant is integrated exactly for a constant input. The controller uses backward Euler, and
 * without dead time the algebraic loop between y and u is solved in closed form, so a high gain
 * never produces numerical oscillations that the real system does not have.
 */
export function simulatePidStep(cfg: PidConfig, options: SimulateOptions = {}): PidSeries {
  const { antiWindup = true } = options;
  const { mode, kp, ki, kd, plantGain, tau, setpoint, uMin, uMax } = cfg;
  const { dt, steps, delaySteps } = chooseGrid(cfg);

  const t = new Array<number>(steps + 1);
  const y = new Array<number>(steps + 1);
  const u = new Array<number>(steps + 1);
  const sp = new Array<number>(steps + 1).fill(setpoint);

  const decay = Math.exp(-dt / tau);
  const inputGain = plantGain * -Math.expm1(-dt / tau);
  const filterTime = 1 / DERIVATIVE_FILTER_N;
  // Share of y[k] that depends on the u[k] being computed: none when the input is delayed.
  const directGain = delaySteps === 0 ? inputGain : 0;

  let integral = 0;
  let error = setpoint;
  // The setpoint jumps from 0 at t = 0, so the filtered derivative starts at its peak.
  let derivative = kd * DERIVATIVE_FILTER_N * setpoint;

  t[0] = 0;
  y[0] = 0;
  u[0] = mode === 'open' ? setpoint : clamp(kp * setpoint + derivative, uMin, uMax);

  for (let k = 1; k <= steps; k++) {
    t[k] = k * dt;
    // Mean of the delayed input over this step; nothing reaches the plant before the dead time.
    const from = k - 1 - delaySteps;
    const delayedInput =
      delaySteps > 0 && from >= 0 ? ((u[from] as number) + (u[from + 1] as number)) / 2 : 0;
    const yFree = decay * (y[k - 1] as number) + (inputGain - directGain) * delayedInput;

    let output = setpoint;
    if (mode === 'closed') {
      // u = gain · e[k] + carried, with e[k] = setpoint − yFree − directGain · u
      const solve = (integralGain: number) => {
        const derivativeGain = kd / (filterTime + dt);
        const gain = kp + integralGain + derivativeGain;
        const carried =
          integral + (filterTime * derivative) / (filterTime + dt) - derivativeGain * error;
        return (gain * (setpoint - yFree) + carried) / (1 + gain * directGain);
      };
      const errorFor = (value: number) => setpoint - yFree - directGain * value;

      const wanted = solve(ki * dt);
      output = clamp(wanted, uMin, uMax);
      let nextError = errorFor(output);
      const pushesFurther = (wanted > uMax && nextError > 0) || (wanted < uMin && nextError < 0);
      if (antiWindup && pushesFurther) {
        output = clamp(solve(0), uMin, uMax);
        nextError = errorFor(output);
      } else {
        integral += ki * dt * nextError;
      }
      derivative = (filterTime * derivative + kd * (nextError - error)) / (filterTime + dt);
      error = nextError;
    }
    u[k] = output;
    y[k] = yFree + directGain * output;
  }

  return { t, y, u, sp, metrics: computeMetrics(t, y, setpoint, steadyState(cfg)) };
}

/** Steady-state value of y for a stable loop, including the effect of output limits. */
export function steadyState(cfg: PidConfig): number {
  const { mode, kp, ki, plantGain, setpoint, uMin, uMax } = cfg;
  if (mode === 'open') return plantGain * setpoint;
  const u = ki > 0 ? setpoint / plantGain : (kp * setpoint) / (1 + kp * plantGain);
  return plantGain * clamp(u, uMin, uMax);
}

function computeMetrics(t: number[], y: number[], setpoint: number, finalValue: number): Metrics {
  const last = y.length - 1;
  const end = y[last] as number;
  const steadyStateError = setpoint - end;
  if (finalValue <= 0) {
    return {
      overshootPct: 0,
      riseTime10_90: null,
      settlingTime2pct: null,
      steadyStateError,
      finalValue,
    };
  }

  let peak = 0;
  let lastOutside = -1;
  for (let k = 0; k <= last; k++) {
    const value = y[k] as number;
    if (value > peak) peak = value;
    if (Math.abs(value - finalValue) > 0.02 * finalValue) lastOutside = k;
  }

  const crossing = (level: number): number | null => {
    const k = y.findIndex((value) => value >= level);
    if (k < 1) return null;
    const [y0, y1, t0, t1] = [y[k - 1], y[k], t[k - 1], t[k]] as [number, number, number, number];
    return t0 + ((level - y0) / (y1 - y0)) * (t1 - t0);
  };
  const t10 = crossing(0.1 * finalValue);
  const t90 = crossing(0.9 * finalValue);

  // An oscillation may be passing through the band just as the simulation ends, so y must have
  // stayed inside for the last 5 % of the time before it counts as settled.
  const settled = lastOutside < 0.95 * last;

  return {
    overshootPct: Math.max(0, ((peak - finalValue) / finalValue) * 100),
    riseTime10_90: t10 !== null && t90 !== null ? t90 - t10 : null,
    settlingTime2pct: settled ? (t[lastOutside + 1] as number) : null,
    steadyStateError,
    finalValue,
  };
}
