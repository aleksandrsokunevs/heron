// Runs the program of the learner in a worker of its own: no access to the page, no network, and
// stopped after a while, so that an endless loop does not freeze the lesson. No eval: the program
// becomes the script of the worker.
import { harness, type HarnessMessage } from './harness.ts';

export const TIME_LIMIT = 2000;
export const MAX_LINES = 500;
/** Output of timers that the program starts just before its end still counts. */
const AFTER_END = 100;

export type RunResult = {
  output: string[];
  error: { message: string; line: number | null } | null;
  timedOut: boolean;
  cut: boolean;
};

/** The text of the worker, and how many lines come before the program. */
export function workerSource(code: string): { source: string; offset: number } {
  const prefix = `(${harness.toString()})(self, self.postMessage.bind(self));\n`;
  const source = `${prefix}${code}\n;self.postMessage({ type: 'done' });\n`;
  return { source, offset: prefix.split('\n').length - 1 };
}

/** "Uncaught ReferenceError: x is not defined" → "ReferenceError: x is not defined". */
export const errorText = (message: string) => message.replace(/^Uncaught (exception: )?/, '');

export function runCode(code: string, limit = TIME_LIMIT): Promise<RunResult> {
  const { source, offset } = workerSource(code);
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  const worker = new Worker(url);
  const output: string[] = [];
  let cut = false;
  return new Promise((resolve) => {
    let finished = false;
    const finish = (result: Partial<RunResult>) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve({ output, error: null, timedOut: false, cut, ...result });
    };
    const timer = setTimeout(() => finish({ timedOut: true }), limit);
    worker.onmessage = ({ data }: MessageEvent<HarnessMessage>) => {
      if (data.type === 'log') {
        if (output.length < MAX_LINES) output.push(...data.text.split('\n'));
        else cut = true;
      } else if (data.type === 'error') {
        finish({ error: { message: data.message, line: null } });
      } else {
        setTimeout(() => finish({}), AFTER_END);
      }
    };
    worker.onerror = (event: Partial<ErrorEvent> & Event) => {
      event.preventDefault();
      const line = (event.lineno ?? 0) > offset ? (event.lineno as number) - offset : null;
      // Firefox tells nothing about a program that cannot be read at all.
      finish({ error: { message: errorText(event.message || 'SyntaxError'), line } });
    };
  });
}

export type OutputVerdict =
  { same: true } | { same: false; line: number; expected: string | null; actual: string | null };

const linesOf = (text: string) => {
  const lines = text.split('\n').map((line) => line.trimEnd());
  while (lines.length > 0 && lines.at(-1) === '') lines.pop();
  return lines;
};

/** Line by line; spaces at the ends of lines and empty lines at the end do not count. */
export function compareOutput(output: readonly string[], expected: string): OutputVerdict {
  const [actual, wanted] = [linesOf(output.join('\n')), linesOf(expected)];
  for (let i = 0; i < Math.max(actual.length, wanted.length); i++) {
    if (actual[i] !== wanted[i]) {
      return { same: false, line: i + 1, expected: wanted[i] ?? null, actual: actual[i] ?? null };
    }
  }
  return { same: true };
}
