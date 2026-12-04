// The document of the visual text editor and its Markdown form. The lesson keeps Markdown, and it
// is read here with the same parser that shows it to the class.
import { parseMarkdown, renderMarkdown } from '@heron/player/markdown';
import { getSchema, mergeAttributes, Node, type Extensions } from '@tiptap/core';
import { Heading } from '@tiptap/extension-heading';
import { Image } from '@tiptap/extension-image';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import type { Node as DocumentNode } from '@tiptap/pm/model';
import { StarterKit } from '@tiptap/starter-kit';
import {
  defaultMarkdownSerializer,
  MarkdownParser,
  MarkdownSerializer,
  type MarkdownSerializerState,
} from 'prosemirror-markdown';

type Token = ReturnType<typeof parseMarkdown>[number];

/** "#" in a lesson is shown as h3, because h1 and h2 are the titles of the lesson and the page. */
const LessonHeading = Heading.extend({
  renderHTML({ node, HTMLAttributes }) {
    const level = Math.min(6, Number(node.attrs['level']) + 2);
    return [`h${level}`, mergeAttributes(HTMLAttributes), 0];
  },
  parseHTML() {
    // Headings pasted from Word or a web page become the two levels of the toolbar.
    return [1, 2, 3, 4, 5, 6].map((level) => ({
      tag: `h${level}`,
      attrs: { level: level <= 3 ? 1 : 2 },
    }));
  },
});

const align = {
  default: null,
  parseHTML: (element: HTMLElement) => element.style.textAlign || null,
  renderHTML: ({ align }: Record<string, unknown>) =>
    align ? { style: `text-align:${String(align)}` } : {},
};
const withAlign = { align };

/** Markdown has one line per cell and no merged cells. */
const Cell = TableCell.extend({
  content: 'paragraph',
  addAttributes() {
    return { ...this.parent?.(), ...withAlign };
  },
});
const HeaderCell = TableHeader.extend({
  content: 'paragraph',
  addAttributes() {
    return { ...this.parent?.(), ...withAlign };
  },
});

export const Formula = Node.create({
  name: 'formula',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      latex: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-latex') ?? '',
        renderHTML: ({ latex }) => ({ 'data-latex': String(latex) }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-latex]' }];
  },
  renderHTML({ HTMLAttributes, node }) {
    return ['span', HTMLAttributes, `$${String(node.attrs['latex'])}$`];
  },
});

export const documentExtensions: Extensions = [
  StarterKit.configure({
    heading: false,
    // Markdown has no underline, and an extra empty paragraph would be a change of the text.
    underline: false,
    trailingNode: false,
    link: { openOnClick: false, autolink: false },
  }),
  LessonHeading,
  Image.configure({ inline: true, allowBase64: true }),
  Table.configure({ resizable: false }),
  TableRow,
  HeaderCell,
  Cell,
];

const schema = getSchema([...documentExtensions, Formula]);

/** Text of a cell is bare in Markdown, but the editor needs a paragraph around it. */
function cellParagraphs(tokens: Token[]): Token[] {
  return tokens.flatMap((token) => {
    if (token.type === 'th_open' || token.type === 'td_open') {
      return [token, paragraphToken(token, 'paragraph_open', 1)];
    }
    if (token.type === 'th_close' || token.type === 'td_close') {
      return [paragraphToken(token, 'paragraph_close', -1), token];
    }
    return [token];
  });
}

const paragraphToken = (cell: Token, type: string, nesting: 1 | -1): Token =>
  Object.assign(Object.create(Object.getPrototypeOf(cell) as object) as Token, cell, {
    type,
    tag: 'p',
    nesting,
    attrs: null,
  });

const cellAttributes = (token: Token) => ({
  align: /text-align:(\w+)/.exec(String(token.attrGet('style') ?? ''))?.[1] ?? null,
});

const parser = new MarkdownParser(
  schema,
  { parse: (source: string) => cellParagraphs(parseMarkdown(source)) } as never,
  {
    blockquote: { block: 'blockquote' },
    paragraph: { block: 'paragraph' },
    list_item: { block: 'listItem' },
    bullet_list: { block: 'bulletList' },
    ordered_list: {
      block: 'orderedList',
      getAttrs: (token) => ({ start: Number(token.attrGet('start') ?? 1) }),
    },
    heading: { block: 'heading', getAttrs: (token) => ({ level: Number(token.tag.slice(1)) }) },
    code_block: { block: 'codeBlock', noCloseToken: true },
    fence: {
      block: 'codeBlock',
      getAttrs: (token) => ({ language: token.info || null }),
      noCloseToken: true,
    },
    hr: { node: 'horizontalRule' },
    image: {
      node: 'image',
      getAttrs: (token) => ({
        src: token.attrGet('src'),
        title: token.attrGet('title') || null,
        alt: token.children?.map((child) => child.content).join('') || null,
      }),
    },
    hardbreak: { node: 'hardBreak' },
    math_inline: { node: 'formula', getAttrs: (token) => ({ latex: token.content }) },
    table: { block: 'table' },
    thead: { ignore: true },
    tbody: { ignore: true },
    tr: { block: 'tableRow' },
    th: { block: 'tableHeader', getAttrs: cellAttributes },
    td: { block: 'tableCell', getAttrs: cellAttributes },
    em: { mark: 'italic' },
    strong: { mark: 'bold' },
    s: { mark: 'strike' },
    link: {
      mark: 'link',
      getAttrs: (token) => ({ href: token.attrGet('href'), title: token.attrGet('title') || null }),
    },
    code_inline: { mark: 'code', noCloseToken: true },
  },
);

const { nodes, marks } = defaultMarkdownSerializer;
type NodeSerializer = (typeof nodes)[string];

const existing = (name: string): NodeSerializer => {
  const serializer = nodes[name];
  if (!serializer) throw new Error(`No Markdown form of ${name}`);
  return serializer;
};

/** Parts of the state that its types leave out; tables of other editors are written the same way. */
type TableState = MarkdownSerializerState & { out: string; inTable?: boolean };
const forTable = (state: MarkdownSerializerState) => state as TableState;

const RULES: Record<string, string> = { left: ':---', center: ':---:', right: '---:' };

const serializer = new MarkdownSerializer(
  {
    ...nodes,
    bulletList: (state, node) => state.renderList(node, '  ', () => '- '),
    orderedList: (state, node) => {
      const start = Number(node.attrs['start'] ?? 1);
      const width = String(start + node.childCount - 1).length;
      state.renderList(node, ' '.repeat(width + 2), (index) => `${start + index}. `);
    },
    listItem: existing('list_item'),
    horizontalRule: (state, node) => {
      state.write('---');
      state.closeBlock(node);
    },
    codeBlock: (state, node) => {
      const longest = Math.max(2, ...(node.textContent.match(/`{3,}/g) ?? []).map((s) => s.length));
      const fence = '`'.repeat(longest + 1);
      state.write(`${fence}${String(node.attrs['language'] ?? '')}\n`);
      state.text(node.textContent, false);
      state.write(`\n${fence}`);
      state.closeBlock(node);
    },
    hardBreak: (state, node, parent, index) => {
      for (let next = index + 1; next < parent.childCount; next++) {
        if (parent.child(next).type === node.type) continue;
        // A table row is one line, so a break in a cell can only be a space.
        state.write(forTable(state).inTable ? ' ' : '\\\n');
        return;
      }
    },
    formula: (state, node) => {
      const text = String(node.attrs['latex']).trim().replace(/\s+/g, ' ');
      // In a table "\|" would come back as "|".
      const latex = forTable(state).inTable ? text.replaceAll('\\|', '\\Vert ').trim() : text;
      if (latex) state.write(`$${latex}$`);
    },
    table: (anyState, node) => {
      const state = forTable(anyState);
      state.inTable = true;
      node.forEach((row, _offset, rowIndex) => {
        state.ensureNewLine();
        row.forEach((cell) => {
          state.write('| ');
          const start = state.out.length;
          if (cell.firstChild) state.renderInline(cell.firstChild);
          const text = state.out.slice(start);
          // The parser splits cells at every "|" that is not escaped, also within formulas.
          state.out = state.out.slice(0, start) + text.replace(/(?<!\\)\|/g, '\\|');
          state.write(' ');
        });
        state.write('|');
        if (rowIndex > 0) return;
        state.ensureNewLine();
        row.forEach((cell) => state.write(`| ${RULES[String(cell.attrs['align'])] ?? '---'} `));
        state.write('|');
      });
      state.inTable = false;
      state.closeBlock(node);
    },
  },
  {
    link: marks['link'] as never,
    code: marks['code'] as never,
    bold: marks['strong'] as never,
    italic: marks['em'] as never,
    strike: { open: '~~', close: '~~', mixable: true, expelEnclosingWhitespace: true },
  },
  { escapeExtraCharacters: /[$]/g, hardBreakNodeName: 'hardBreak', strict: true },
);

export const toDocument = (markdown: string): DocumentNode => parser.parse(markdown);

export const toMarkdown = (document: DocumentNode): string =>
  serializer.serialize(document, { tightLists: true }).trim();

/**
 * True if the visual editor can keep everything that is in the text. Otherwise the text is edited
 * as Markdown, because the first change in the visual editor would lose something.
 */
export function isLossless(markdown: string): boolean {
  try {
    const plain = (html: string) => html.replace(/\s+/g, ' ').trim();
    const again = toMarkdown(toDocument(markdown));
    return plain(renderMarkdown(again)) === plain(renderMarkdown(markdown));
  } catch {
    return false;
  }
}
