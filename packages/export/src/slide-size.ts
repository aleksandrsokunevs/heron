// Estimates slide heights without a browser, so that the command line can warn about slides that
// are too full. The browser tests compare the estimates with real measurements.
import { paramLimits, PID_PARAM_NAMES, type PidParam } from '@heron/models/pid';
import { parseMarkdown } from '@heron/player/markdown';
import { lessonFor, type Block, type BlockOf, type Lesson } from '@heron/schema';

/** Height of a slide below its title, px, at 1280 × 720. */
const ROOM = 543;
const TITLE_LINE = 50;
const GAP = 24;

type Area = { width: number; font: number; line: number };
const FULL: Area = { width: 1168, font: 25, line: 36.25 };
const ASIDE: Area = { width: 380, font: 22, line: 30.8 };

/** Average character width of the usual system fonts, in ems. */
const CHARACTER = 0.5;

const lines = (text: string, width: number, font: number) =>
  Math.max(1, Math.ceil((text.length * font * CHARACTER) / width));

function textHeight(markdown: string, area: Area): number {
  let height = 0;
  let depth = 0;
  let heading = false;
  for (const token of parseMarkdown(markdown)) {
    if (token.type === 'bullet_list_open' || token.type === 'ordered_list_open') depth++;
    else if (token.type === 'bullet_list_close' || token.type === 'ordered_list_close') {
      depth--;
      if (depth === 0) height += 18;
    } else if (token.type === 'heading_open') heading = true;
    else if (token.type === 'heading_close') heading = false;
    else if (token.type === 'tr_open') height += area.font * 0.7 + area.line + 1;
    else if (token.type === 'table_close') height += 18;
    else if (token.type === 'fence' || token.type === 'code_block') {
      height += token.content.split('\n').length * area.line + 18;
    } else if (token.type === 'inline') {
      const images = token.children?.filter((child) => child.type === 'image').length ?? 0;
      // The size of an image is not known here; half a slide is a typical drawing.
      height += images * (ROOM / 2);
      const text = (token.children ?? [])
        .filter((child) => child.type !== 'image')
        .map((child) => child.content)
        .join(' ');
      if (heading) height += lines(text, area.width, 30) * 39 + 12;
      else if (text && !isCell(token.level, depth)) {
        height += lines(text, area.width - depth * 40, area.font) * area.line;
        if (depth === 0) height += 18;
      }
    }
  }
  return Math.max(0, height - 18);
}

/** Text of table cells is nested like list items, but outside any list. */
const isCell = (level: number, listDepth: number) => listDepth === 0 && level >= 4;

function formulaHeight({ latex }: BlockOf<'formula'>): number {
  const rows = latex.split('\\\\').length;
  return rows * (/\\(d?frac|int|sum|prod|lim)/.test(latex) ? 78 : 38) + 8;
}

function quizHeight({ question, options, explanation }: BlockOf<'quiz'>): number {
  const { width, font, line } = FULL;
  const text = (value: string, space: number) => lines(value, space, font) * line;
  return (
    29 +
    text(question, width) +
    16 +
    options.reduce((sum, option) => sum + text(option, width - 90) + 28, 0) +
    20 +
    Math.max(55, text(explanation, width - 190))
  );
}

/** Chart with its metrics, or the sliders with the text beside it, whichever is taller. */
function modelHeight(block: BlockOf<'model'>, aside: readonly Block[]): number {
  const open = block.config.mode === 'open';
  const names = PID_PARAM_NAMES.filter(
    (name) => !open || ['plantGain', 'tau', 'deadTime', 'setpoint', 'duration'].includes(name),
  );
  const isFree = (name: PidParam) => {
    const { min, max } = paramLimits(name, block.ranges);
    return !block.locked?.includes(name) && min < max;
  };
  const free = names.filter(isFree).length;
  const controls = free * 88 + (free < names.length ? 100 : 0) + (open ? 50 : 100);
  const text = aside.reduce(
    (sum, b) => sum + 20 + (b.type === 'formula' ? formulaHeight(b) : asideText(b)),
    0,
  );
  return Math.max(open ? 515 : 540, controls + text);
}

const asideText = (block: Block) => (block.type === 'text' ? textHeight(block.markdown, ASIDE) : 0);

/** Estimated height of a slide above what fits, px; zero or less means that it fits. */
export function estimateOverflow(page: Lesson['pages'][number]): number {
  const visible = page.blocks.filter((block) => block.type !== 'teacherNote');
  const single = visible.filter((block) => block.type === 'model').length === 1;
  const isAside = (b: Block) => single && (b.type === 'text' || b.type === 'formula');
  const aside = visible.filter(isAside);
  const heights = visible
    .filter((block) => !isAside(block))
    .map((block) => {
      if (block.type === 'text') return textHeight(block.markdown, FULL);
      if (block.type === 'formula') return formulaHeight(block);
      if (block.type === 'quiz') return quizHeight(block);
      return block.type === 'model' ? modelHeight(block, aside) : 0;
    });
  const title = (lines(page.title, FULL.width, 42) - 1) * TITLE_LINE;
  const total = heights.reduce((sum, height) => sum + height, 0);
  return title + total + Math.max(0, heights.length - 1) * GAP - ROOM;
}

/** Differences below this are within the error of the estimate and hardly shrink the slide. */
const TOLERANCE = 25;

export type FullSlide = { slide: number; title: string; excess: number };

export function fullSlides(lesson: Lesson): FullSlide[] {
  return lessonFor(lesson, 'presentation').pages.flatMap((page, index) => {
    const excess = Math.round(estimateOverflow(page));
    return excess > TOLERANCE ? [{ slide: index + 1, title: page.title, excess }] : [];
  });
}
