import MarkdownIt from 'markdown-it';
import type { Assets } from './embed.ts';

// Raw HTML stays disabled: lessons may come from other people and must not run scripts.
const markdown = new MarkdownIt({ html: false, linkify: false, typographer: false });

const defaultValidate = markdown.validateLink.bind(markdown);
markdown.validateLink = (url) => defaultValidate(url) || /^data:image\/svg\+xml[;,]/i.test(url);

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

/** Image sources used in the text, exactly as the renderer will look them up. */
export function imageSources(source: string): string[] {
  return parseMarkdown(source)
    .flatMap((token) => token.children ?? [])
    .filter((token) => token.type === 'image')
    .map((token) => String(token.attrGet('src') ?? ''));
}
