import type { Block, Page } from '@heron/schema';

/** Blocks of one slide: one or two columns, and what is shown beside the sliders of a model. */
export type Arrangement = { columns: Block[][]; aside: Block[] };

const isBeside = ({ type }: Block) => type === 'text' || type === 'formula' || type === 'image';

export function arrange({ blocks, layout }: Page): Arrangement {
  const visible = blocks.filter((block) => block.type !== 'teacherNote');
  const models = visible.filter((block) => block.type === 'model').length;
  // Text beside a model goes next to the sliders, so the task and the chart are seen together.
  if (models === 1) {
    return {
      columns: [visible.filter((block) => !isBeside(block))],
      aside: visible.filter(isBeside),
    };
  }
  const images = visible.filter((block) => block.type === 'image');
  const rest = visible.filter((block) => block.type !== 'image');
  const half = Math.ceil(visible.length / 2);
  const halves = {
    columns: [visible.slice(0, half), visible.slice(half)],
    'image-left': [images, rest],
    'image-right': [rest, images],
  };
  // A model needs the whole width, and an empty half would only waste the slide.
  const columns = layout && models === 0 ? halves[layout] : [visible];
  return { columns: columns.every((c) => c.length > 0) ? columns : [visible], aside: [] };
}

/** Height that one image may take in a column, px. */
export function imageLimit(column: readonly Block[]): number {
  const images = column.filter((block) => block.type === 'image').length;
  const room = images === column.length ? 490 : 300;
  return Math.round(room / Math.max(1, images));
}
