import { describe, expect, it } from 'vitest';
import { embedLesson } from './embed.ts';
import { imageSources, inlineFormulas, renderMarkdown } from './markdown.ts';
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

describe('formulas within the text', () => {
  it('are recognised, and prices are not', () => {
    expect(inlineFormulas('Ja $K_p$ ir $\\frac{1}{2}$, tad…')).toEqual(['K_p', '\\frac{1}{2}']);
    for (const text of ['5 $ un 10 $', '$5 un $10', '\\$x$', '`$x$`', '$ x $', '$$']) {
      expect(inlineFormulas(text)).toEqual([]);
    }
  });

  it('are shown with KaTeX', () => {
    expect(renderMarkdown('Ja $K_p$')).toContain('class="katex"');
  });
});
