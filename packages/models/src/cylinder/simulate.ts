// Double-acting cylinder in steady motion: chamber pressures and speed where the forces and the
// air flows are in balance. Flow according to ISO 6358. Acceleration and tubes are left out.

/** Atmospheric pressure, Pa; also the reference pressure of the flow, close to ISO 6358. */
export const P0 = 1e5;
/** Critical pressure ratio of a valve. */
const B = 0.3;
/** Part of the geometric opening that the air really uses. */
const CONTRACTION = 0.7;
/** Sonic conductance per effective area of an ideal nozzle, m/(s·Pa), at 20 °C. */
const CONDUCTANCE = 1.99e-3;

export type CylinderConfig = {
  direction: 'extend' | 'retract';
  /** Above atmospheric, bar. */
  pressure: number;
  /** Piston and rod diameter, stroke, mm. */
  piston: number;
  rod: number;
  stroke: number;
  /** Nominal bore of the valve, mm. */
  valve: number;
  /** Opening of the exhaust throttle, % of the flow through the valve. */
  throttle: number;
  /** Force against the motion, N. */
  load: number;
  /** Force lost to friction, % of the theoretical force. */
  friction: number;
};

export type CylinderResult = {
  /** Area under pressure, mm². */
  area: number;
  /** F = p · A, N. */
  force: number;
  /** After friction, N. */
  usableForce: number;
  /** m/s; 0 if the load is too heavy. */
  speed: number;
  /** For the whole stroke, s; null if it does not move. */
  time: number | null;
};

/** Sonic conductance of a bore, m³/(s·Pa). */
export const conductance = (boreMm: number): number =>
  CONDUCTANCE * CONTRACTION * (Math.PI / 4) * (boreMm / 1000) ** 2;

/** Flow relative to the sonic flow at the same inlet pressure. */
export function flowFactor(ratio: number): number {
  if (ratio <= B) return 1;
  return ratio >= 1 ? 0 : Math.sqrt(1 - ((ratio - B) / (1 - B)) ** 2);
}

/** Finds where a falling function becomes negative. */
function bisect(f: (x: number) => number, low: number, high: number): number {
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2;
    if (f(middle) > 0) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

export function simulateCylinder(cfg: CylinderConfig): CylinderResult {
  const full = (Math.PI / 4) * (cfg.piston / 1000) ** 2;
  const ring = full - (Math.PI / 4) * (cfg.rod / 1000) ** 2;
  const extending = cfg.direction === 'extend';
  const [inlet, outlet] = extending ? [full, ring] : [ring, full];

  const gauge = cfg.pressure * 1e5;
  const supply = gauge + P0;
  const force = gauge * inlet;
  const usableForce = force * (1 - cfg.friction / 100);
  const resistance = cfg.load + (force - usableForce);

  const valve = conductance(cfg.valve);
  const exhaust = valve * (cfg.throttle / 100);

  /** Pressure in the filling chamber at a speed. */
  const fillPressure = (speed: number) =>
    supply * bisect((r) => valve * P0 * flowFactor(r) - r * inlet * speed, 0, 1);
  /** Pressure that pushes the air out at a speed; at the highest speed the outlet is choked. */
  const exhaustPressure = (speed: number) => {
    const flow = Math.min(1, (outlet * speed) / (exhaust * P0));
    return P0 / (B + (1 - B) * Math.sqrt(1 - flow ** 2));
  };
  const surplus = (speed: number) =>
    fillPressure(speed) * inlet -
    exhaustPressure(speed) * outlet -
    P0 * (inlet - outlet) -
    resistance;

  const highest = (exhaust * P0) / outlet;
  const moves = usableForce > cfg.load;
  const speed = !moves ? 0 : surplus(highest) >= 0 ? highest : bisect(surplus, 0, highest);
  return {
    area: inlet * 1e6,
    force,
    usableForce,
    speed,
    time: moves ? cfg.stroke / 1000 / speed : null,
  };
}
