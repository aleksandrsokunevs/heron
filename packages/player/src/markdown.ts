import katex from 'katex';
import MarkdownIt from 'markdown-it';
import type { Assets } from './embed.ts';

// Raw HTML stays disabled: lessons may come from other people and must not run scripts.
const markdown = new MarkdownIt({ html: false, linkify: false, typographer: false });

const defaultValidate = markdown.validateLink.bind(markdown);
markdown.validateLink = (url) => defaultValidate(url) || /^data:image\/svg\+xml[;,]/i.test(url);

/**
 * A formula within the text: `$K_p$`. As in Pandoc, there is no space inside next to the dollar
 * signs and no digit after the second one, so "5 $ un 10 $" and "$5 un $10" stay text.
 */
markdown.inline.ruler.after('escape', 'math_inline', (state, silent) => {
  const match = /^\$(?![\s$])((?:\\.|[^\\$\n])*?)(?<!\s)\$(?!\d)/.exec(state.src.slice(state.pos));
  if (!match?.[1]) return false;
  if (!silent) state.push('math_inline', 'math', 0).content = match[1];
  state.pos += match[0].length;
  return true;
});
markdown.renderer.rules['math_inline'] = (tokens, index) =>
  katex.renderToString(tokens[index]?.content ?? '', { throwOnError: false });

const renderToken = markdown.renderer.renderToken.bind(markdown.renderer);

// The lesson title is h1 and the page title h2, so "#" in the text starts at h3.
for (const rule of ['heading_open', 'heading_close']) {
  markdown.renderer.rules[rule] = (tokens, index, options) => {
    const token = tokens[index];
    if (token) token.tag = `h${Math.min(6, Number(token.tag.slice(1)) + 2)}`;
    return renderToken(tokens, index, options);
  };
}

markdown.renderer.rules['link_open'] = (tokens, index, options) => {
  tokens[index]?.attrSet('target', '_blank');
  tokens[index]?.attrSet('rel', 'noopener noreferrer');
  return renderToken(tokens, index, options);
};

const renderImage = markdown.renderer.rules['image'];
markdown.renderer.rules['image'] = (tokens, index, options, env, self) => {
  const token = tokens[index];
  const data = (env as { assets?: Assets }).assets?.[String(token?.attrGet('src') ?? '')];
  if (token && data) token.attrSet('src', data);
  return renderImage?.(tokens, index, options, env, self) ?? '';
};

export function renderMarkdown(source: string, assets: Assets = {}): string {
  return markdown.render(source, { assets });
}

export const parseMarkdown = (source: string) => markdown.parse(source, {});

const inlineTokens = (source: string) =>
  parseMarkdown(source).flatMap((token) => token.children ?? []);

/** LaTeX of the formulas within the text. */
export const inlineFormulas = (source: string): string[] =>
  inlineTokens(source)
    .filter((token) => token.type === 'math_inline')
    .map((token) => token.content);

/** Image sources used in the text, exactly as the renderer will look them up. */
export function imageSources(source: string): string[] {
  return inlineTokens(source)
    .filter((token) => token.type === 'image')
    .map((token) => String(token.attrGet('src') ?? ''));
}
