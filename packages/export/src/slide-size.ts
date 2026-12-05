// Estimates slide heights without a browser, so that the command line can warn about slides that
// are too full. The browser tests compare the estimates with real measurements.
import { limitsOf, MODELS, settingsOf, type ParamSpec } from '@heron/models';
import { arrange, imageLimit } from '@heron/player/arrange';
import { parseMarkdown } from '@heron/player/markdown';
import { lessonFor, slidesOf, type Block, type BlockOf, type Page } from '@heron/schema';
import type { Lesson } from '@heron/schema';

/** Height of a slide below its title, px, at 1280 × 720. */
const ROOM = 543;
const TITLE_LINE = 50;
const GAP = 24;

type Area = { width: number; font: number; line: number };
const FULL: Area = { width: 1168, font: 25, line: 36.25 };
const ASIDE: Area = { width: 380, font: 22, line: 30.8 };
/** One of two columns. */
const COLUMN: Area = { width: 564, font: 25, line: 36.25 };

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

function quizHeight({ question, options, explanation }: BlockOf<'quiz'>, area: Area): number {
  const { width, font, line } = area;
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

/**
 * The task, the list of tables, the query and its buttons, px, with room for a short result. A long
 * result makes the slide shrink while it is shown, as the presenter asked for it.
 */
function sqlHeight({ task, setup }: BlockOf<'sql'>, area: Area): number {
  const tables = setup.match(/\bcreate\s+table\b/gi)?.length ?? 1;
  return 307 + lines(task, area.width, 22) * 32 + tables * 32 + 100;
}

/** The task, the program and its buttons, px, with room for a few lines of output. */
const codeHeight = ({ task }: BlockOf<'code'>, area: Area) =>
  360 + lines(task, area.width, 22) * 32 + 100;

/** Height of the drawing with its metrics, px. */
function viewHeight(block: BlockOf<'model'>): number {
  switch (block.model) {
    case 'pid-step':
      return block.config.mode === 'open' ? 515 : 540;
    case 'sequence': {
      const moves = (block.config.sequence ?? []).join('');
      const cylinders = new Set(moves.match(/[a-c]/gi)).size || 2;
      return 64 + 260 + 42 + 44 * cylinders;
    }
    case 'calculator':
      return 260;
    case 'cidr':
      return 330;
    case 'osi':
      return 535;
    case 'find-error':
      return 490;
    case 'custom': {
      const view = (block.config.model['view'] ?? []) as { type: string; show?: string[] }[];
      return view.reduce(
        (sum, part) =>
          sum + (part.type === 'chart' ? 470 : 20 + 62 * Math.ceil((part.show?.length ?? 1) / 2)),
        0,
      );
    }
    default:
      return 540;
  }
}

function buttonsHeight(block: BlockOf<'model'>): number {
  switch (block.model) {
    case 'sequence':
      return 130;
    case 'pid-step':
      return block.config.mode === 'open' ? 50 : 100;
    case 'on-off':
    case 'cylinder':
    case 'resistors':
    case 'calculator':
    case 'cidr':
    case 'osi':
      return 50;
    case 'custom':
      return block.config.model['simulation'] ? 100 : 50;
    default:
      return 100;
  }
}

/** Height of the sliders and buttons beside the drawing, px. */
function controlsHeight(block: BlockOf<'model'>): number {
  const { config, locked = [], ranges = {} } = settingsOf(block);
  const buttons = buttonsHeight(block);
  if (block.model === 'find-error') {
    const texts = block.config.spots.map((s) => lines(s.explanation, 350, 20) * 28);
    return buttons + 80 + texts.reduce((sum, height) => sum + height, 0);
  }
  const params = MODELS[block.model].paramsOf(config);
  if (!params) return buttons;
  const values = params.resolve(config);
  const names = params.active(values);
  const free = names.filter((name) => {
    const { min, max } = limitsOf(params.params[name] as ParamSpec, ranges[name]);
    return !locked.includes(name) && min < max;
  }).length;
  const choices = Object.entries(params.choices).filter(
    ([name, choice]) => choice.free && !locked.includes(name),
  ).length;
  const fixed = names.some((name) => locked.includes(name) && name !== 'duration');
  return free * 88 + choices * 85 + (fixed ? 100 : 0) + buttons;
}

/** Drawing and metrics, or the sliders with the text beside them, whichever is taller. */
function modelHeight(block: BlockOf<'model'>, aside: readonly Block[]): number {
  const text = aside.reduce((sum, b) => sum + 20 + blockHeight(b, ASIDE, 180), 0);
  return Math.max(viewHeight(block), controlsHeight(block) + text);
}

/** The size of an image is not known here, so it gets the most that the stylesheet allows. */
const imageHeight = ({ caption, credit }: BlockOf<'image'>, limit: number) =>
  limit + (caption || credit ? 37 : 0);

function blockHeight(block: Block, area: Area, image: number): number {
  switch (block.type) {
    case 'text':
      return textHeight(block.markdown, area);
    case 'formula':
      return formulaHeight(block);
    case 'quiz':
      return quizHeight(block, area);
    case 'sql':
      return sqlHeight(block, area);
    case 'code':
      return codeHeight(block, area);
    case 'image':
      return imageHeight(block, image);
    default:
      return 0;
  }
}

function columnHeight(blocks: readonly Block[], area: Area, aside: readonly Block[] = []): number {
  const image = imageLimit(blocks);
  return blocks
    .map((block) =>
      block.type === 'model' ? modelHeight(block, aside) : blockHeight(block, area, image),
    )
    .reduce((sum, height) => sum + height + GAP, -GAP);
}

/** Estimated height of a slide above what fits, px; zero or less means that it fits. */
export function estimateOverflow(page: Page): number {
  const { aside, columns } = arrange(page);
  const area = columns.length > 1 ? COLUMN : FULL;
  const title = (lines(page.title, FULL.width, 42) - 1) * TITLE_LINE;
  return title + Math.max(...columns.map((c) => columnHeight(c, area, aside))) - ROOM;
}

/** Differences below this are within the error of the estimate and hardly shrink the slide. */
const TOLERANCE = 25;

export type FullSlide = { slide: number; title: string; excess: number };

export function fullSlides(lesson: Lesson): FullSlide[] {
  return slidesOf(lessonFor(lesson, 'presentation')).flatMap(({ page }, index) => {
    if (!page) return [];
    const excess = Math.round(estimateOverflow(page));
    return excess > TOLERANCE ? [{ slide: index + 1, title: page.title, excess }] : [];
  });
}
