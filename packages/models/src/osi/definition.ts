import { describeParams } from '../describe.ts';
import { createTranslator } from '../i18n.ts';
import { fillIn, type ModelDefinition, type ParamModel } from '../params.ts';

const t = createTranslator({
  title: 'OSI iekapsulēšana',
  intro:
    'Modelis "osi" soli pa solim rāda, kā ziņojums iet no sūtītāja lietotnes uz leju līdz fiziskajam slānim, pa vadu pie saņēmēja un uz augšu līdz tā lietotnei. Sūtot katrs slānis pievieno savu galveni (TCP vai UDP, IP, Ethernet ar kontrolsummu), saņemot to noņem. Rāda datu vienības nosaukumu (dati, segments vai datagramma, pakete, kadrs, biti), izmēru baitos un galveņu daļu. Lietotnes slānis apvieno OSI 7.–5. slāni.',
  notes:
    'Laukā "message" ir sūtāmais teksts (līdz {max} zīmēm), piemēram, "Sveiki!". Adreses un porti ir paraugs: 192.168.1.10 → 10.0.0.5, TCP uz portu 80, UDP uz portu 53. Ja pakete ir īsāka par 46 baitiem, Ethernet to papildina līdz 64 baitu kadram.',
});

export const MAX_MESSAGE = 40;
export const DEFAULT_MESSAGE = 'Sveiki!';

export const OSI_PARAMS = {
  stepTime: { default: 1.5, min: 0.5, max: 5, step: 0.1 },
} as const;

export const OSI_CHOICES = {
  protocol: {
    label: 'Transporta protokols',
    options: { tcp: 'TCP (tīmeklis, ports 80)', udp: 'UDP (DNS, ports 53)' },
    free: true,
  },
} as const;

export type OsiConfigInput = {
  message?: string | undefined;
  protocol?: 'tcp' | 'udp' | undefined;
  stepTime?: number | undefined;
};

export const osiParams: ParamModel = {
  params: OSI_PARAMS,
  choices: OSI_CHOICES,
  resolve: (input) => fillIn(OSI_PARAMS, OSI_CHOICES, input),
  text: () => ({ label: 'Viena soļa ilgums', symbol: 't', unit: 's' }),
  active: () => ['stepTime'],
};

export const osi: ModelDefinition = {
  model: 'osi',
  title: t('title'),
  area: 'it',
  paramsOf: () => osiParams,
  preset: { config: { message: DEFAULT_MESSAGE } },
  describe: () => describeParams(t('intro'), osiParams, t('notes', { max: MAX_MESSAGE })),
};
