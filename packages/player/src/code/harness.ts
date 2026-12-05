// Runs before the code of the learner, inside its worker. It must not use anything from outside the
// function, because it is put into the worker as text.

export type HarnessMessage =
  { type: 'log'; text: string } | { type: 'error'; message: string } | { type: 'done' };

/** Collects `console` output, takes away the network and reports unhandled rejections. */
export function harness(scope: Record<string, unknown>, send: (message: HarnessMessage) => void) {
  const blocked = [
    'fetch',
    'XMLHttpRequest',
    'WebSocket',
    'WebTransport',
    'EventSource',
    'importScripts',
    'Worker',
    'SharedWorker',
    'BroadcastChannel',
    'indexedDB',
    'caches',
  ];
  for (const name of blocked) {
    for (let o: object | null = scope; o; o = Object.getPrototypeOf(o)) {
      // A property that cannot be deleted stays; the one defined below hides it.
      if (Object.hasOwn(o, name)) Reflect.deleteProperty(o, name);
    }
    try {
      Object.defineProperty(scope, name, { value: undefined, configurable: false });
    } catch {
      // Already hidden.
    }
  }

  const inspect = (value: unknown, depth: number, seen: object[]): string => {
    if (typeof value === 'string') return depth === 0 ? value : `'${value}'`;
    if (typeof value === 'bigint') return `${value}n`;
    if (typeof value === 'function') return `[Function ${value.name || '(anonymous)'}]`;
    if (typeof value !== 'object' || value === null) return String(value);
    if (value instanceof Error) return `${value.name}: ${value.message}`;
    if (seen.includes(value)) return '[Circular]';
    if (depth > 3) return Array.isArray(value) ? '[Array]' : '[Object]';
    const inner = [...seen, value];
    const show = (v: unknown) => inspect(v, depth + 1, inner);
    if (Array.isArray(value)) return `[${value.map(show).join(', ')}]`;
    if (value instanceof Map) {
      return `Map(${value.size}) {${[...value].map(([k, v]) => ` ${show(k)} => ${show(v)}`).join(',')} }`;
    }
    if (value instanceof Set)
      return `Set(${value.size}) {${[...value].map((v) => ` ${show(v)}`).join(',')} }`;
    const entries = Object.entries(value).map(([k, v]) => `${k}: ${show(v)}`);
    return entries.length === 0 ? '{}' : `{ ${entries.join(', ')} }`;
  };
  const log = (...values: unknown[]) =>
    send({ type: 'log', text: values.map((v) => inspect(v, 0, [])).join(' ') });
  const console = scope['console'] as Record<string, unknown>;
  for (const name of ['log', 'info', 'warn', 'error', 'debug']) console[name] = log;

  scope['onunhandledrejection'] = (event: { reason: unknown; preventDefault(): void }) => {
    event.preventDefault();
    send({ type: 'error', message: inspect(event.reason, 1, []) });
  };
}
