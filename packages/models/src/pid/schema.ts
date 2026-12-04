import { z } from 'zod';
import { createTranslator, formatNumber } from '../i18n.ts';
import {
  paramLimits,
  PID_PARAM_NAMES,
  PID_PARAMS,
  resolvePidConfig,
  type PidConfigInput,
  type PidParam,
  type PidRanges,
} from './config.ts';

// Zod can compile schemas with eval, and tests for it. The security policy of the site forbids eval.
z.config({ jitless: true });

const t = createTranslator({
  range: 'jābūt {min}–{max}',
  limits: 'uMin jābūt mazākam par uMax',
  rangeOrder: 'min jābūt mazākam par max',
  outside: 'sākuma vērtība {value} ir ārpus slīdņa robežām {min}–{max}',
});

function param(name: PidParam) {
  const { min, max } = PID_PARAMS[name];
  const message = t('range', { min: formatNumber(min), max: formatNumber(max) });
  return z.number().min(min, message).max(max, message).optional();
}

export const pidConfigSchema = z
  .strictObject({
    mode: z.enum(['closed', 'open']).optional(),
    kp: param('kp'),
    ki: param('ki'),
    kd: param('kd'),
    plantGain: param('plantGain'),
    tau: param('tau'),
    deadTime: param('deadTime'),
    setpoint: param('setpoint'),
    uMin: param('uMin'),
    uMax: param('uMax'),
    duration: param('duration'),
  })
  .superRefine((input, ctx) => {
    const { uMin, uMax } = resolvePidConfig(input);
    if (uMin >= uMax) ctx.addIssue({ code: 'custom', path: ['uMax'], message: t('limits') });
  });

export const pidParamSchema = z.enum(PID_PARAM_NAMES);

function range(name: PidParam) {
  return z
    .strictObject({ min: param(name), max: param(name) })
    .superRefine((value, ctx) => {
      const { min, max } = paramLimits(name, { [name]: value });
      if (min >= max) ctx.addIssue({ code: 'custom', message: t('rangeOrder') });
    })
    .optional();
}

export const pidRangesSchema = z.strictObject({
  kp: range('kp'),
  ki: range('ki'),
  kd: range('kd'),
  plantGain: range('plantGain'),
  tau: range('tau'),
  deadTime: range('deadTime'),
  setpoint: range('setpoint'),
  uMin: range('uMin'),
  uMax: range('uMax'),
  duration: range('duration'),
});

/** The initial values, including defaults, must be reachable with the narrowed sliders. */
export function valuesOutsideRanges(
  input: PidConfigInput,
  ranges: PidRanges,
): { name: PidParam; message: string }[] {
  const config = resolvePidConfig(input);
  return PID_PARAM_NAMES.flatMap((name) => {
    const { min, max } = paramLimits(name, ranges);
    const value = config[name];
    if (!ranges[name] || min >= max || (value >= min && value <= max)) return [];
    const text = { value: formatNumber(value), min: formatNumber(min), max: formatNumber(max) };
    return [{ name, message: t('outside', text) }];
  });
}
