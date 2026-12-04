/** Slides are laid out at this size and scaled to the screen, so they look the same everywhere. */
export const SLIDE_WIDTH = 1280;
export const SLIDE_HEIGHT = 720;

export type Unit = {
  /** Vertical position inside the page, px, when everything is shown. */
  top: number;
  bottom: number;
  /** Models and questions get a slide of their own. */
  solo: boolean;
  /** Headings and lines that introduce the next unit must not end a slide. */
  keepWithNext: boolean;
};

/**
 * Splits the units of one page into slides of at most `capacity` px.
 * Returns the index of the first unit of every slide.
 */
export function packSlides(units: readonly Unit[], capacity: number): number[] {
  const starts: number[] = [];
  let start = 0;
  while (start < units.length) {
    starts.push(start);
    const first = units[start] as Unit;
    let end = start + 1;
    if (!first.solo) {
      while (end < units.length) {
        const unit = units[end] as Unit;
        if (unit.solo || unit.bottom - first.top > capacity) break;
        end++;
      }
      // Move trailing introductions to the next slide, unless nothing would be left on this one.
      let kept = end;
      while (kept > start && end < units.length && units[kept - 1]?.keepWithNext) kept--;
      if (kept > start && !(units[end] as Unit | undefined)?.solo) end = kept;
    }
    start = end;
  }
  return starts;
}

/** Blocks that get a slide of their own. */
export const SOLO = 'heron-quiz, heron-pid-step';

/** The smallest pieces a page can be split into: whole blocks, or paragraphs of a text block. */
export function unitElements(blocks: Element): HTMLElement[] {
  return [...blocks.children].flatMap((block) =>
    block.matches('.text') ? ([...block.children] as HTMLElement[]) : [block as HTMLElement],
  );
}

export function measureUnit(element: HTMLElement): Unit {
  return {
    top: element.offsetTop,
    bottom: element.offsetTop + element.offsetHeight,
    solo: element.matches(SOLO),
    keepWithNext: /^H\d$/.test(element.tagName) || /:\s*$/.test(element.textContent),
  };
}
