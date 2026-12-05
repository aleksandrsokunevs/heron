import wordmark from '@heron/player/logo/heron-wordmark.svg';
import type { FeedbackPage } from '@heron/server/types';
import { html, LitElement } from 'lit';
import '../me/me.ts';
import { t } from '../messages.ts';
import './bar.css';

/** The three places of the site. */
export type Section = 'lessons' | 'models' | 'library';

const SECTIONS: readonly { id: Section; href: string }[] = [
  { id: 'lessons', href: './' },
  { id: 'models', href: 'models.html' },
  { id: 'library', href: 'library.html' },
];

/** The bar on top of every page of the site: where you are, the other places, and you. */
export class HeronBar extends LitElement {
  static override properties = {
    current: {},
    page: {},
  };

  /** The section of this page; none on the pages about the person. */
  declare current: Section | '';
  /** Where a suggestion is sent from. */
  declare page: FeedbackPage;

  constructor() {
    super();
    this.current = '';
    this.page = 'start';
  }

  protected override createRenderRoot() {
    return this;
  }

  protected override render() {
    return html`<header class="site-bar">
      <a class="home" href="./">
        <img src=${wordmark} alt=${t('bar.home')} width="100" height="40" />
      </a>
      <nav aria-label=${t('bar.label')}>
        ${SECTIONS.map(
          ({ id, href }) =>
            html`<a href=${href} aria-current=${id === this.current ? 'page' : 'false'}
              >${t(`bar.${id}`)}</a
            >`,
        )}
      </nav>
      <heron-me page=${this.page}></heron-me>
    </header>`;
  }
}

if (!customElements.get('heron-bar')) customElements.define('heron-bar', HeronBar);

declare global {
  interface HTMLElementTagNameMap {
    'heron-bar': HeronBar;
  }
}
