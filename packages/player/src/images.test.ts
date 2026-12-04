import { expect, it } from 'vitest';
import { imagesOf, replaceImages } from './images.ts';
import { lesson } from './test-lesson.ts';

const withImages = {
  ...lesson,
  titleSlide: { layout: 'picture' as const, image: { src: 'source:t' } },
  pages: [
    {
      id: 'p',
      title: 'P',
      blocks: [
        { id: 'i', type: 'image' as const, src: 'source:a', alt: 'A' },
        { id: 't', type: 'text' as const, markdown: 'Skaties ![source:a](source:a "x") un $K$.' },
      ],
    },
  ],
};

it('finds every image with its place', () => {
  expect(imagesOf(withImages)).toEqual([
    { src: 'source:t', path: 'titleSlide.image.src' },
    { src: 'source:a', path: 'pages[0].blocks[0].src' },
    { src: 'source:a', path: 'pages[0].blocks[1].markdown' },
  ]);
});

it('changes the addresses and nothing else', () => {
  const changed = replaceImages(withImages, (src) =>
    src.replace('source:', 'data:image/png;base64,'),
  );
  expect(imagesOf(changed).map((image) => image.src)).toEqual(
    ['t', 'a', 'a'].map((data) => `data:image/png;base64,${data}`),
  );
  expect(changed.pages[0]?.blocks[1]).toMatchObject({
    markdown: 'Skaties ![source:a](data:image/png;base64,a "x") un $K$.',
  });
});
