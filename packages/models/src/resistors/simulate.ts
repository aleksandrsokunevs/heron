export type ResistorConfig = {
  circuit: 'single' | 'series' | 'parallel';
  /** V */
  voltage: number;
  /** Ω */
  r1: number;
  r2: number;
};

/** Voltage (V), current (A) and power (W) of one resistor or of the whole circuit. */
export type Branch = { voltage: number; current: number; power: number };
export type ResistorResult = {
  /** Resistance that the source sees, Ω. */
  total: number;
  source: Branch;
  r1: Branch;
  /** Null in a circuit with one resistor. */
  r2: Branch | null;
};

const branch = (voltage: number, current: number): Branch => ({
  voltage,
  current,
  power: voltage * current,
});

export function solveResistors({ circuit, voltage, r1, r2 }: ResistorConfig): ResistorResult {
  if (circuit === 'series') {
    const total = r1 + r2;
    const current = voltage / total;
    return {
      total,
      source: branch(voltage, current),
      r1: branch(current * r1, current),
      r2: branch(current * r2, current),
    };
  }
  const first = branch(voltage, voltage / r1);
  if (circuit === 'single') return { total: r1, source: first, r1: first, r2: null };
  const second = branch(voltage, voltage / r2);
  return {
    total: (r1 * r2) / (r1 + r2),
    source: branch(voltage, first.current + second.current),
    r1: first,
    r2: second,
  };
}
