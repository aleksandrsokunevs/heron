import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { harness, type HarnessMessage } from './harness.ts';
import { compareOutput, errorText, workerSource } from './runner.ts';

/** The worker without a browser: the same text in a context of its own. */
function run(code: string): { messages: HarnessMessage[]; scope: Record<string, unknown> } {
  const messages: HarnessMessage[] = [];
  const scope: Record<string, unknown> = {
    console: {},
    fetch: () => 'network',
    postMessage: (message: HarnessMessage) => messages.push(message),
  };
  scope['self'] = scope;
  runInNewContext(workerSource(code).source, scope);
  return { messages, scope };
}

const logs = (code: string) =>
  run(code)
    .messages.filter((m) => m.type === 'log')
    .map((m) => (m as { text: string }).text);

describe('the worker', () => {
  it('collects the output and says when the program ends', () => {
    const { messages } = run(
      'let s = 0;\nfor (let i = 1; i <= 5; i++) s += i;\nconsole.log("Summa:", s);',
    );
    expect(messages).toEqual([{ type: 'log', text: 'Summa: 15' }, { type: 'done' }]);
  });

  it('shows values as a learner expects them', () => {
    expect(
      logs(
        'console.log([1, "a", [2]], { x: 1, y: { z: null } }, undefined, 2n, true);\n' +
          'const o = {}; o.self = o; console.log(o, new Map([[1, 2]]), new Set([3]), function f() {});\n' +
          'console.info(new TypeError("slikti"), {});',
      ),
    ).toEqual([
      "[1, 'a', [2]] { x: 1, y: { z: null } } undefined 2n true",
      '{ self: [Circular] } Map(1) { 1 => 2 } Set(1) { 3 } [Function f]',
      'TypeError: slikti {}',
    ]);
  });

  it('takes the network away from the program', () => {
    expect(logs('console.log(typeof fetch, typeof self.fetch, typeof importScripts);')).toEqual([
      'undefined undefined undefined',
    ]);
    // A program could look for it on the prototype of the global object.
    class WorkerGlobalScope {
      fetch() {
        return 'network';
      }
    }
    const scope = Object.assign(new WorkerGlobalScope(), { console: {} });
    harness(scope as unknown as Record<string, unknown>, () => {});
    expect(scope.fetch).toBeUndefined();
    expect(WorkerGlobalScope.prototype.fetch).toBeUndefined();
  });

  it('counts the lines of the program from its own first line', () => {
    const { source, offset } = workerSource('a\nb');
    expect(source.split('\n')[offset]).toBe('a');
  });
});

describe('errors and output', () => {
  it('drops the word "Uncaught"', () => {
    expect(errorText('Uncaught ReferenceError: x is not defined')).toBe(
      'ReferenceError: x is not defined',
    );
    expect(errorText('SyntaxError: missing ) after argument list')).toBe(
      'SyntaxError: missing ) after argument list',
    );
  });

  it('compares output line by line', () => {
    expect(compareOutput(['15'], '15\n')).toEqual({ same: true });
    expect(compareOutput(['a  ', 'b\n'], 'a\nb')).toEqual({ same: true });
    expect(compareOutput(['1', '2'], '1\n3')).toEqual({
      same: false,
      line: 2,
      expected: '3',
      actual: '2',
    });
    expect(compareOutput(['1'], '1\n2')).toEqual({
      same: false,
      line: 2,
      expected: '2',
      actual: null,
    });
    expect(compareOutput([], '1')).toEqual({ same: false, line: 1, expected: '1', actual: null });
  });
});
