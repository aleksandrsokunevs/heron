export type Command = 'next' | 'previous' | 'black' | 'fullscreen' | 'presenter' | 'overview';

const COMMANDS: Record<string, Command> = {
  ArrowRight: 'next',
  ArrowDown: 'next',
  PageDown: 'next',
  ' ': 'next',
  ArrowLeft: 'previous',
  ArrowUp: 'previous',
  PageUp: 'previous',
  b: 'black',
  f: 'fullscreen',
  s: 'presenter',
  Escape: 'overview',
};

/**
 * What a key means for the slides, or null if it belongs to the focused control. Remote clickers
 * send PageUp and PageDown, which must work even right after a slider was moved.
 */
export function commandFor(event: KeyboardEvent): Command | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const command = COMMANDS[key] ?? null;
  const target = event.composedPath()[0];
  if (!(target instanceof Element) || key === 'PageDown' || key === 'PageUp') return command;
  if (target.matches('input') && key !== 'Escape') {
    const typing = !target.matches('[type=range], [type=checkbox]');
    if (typing || key === ' ' || key.startsWith('Arrow')) return null;
  }
  if (key === ' ' && target.closest('button, a')) return null;
  return command;
}
