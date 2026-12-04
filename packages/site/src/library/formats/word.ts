import { renderAsync } from 'docx-preview';

/** Shows a Word document with its pages, styles and images. */
export async function renderWord(file: Blob, container: HTMLElement): Promise<void> {
  await renderAsync(file, container, undefined, {
    useBase64URL: true,
    renderAltChunks: false,
    ignoreLastRenderedPageBreak: false,
  });
  for (const link of container.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const address = link.getAttribute('href') ?? '';
    if (/^(https?|mailto):/i.test(address)) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    } else if (!address.startsWith('#')) link.removeAttribute('href');
  }
}
