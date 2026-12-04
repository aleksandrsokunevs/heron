export type RcRlConfig = {
  circuit: 'rc' | 'rl';
  /** "on": the source is connected at t = 0. "off": the charged part discharges through R. */
  action: 'on' | 'off';
  /** V */
  voltage: number;
  /** kΩ, with the capacitor. */
  resistance: number;
  /** µF */
  capacitance: number;
  /** Ω, with the coil. */
  coilResistance: number;
  /** mH */
  inductance: number;
  /** ms */
  duration: number;
};

export type RcRlSeries = {
  /** ms */
  t: number[];
  /** Voltage of the capacitor or coil, V. */
  voltage: number[];
  /** mA; negative while the capacitor discharges. */
  current: number[];
  /** Time constant, ms. */
  tau: number;
  /** Highest current, mA. */
  maxCurrent: number;
};

const SAMPLES = 400;

/** Time constant: R·C or L/R, ms. */
export const timeConstant = (cfg: RcRlConfig): number =>
  cfg.circuit === 'rc' ? cfg.resistance * cfg.capacitance : cfg.inductance / cfg.coilResistance;

/** Voltage (V) and current (mA) of the capacitor or coil at a time (ms); exact solution. */
export function rcRlAt(cfg: RcRlConfig, time: number): { voltage: number; current: number } {
  const fading = Math.exp(-time / timeConstant(cfg));
  const on = cfg.action === 'on';
  if (cfg.circuit === 'rc') {
    const current = (cfg.voltage / cfg.resistance) * fading;
    return on
      ? { voltage: cfg.voltage * (1 - fading), current }
      : { voltage: cfg.voltage * fading, current: -current };
  }
  const steady = (cfg.voltage / cfg.coilResistance) * 1000;
  return on
    ? { voltage: cfg.voltage * fading, current: steady * (1 - fading) }
    : { voltage: -cfg.voltage * fading, current: steady * fading };
}

export function simulateRcRl(cfg: RcRlConfig): RcRlSeries {
  const t = Array.from({ length: SAMPLES + 1 }, (_, i) => (i * cfg.duration) / SAMPLES);
  const points = t.map((time) => rcRlAt(cfg, time));
  const current = points.map((p) => p.current);
  return {
    t,
    voltage: points.map((p) => p.voltage),
    current,
    tau: timeConstant(cfg),
    maxCurrent:
      cfg.circuit === 'rc'
        ? cfg.voltage / cfg.resistance
        : (cfg.voltage / cfg.coilResistance) * 1000,
  };
}
