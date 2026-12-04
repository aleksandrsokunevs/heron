import { z } from 'zod';
import { createTranslator, formatNumber } from '../i18n.ts';
import { PID_PARAM_NAMES, PID_PARAMS, resolvePidConfig, type PidParam } from './config.ts';

const t = createTranslator({
  range: 'jābūt {min}–{max}',
  limits: 'uMin jābūt mazākam par uMax',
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
