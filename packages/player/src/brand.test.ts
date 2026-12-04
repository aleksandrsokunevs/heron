import { validateBrand, type Brand } from '@heron/schema';
import { describe, expect, it } from 'vitest';
import { brandCss, contrast, readable, textOn } from './brand.ts';
import { embedBrand } from './embed.ts';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const brand: Brand = {
  brandVersion: 1,
  name: 'Skola </script>',
  logo: PNG,
  colors: { primary: '#ffcc00' },
  fonts: { heading: { name: 'X', faces: [{ weight: 400, data: 'data:font/woff2;base64,AAAA' }] } },
};

describe('brand', () => {
  it('knows the contrast of WCAG', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });

  it('keeps text readable whatever the school colour is', () => {
    for (const color of ['#ffcc00', '#ffffff', '#00ff00', '#8a1538', '#777777', '#000000']) {
      expect(contrast(readable(color), '#eef2f6')).toBeGreaterThanOrEqual(4.5);
      expect(contrast(textOn(color), color)).toBeGreaterThanOrEqual(4.5);
    }
    expect(readable('#8a1538')).toBe('#8a1538');
  });

  it('changes only what the school has chosen', () => {
    const css = brandCss(brand);
    expect(css).toContain('--fill:#ffcc00');
    expect(css).toContain('--font-heading');
    expect(css).not.toContain('--font-body');
    expect(css).not.toContain('--heading:');
  });

  it('refuses values that could escape from the stylesheet or load something', () => {
    expect(validateBrand(brand).ok).toBe(true);
    const wrong = [
      { ...brand, colors: { primary: 'red;} body{display:none' } },
      { ...brand, logo: 'https://example.com/logo.png' },
      { ...brand, logo: 'data:text/html;base64,AAAA' },
      {
        ...brand,
        fonts: { body: { name: 'X', faces: [{ weight: 400, data: `${PNG}")}` }] } },
      },
    ];
    for (const input of wrong) expect(validateBrand(input).ok).toBe(false);
  });

  it('cannot end the script element of the page', () => {
    const html = embedBrand('<body><!--heron:brand--></body>', brand);
    expect(html.match(/<\/script>/g)).toHaveLength(1);
  });
});
