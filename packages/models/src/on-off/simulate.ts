export type OnOffConfig = {
  setpoint: number;
  /** Full width: the heater switches at setpoint ± hysteresis / 2. */
  hysteresis: number;
  ambient: number;
  /** How much above ambient the heater can keep the object, K. */
  heating: number;
  tau: number;
  deadTime: number;
  duration: number;
};

export type OnOffMetrics = {
  /** Lowest and highest temperature of the last whole cycle; null if there was none. */
  low: number | null;
  high: number | null;
  /** Time between two switch-on moments, s. */
  period: number | null;
  /** Part of the cycle with the heater on, 0–1. */
  duty: number | null;
};

export type OnOffSeries = {
  t: number[];
  /** Temperature, °C. */
  y: number[];
  /** Times when the heater is on: [from, to], s. */
  on: [number, number][];
  metrics: OnOffMetrics;
};

const SAMPLES = 600;

/**
 * First-order object with dead time and a two-position regulator with hysteresis.
 * The heater power is constant between two events, so every piece has an exact solution.
 */
export function simulateOnOff(cfg: OnOffConfig): OnOffSeries {
  const { setpoint, hysteresis, ambient, heating, tau, deadTime, duration } = cfg;
  const upper = setpoint + hysteresis / 2;
  const lower = setpoint - hysteresis / 2;

  let time = 0;
  let temperature = ambient;
  /** What the regulator commands, and what has reached the object after the dead time. */
  let command = ambient < upper;
  let power = command && deadTime === 0;
  const pending: { time: number; power: boolean }[] =
    command && deadTime > 0 ? [{ time: deadTime, power: true }] : [];

  /** Moments when the command changes. */
  const switches: number[] = command ? [0] : [];
  const turns: { time: number; y: number }[] = [];
  const t = [0];
  const y = [temperature];

  const target = () => ambient + (power ? heating : 0);
  const after = (dt: number) => target() + (temperature - target()) * Math.exp(-dt / tau);
  /** Time until the regulator switches, if the power stays as it is. */
  const untilSwitch = () => {
    const threshold = command ? upper : lower;
    if (command ? temperature >= threshold : temperature <= threshold) return 0;
    const ratio = (temperature - target()) / (threshold - target());
    return ratio > 1 ? tau * Math.log(ratio) : Infinity;
  };

  let sample = 1;
  while (time < duration) {
    const toSwitch = time + untilSwitch();
    const toPower = pending[0]?.time ?? Infinity;
    const end = Math.min(toSwitch, toPower, duration);
    for (; sample <= SAMPLES && (sample * duration) / SAMPLES < end; sample++) {
      const at = (sample * duration) / SAMPLES;
      if (at > time) {
        t.push(at);
        y.push(after(at - time));
      }
    }
    temperature = toSwitch === end ? (command ? upper : lower) : after(end - time);
    time = end;
    t.push(time);
    y.push(temperature);
    if (time >= duration) break;
    if (toSwitch === end) {
      command = !command;
      switches.push(time);
      pending.push({ time: time + deadTime, power: command });
    }
    while (pending[0] && pending[0].time <= time) {
      power = (pending.shift() as { power: boolean }).power;
      turns.push({ time, y: temperature });
    }
  }

  // The commands alternate and start with "on".
  const on: [number, number][] = [];
  for (let i = 0; i < switches.length; i += 2) {
    on.push([switches[i] as number, switches[i + 1] ?? duration]);
  }
  return { t, y, on, metrics: measure(on, turns) };
}

function measure(
  on: readonly [number, number][],
  turns: readonly { time: number; y: number }[],
): OnOffMetrics {
  const [previous, last] = [on.at(-2), on.at(-1)];
  // The first cycle starts cold; only a later one shows how the temperature keeps swinging.
  if (!previous || !last || on.length < 3) {
    return { low: null, high: null, period: null, duty: null };
  }
  const period = last[0] - previous[0];
  const cycle = turns.slice(-3).map((turn) => turn.y);
  return {
    low: Math.min(...cycle),
    high: Math.max(...cycle),
    period,
    duty: (previous[1] - previous[0]) / period,
  };
}
