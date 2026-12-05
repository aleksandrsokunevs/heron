/**
 * Moves the focus in a menu the same way everywhere: arrows go round, Home and End go to the ends.
 * Returns whether the key was used. In a text field Home and End are left to the text.
 */
export function moveFocus(event: KeyboardEvent, items: readonly HTMLElement[]): boolean {
  const inText = event.target instanceof HTMLInputElement;
  const now = items.indexOf(document.activeElement as HTMLElement);
  let next: number;
  switch (event.key) {
    case 'ArrowDown':
      next = now < 0 ? 0 : (now + 1) % items.length;
      break;
    case 'ArrowUp':
      next = now < 0 ? items.length - 1 : (now - 1 + items.length) % items.length;
      break;
    case 'Home':
      if (inText) return false;
      next = 0;
      break;
    case 'End':
      if (inText) return false;
      next = items.length - 1;
      break;
    default:
      return false;
  }
  event.preventDefault();
  items[next]?.focus();
  return true;
}
