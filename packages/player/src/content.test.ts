import { describe, expect, it } from 'vitest';
import { embedLesson } from './embed.ts';
import { imageSources, renderMarkdown } from './markdown.ts';
import { lesson } from './test-lesson.ts';

describe('markdown', () => {
  it('never passes raw HTML or script links through', () => {
    expect(renderMarkdown('<img src=x onerror=alert(1)>')).not.toContain('<img');
    expect(renderMarkdown('[x](javascript:alert(1))')).not.toContain('<a');
  });

  it('starts headings at h3', () => expect(renderMarkdown('# A')).toBe('<h3>A</h3>\n'));

  it('replaces image sources with embedded data', () => {
    const source = 'Teksts ![Shēma](att/a%20b.png)';
    const [src] = imageSources(source) as [string];
    expect(renderMarkdown(source, { [src]: 'data:image/png;base64,AA==' })).toContain(
      'src="data:image/png;base64,AA=="',
    );
  });
});

describe('embedLesson', () => {
  it('keeps special characters from breaking the page', () => {
    const title = '</script><b>$& "x"';
    const html = embedLesson('<!--heron:head-->|<!--heron:lesson-->', {
      lesson: { ...lesson, title },
      assets: {},
    });
    expect(html).not.toContain('</script><b>');
    const json = /id="heron-data">(.*?)<\/script>/s.exec(html)?.[1] as string;
    expect(JSON.parse(json).lesson.title).toBe(title);
  });
});
