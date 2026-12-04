// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import type { PidConfigInput, PidParam } from './config.ts';
import './element.ts';

async function mount(config: PidConfigInput, locked: PidParam[] = []) {
  const element = document.createElement('heron-pid-step');
  element.config = config;
  element.locked = locked;
  document.body.append(element);
  await element.updateComplete;
  const root = element.renderRoot as ShadowRoot;
  const find = <T extends Element>(selector: string) => root.querySelector<T>(selector) as T;
  return {
    element,
    root,
    slider: (name: PidParam) => find<HTMLInputElement>(`[data-param=${name}] [type=range]`),
    number: (name: PidParam) => find<HTMLInputElement>(`[data-param=${name}] [type=number]`),
    metric: (name: string) => find(`[data-metric=${name}] dd`).textContent,
    curve: () => find('.plot path.y').getAttribute('d'),
    async set(input: HTMLInputElement, value: string, event = 'input') {
      input.value = value;
      input.dispatchEvent(new Event(event));
      await element.updateComplete;
    },
    async click(action: string) {
      find<HTMLButtonElement>(`[data-action=${action}]`).click();
      await element.updateComplete;
    },
  };
}

afterEach(() => document.body.replaceChildren());

describe('<heron-pid-step>', () => {
  it('redraws the curve and the metrics when a slider moves', async () => {
    const m = await mount({ kp: 1 });
    const before = m.curve();
    expect(m.metric('error')).toBe('0,5');
    await m.set(m.slider('kp'), '4');
    expect(m.curve()).not.toBe(before);
    expect(m.metric('error')).toBe('0,2');
    expect(m.number('kp').value).toBe('4');
  });

  it('redraws in less than 50 ms', async () => {
    const m = await mount({ kp: 2, ki: 0.2, kd: 1, deadTime: 2 });
    const durations: number[] = [];
    for (let i = 1; i <= 15; i++) {
      const start = performance.now();
      await m.set(m.slider('kp'), String(1 + i / 10));
      durations.push(performance.now() - start);
    }
    expect(durations.sort((a, b) => a - b)[7]).toBeLessThan(50);
  });

  it('shows locked parameters as text without inputs', async () => {
    const m = await mount({ kp: 1 }, ['ki', 'kd']);
    expect(m.slider('ki')).toBeNull();
    expect(m.number('kd')).toBeNull();
    expect(m.slider('kp')).not.toBeNull();
    expect(m.root.querySelector('.fixed')?.textContent).toMatch(/Ki\s+=\s+0/);
  });

  it('clamps typed numbers to the limits only after editing ends', async () => {
    const m = await mount({ kp: 1 });
    await m.set(m.number('kp'), '999');
    expect(m.slider('kp').value).toBe('1');
    await m.set(m.number('kp'), '999', 'change');
    expect(m.number('kp').value).toBe('50');
    expect(m.slider('kp').value).toBe('50');
  });

  it('uses the narrower limits of the lesson', async () => {
    const m = await mount({ kp: 1 });
    m.element.ranges = { kp: { max: 10 } };
    await m.element.updateComplete;
    expect([m.slider('kp').min, m.slider('kp').max]).toEqual(['0', '10']);
    expect(m.number('kp').max).toBe('10');
    await m.set(m.number('kp'), '20', 'change');
    expect(m.number('kp').value).toBe('10');
    expect(m.slider('ki').max).toBe('20');
  });

  it('reset returns to the lesson values', async () => {
    const m = await mount({ kp: 2 });
    const before = m.curve();
    await m.set(m.slider('kp'), '10');
    await m.click('reset');
    expect(m.slider('kp').value).toBe('2');
    expect(m.curve()).toBe(before);
  });

  it('compare freezes the curve and keeps its metrics', async () => {
    const m = await mount({ kp: 1 });
    await m.click('compare');
    await m.set(m.slider('kp'), '4');
    expect(m.root.querySelector('.plot path.frozen')).not.toBeNull();
    expect(m.root.querySelector('[data-metric=error] .before')?.textContent).toContain('0,5');
    await m.click('clear');
    expect(m.root.querySelector('.plot path.frozen')).toBeNull();
  });

  it('reports changes and shows the state of another instance', async () => {
    const [a, b] = [await mount({ kp: 1 }), await mount({ kp: 1 })];
    a.element.addEventListener('heron-model-change', (event) => {
      b.element.view = (event as CustomEvent).detail;
    });
    await a.click('compare');
    await a.set(a.slider('kp'), '4');
    await b.element.updateComplete;
    expect(b.slider('kp').value).toBe('4');
    expect(b.metric('error')).toBe('0,2');
    expect(b.root.querySelector('.plot path.frozen')).not.toBeNull();
  });

  it('open mode hides the controller and shows the final value', async () => {
    const m = await mount({ mode: 'open', plantGain: 2 });
    expect(m.slider('kp')).toBeNull();
    expect(m.slider('tau')).not.toBeNull();
    expect(m.metric('final')).toBe('2');
    expect(m.root.querySelector('.toggle')).toBeNull();
  });

  it('labels every input in Latvian', async () => {
    const m = await mount({});
    const inputs = [...m.root.querySelectorAll('.controls input')];
    expect(inputs).toHaveLength(20);
    expect(inputs.every((input) => input.getAttribute('aria-label'))).toBe(true);
    expect(m.slider('tau').getAttribute('aria-label')).toBe('Objekta laika konstante');
  });

  it('describes itself for AI prompts', async () => {
    const { element } = await mount({});
    expect(element.describe()).toContain('kp: Proporcionālais koeficients Kp (1; 0–50)');
  });
});
