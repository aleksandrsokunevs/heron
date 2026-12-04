import { createTranslator } from '../i18n.ts';
import type { PidParam } from './config.ts';

const dictionary = {
  'param.kp': 'Proporcionālais koeficients',
  'param.ki': 'Integrālais koeficients',
  'param.kd': 'Diferenciālais koeficients',
  'param.plantGain': 'Objekta pastiprinājums',
  'param.tau': 'Objekta laika konstante',
  'param.deadTime': 'Aizkave',
  'param.setpoint': 'Uzdevums',
  'param.uMin': 'Izejas apakšējā robeža',
  'param.uMax': 'Izejas augšējā robeža',
  'param.duration': 'Simulācijas ilgums',
  'param.input': 'Ieejas lēciens',
  'controls.valueOf': '{name}, skaitļa ievade',
  'controls.group': 'Modeļa parametri',
  'controls.locked': 'Nemainīgie parametri',
  'controls.showOutput': 'Rādīt regulatora izeju u(t)',
  'controls.reset': 'Atiestatīt',
  'controls.compare': 'Salīdzināt',
  'controls.compareHint': 'Iesaldē pašreizējo līkni pelēkā krāsā',
  'controls.clearCompare': 'Noņemt salīdzinājumu',
  'chart.time': 'Laiks t, s',
  'chart.y': 'Izeja y(t)',
  'chart.sp': 'Uzdevums',
  'chart.input': 'Ieeja u',
  'chart.u': 'Regulatora izeja u(t)',
  'chart.frozen': 'Iesaldētā līkne',
  'chart.label':
    'Grafiks: izeja y(t) {duration} sekundēs. Uzdevums {setpoint}, vērtība beigās {end}, lielākā vērtība {peak}.',
  'metrics.title': 'Rādītāji',
  'metrics.overshoot': 'Pārregulēšana',
  'metrics.rise': 'Kāpuma laiks (10–⁠90 %)',
  'metrics.settling': 'Nostabilizēšanās laiks (±2 %)',
  'metrics.error': 'Nostabilizētā kļūda',
  'metrics.final': 'Nostabilizētā vērtība',
  'metrics.before': 'iepriekš {value}',
  'metrics.notReached': 'netiek sasniegts',
  'metrics.notSettled': 'nenostabilizējas',
  'metrics.tooShort': 'vēl nav zināma',
  'describe.intro':
    'Modelis "pid-step" rāda pirmās kārtas objekta ar aizkavi, G(s) = K / (τs + 1) · e^(−θs), reakciju uz uzdevuma lēcienu no 0. Režīmā "closed" objektu vada paralēls PID regulators ar atvasinājuma filtru (N = 10), izejas ierobežojumu un anti-windup. Režīmā "open" regulatora nav: objekta ieeja ir setpoint. Rāda y(t), uzdevumu, pēc izvēles u(t), pārregulēšanu, kāpuma laiku, nostabilizēšanās laiku un nostabilizēto kļūdu.',
  'describe.params': 'Parametri (noklusējums; robežas):',
  'describe.defaultDuration': '10·tau + deadTime, ne vairāk par {max}',
  'describe.locked':
    'Laukā "locked" uzskaita parametrus, kurus skolēns nedrīkst mainīt. Laukā "ranges" var sašaurināt slīdņu robežas, piemēram, {"kp": {"max": 10}}; sākuma vērtībai jābūt šajās robežās. uMin jābūt mazākam par uMax.',
};

export const t = createTranslator(dictionary);

export const PARAM_TEXT: Record<PidParam, { symbol: string; unit: string }> = {
  kp: { symbol: 'Kp', unit: '' },
  ki: { symbol: 'Ki', unit: 's⁻¹' },
  kd: { symbol: 'Kd', unit: 's' },
  plantGain: { symbol: 'K', unit: '' },
  tau: { symbol: 'τ', unit: 's' },
  deadTime: { symbol: 'θ', unit: 's' },
  setpoint: { symbol: 'sp', unit: '' },
  uMin: { symbol: 'uMin', unit: '' },
  uMax: { symbol: 'uMax', unit: '' },
  duration: { symbol: 'T', unit: 's' },
};
