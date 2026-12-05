// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ModelElement } from './element.ts';
import './elements.ts';
import { MODEL_IDS, MODELS, type ModelId, type ValuesInput } from './registry.ts';

async function mount(model: ModelId, config: ValuesInput = {}, extra: object = {}) {
  const element = document.createElement(`heron-${model}`) as ModelElement<unknown>;
  Object.assign(element, { config, ...extra });
  document.body.append(element);
  await element.updateComplete;
  const root = element.renderRoot as ShadowRoot;
  const find = <T extends Element = HTMLElement>(selector: string) =>
    root.querySelector<T>(selector) as T;
  return {
    element,
    root,
    find,
    metric: (name: string) => find(`[data-metric=${name}] dd`)?.textContent,
    async set(name: string, value: string) {
      const input = find<HTMLInputElement>(`[data-param=${name}] [type=range]`);
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await element.updateComplete;
    },
    async click(selector: string) {
      find(selector).click();
      await element.updateComplete;
    },
  };
}

afterEach(() => document.body.replaceChildren());

describe.each(MODEL_IDS)('%s', (model) => {
  it('shows its preset and describes every parameter', async () => {
    const { config, locked = [], ranges = {} } = MODELS[model].preset;
    const { element, root } = await mount(model, config, { locked, ranges });
    expect(root.querySelector('.view')?.textContent?.trim()).not.toBe('');
    expect(root.textContent).not.toMatch(/undefined|NaN|Infinity/);
    const text = element.describe();
    expect(text).toContain(`"${model}"`);
    for (const name of Object.keys(MODELS[model].paramsOf({})?.params ?? {})) {
      expect(text).toContain(`- ${name}: `);
    }
  });
});

describe('<heron-on-off>', () => {
  it('a wider hysteresis switches less often', async () => {
    const m = await mount('on-off', { deadTime: 0 });
    expect(m.metric('swing')).toBe('4 K');
    const before = Number.parseInt(m.metric('frequency') ?? '');
    await m.click('[data-action=compare]');
    await m.set('hysteresis', '8');
    expect(m.metric('swing')).toBe('8 K');
    expect(Number.parseInt(m.metric('frequency') ?? '')).toBeLessThan(before);
    expect(m.find('[data-metric=swing] .before').textContent).toContain('4 K');
  });

  it('explains why there are no cycles', async () => {
    const m = await mount('on-off', { heating: 30 });
    expect(m.find('.remark').textContent).toContain('neslēdzas');
  });
});

describe('<heron-cylinder>', () => {
  it('shows force and time, and the learner may turn the direction', async () => {
    const m = await mount('cylinder');
    expect(m.metric('force')).toBe('483 N');
    await m.click('input[value=retract]');
    expect(m.metric('force')).toBe('415 N');
    const locked = await mount('cylinder', {}, { locked: ['direction'] });
    expect(locked.find('input[value=retract]')).toBeNull();
  });

  it('does not accept a rod as thick as the piston', async () => {
    const m = await mount('cylinder', { piston: 20 });
    await m.set('rod', '25');
    expect(m.find<HTMLInputElement>('[data-param=rod] [type=number]').value).toBe('12');
  });

  it('says when the load is too heavy', async () => {
    const m = await mount('cylinder', { load: 1000 });
    expect(m.metric('time')).toBe('nekustas');
  });
});

describe('<heron-resistors>', () => {
  it('shows the voltages of a divider', async () => {
    const m = await mount('resistors', { circuit: 'series' });
    expect(m.metric('total')).toBe('3 kΩ');
    expect(m.metric('current')).toBe('4 mA');
    const values = [...m.root.querySelectorAll('.drawing .value')].map((v) => v.textContent);
    expect(values).toEqual(['4 V', '4 mA', '16 mW', '8 V', '4 mA', '32 mW']);
  });

  it('has one slider less with one resistor', async () => {
    const m = await mount('resistors', { circuit: 'single' });
    expect(m.find('[data-param=r2]')).toBeNull();
  });
});

describe('<heron-cidr>', () => {
  it('shows the subnet and its bits', async () => {
    const m = await mount('cidr', { a: 192, b: 168, c: 10, d: 37, prefix: 26 });
    expect(m.metric('network')).toBe('192.168.10.0/26');
    expect(m.metric('broadcast')).toBe('192.168.10.63');
    expect(m.metric('hosts')).toBe('62');
    expect(m.metric('mask')).toBe('255.255.255.192');
    const mask = m.find('[data-row=mask]');
    expect(mask.querySelector('.net')?.textContent).toBe('11111111.11111111.11111111.11');
    expect(mask.querySelector('.host')?.textContent).toBe('000000');
  });

  it('moves the line between network and host with the prefix', async () => {
    const m = await mount('cidr', { a: 10, b: 0, c: 0, d: 1, prefix: 8 });
    expect(m.find('[data-row=mask] .net')?.textContent).toBe('11111111');
    await m.set('prefix', '16');
    expect(m.find('[data-row=mask] .net')?.textContent).toBe('11111111.11111111');
    expect(m.metric('hosts')).toBe('65\u00a0534');
  });
});

describe('<heron-rc-rl>', () => {
  it('shows the time constant and 63 %', async () => {
    const m = await mount('rc-rl');
    expect([m.metric('tau'), m.metric('after')]).toEqual(['1 s', '3,161 V']);
    const rl = await mount('rc-rl', { circuit: 'rl' });
    expect([rl.metric('tau'), rl.metric('after')]).toEqual(['10 ms', '316,1 mA']);
  });

  it('keeps the time axis while a slider moves, so that the curve visibly changes', async () => {
    const m = await mount('rc-rl');
    const before = m.find('.plot path.y').getAttribute('d');
    await m.set('capacitance', '200');
    expect(m.metric('tau')).toBe('2 s');
    expect(m.find('.plot path.y').getAttribute('d')).not.toBe(before);
  });
});

describe('<heron-sequence>', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const wait = async (m: Awaited<ReturnType<typeof mount>>, seconds: number) => {
    vi.setSystemTime(Date.now() + seconds * 1000);
    m.element.requestUpdate();
    await m.element.updateComplete;
  };
  const status = (m: Awaited<ReturnType<typeof mount>>) => m.find('.status').textContent;

  it('makes one step at a time', async () => {
    const m = await mount('sequence');
    expect(status(m)).toBe('Gatavs 1. solim (A+): nospiests a0');
    await m.click('[data-action=step]');
    await wait(m, 0.5);
    expect(status(m)).toBe('1. solis: A+');
    await wait(m, 1);
    expect(status(m)).toBe('Gatavs 2. solim (B+): nospiests a1');
  });

  it('stops at a failed switch and goes on when it is repaired', async () => {
    const m = await mount('sequence', { failed: ['b1'] });
    await m.click('[data-action=run]');
    await wait(m, 10);
    expect(status(m)).toContain('Secība stāv. 3. solim (B−) vajag signālu no b1');
    await m.click('input[name=b1]');
    await wait(m, 0.5);
    expect(status(m)).toBe('3. solis: B−');
  });

  it('a switch or slider changed after a step does not start the next one', async () => {
    const m = await mount('sequence');
    await m.click('[data-action=step]');
    await wait(m, 2);
    await m.click('input[name=b0]');
    await m.set('stepTime', '2');
    await wait(m, 1);
    expect(status(m)).toContain('Gatavs 2. solim');
  });

  it('a second window shows the same without messages while it moves', async () => {
    const [a, b] = [await mount('sequence'), await mount('sequence')];
    const views: unknown[] = [];
    a.element.addEventListener('heron-model-change', (event) => {
      views.push((event as CustomEvent).detail);
      b.element.view = structuredClone((event as CustomEvent).detail);
    });
    await a.click('[data-action=run]');
    await wait(a, 2.5);
    await wait(b, 0);
    expect(views).toHaveLength(1);
    expect(status(b)).toBe(status(a));
    expect(status(b)).toBe('3. solis: B−');
  });
});

describe('<heron-osi>', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const wait = async (m: Awaited<ReturnType<typeof mount>>, seconds: number) => {
    vi.setSystemTime(Date.now() + seconds * 1000);
    m.element.requestUpdate();
    await m.element.updateComplete;
  };
  const status = (m: Awaited<ReturnType<typeof mount>>) => m.find('.status').textContent;

  it('adds one header with each step down', async () => {
    const m = await mount('osi', { message: 'Sveiki!', stepTime: 1 });
    expect(status(m)).toBe(
      'Sūtītājs, 7–5 lietotnes slānis. Lietotne nodod datus "Sveiki!". Dati, 7 B.',
    );
    await m.click('[data-action=step]');
    await wait(m, 0.5);
    // Halfway the status still tells where the data was.
    expect(m.metric('pdu')).toBe('Dati');
    await wait(m, 1);
    expect(status(m)).toContain('Pievienota TCP galvene (20 B). Segments, 27 B.');
    expect(m.find('[data-header=TCP] dd').textContent).toContain('mērķa ports 80');
    expect(m.find('[data-header=TCP]').className).toBe('has');
    expect(m.find('[data-header=IP]').className).toBe('absent');
    expect(m.find<HTMLButtonElement>('[data-action=step]').disabled).toBe(false);
  });

  it('pads a short frame and takes the headers off at the receiver', async () => {
    const m = await mount('osi', { message: 'Sveiki!', protocol: 'udp', stepTime: 1 });
    await m.click('[data-action=run]');
    await wait(m, 3);
    expect(m.metric('pdu')).toBe('Kadrs');
    expect(m.metric('size')).toBe('64 B');
    expect(m.find('[data-header=Ethernet] dd').textContent).toContain('papildinājums 11 B');
    await wait(m, 4);
    expect(status(m)).toContain('Saņēmējs, 3 tīkla slānis. Ethernet galvene noņemta.');
    await wait(m, 10);
    expect(status(m)).toContain('UDP galvene noņemta, lietotne saņem "Sveiki!"');
    expect(m.find<HTMLButtonElement>('[data-action=step]').disabled).toBe(true);
    expect(m.find('[data-action=run]').textContent?.trim()).toBe('Palaist');
  });
});

describe('<heron-calculator>', () => {
  const { config } = MODELS.calculator.preset;

  it('calculates with the units of the lesson', async () => {
    const m = await mount('calculator', config);
    expect(m.metric('result')).toBe('482,5 N');
    await m.set('D', '50');
    expect(m.metric('result')).toBe('1178 N');
  });

  it('draws the formula with letters and with values', async () => {
    const m = await mount('calculator', config);
    const [letters, values] = [...m.root.querySelectorAll('math')].map((math) =>
      math.textContent?.replace(/\s/g, ''),
    );
    expect(letters).toBe('F=p·π·D24');
    expect(values).toBe('F=6bar·π·(32mm)24');
  });

  it('survives an unfinished formula', async () => {
    const m = await mount('calculator', { ...config, formula: 'p *' });
    expect(m.find('.remark').textContent).toBe('Formula nav derīga.');
  });
});

describe('<heron-find-error>', () => {
  const config = {
    src: 'data:,',
    alt: 'Shēma',
    spots: [
      { x: 25, y: 50, radius: 5, explanation: 'Trūkst gala slēdža.' },
      { x: 75, y: 50, radius: 5, explanation: 'Nav izplūdes.' },
    ],
  };
  const clickAt = async (m: Awaited<ReturnType<typeof mount>>, x: number, y: number) => {
    const picture = m.find('.picture');
    picture.getBoundingClientRect = () => new DOMRect(0, 0, 100, 60);
    picture.dispatchEvent(new MouseEvent('click', { clientX: x, clientY: y * 0.6 }));
    await m.element.updateComplete;
  };

  it('tells hits from misses and explains only what is found', async () => {
    const m = await mount('find-error', config);
    expect(m.root.textContent).not.toContain('Trūkst');
    await clickAt(m, 50, 50);
    expect(m.find('.feedback').textContent).toContain('kļūdas nav');
    await clickAt(m, 25, 50);
    expect(m.find('.score').textContent).toContain('Atrasts: 1 no 2');
    expect(m.find('.explanations').textContent?.trim()).toBe('Trūkst gala slēdža.');
    await clickAt(m, 75, 50);
    expect(m.find('.feedback').textContent).toContain('visas');
  });

  it('works from the keyboard', async () => {
    const m = await mount('find-error', config);
    const press = async (key: string, times = 1) => {
      for (let i = 0; i < times; i++) {
        m.find('.picture').dispatchEvent(new KeyboardEvent('keydown', { key }));
      }
      await m.element.updateComplete;
    };
    await press('ArrowRight', 12);
    await press('Enter');
    expect(m.find('.score').textContent).toContain('Atrasts: 1 no 2');
  });

  it('can show the answer and start again', async () => {
    const m = await mount('find-error', config);
    await m.click('[data-action=show]');
    expect(m.root.querySelectorAll('.spot')).toHaveLength(2);
    await m.click('[data-action=reset]');
    expect(m.root.querySelectorAll('.spot')).toHaveLength(0);
  });
});

describe('<heron-custom>', () => {
  const config = MODELS.custom.preset.config;

  it('shows the values and the chart of its file and follows a slider', async () => {
    const m = await mount('custom', config);
    expect(m.metric('tau')).toBe('1 s');
    expect(m.find('svg[role=img]')?.getAttribute('aria-label')).toContain('Beigās u = 11,92 V');
    await m.set('R', '20');
    expect(m.metric('tau')).toBe('2 s');
  });

  it('says what is wrong with a file instead of drawing it', async () => {
    const model = { ...(config['model'] as object), tests: [{ expect: { tau: 5 } }] };
    const m = await mount('custom', { model });
    expect(m.find('.remark')?.textContent).toContain('gaidīja tau = 5 s, bet iznāca 1 s');
  });
});
