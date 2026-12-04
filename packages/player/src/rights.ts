import type { LessonMeta } from '@heron/schema';
import { html, nothing } from 'lit';
import { t } from './messages.ts';

/** Rights metadata, the same in every exported file. */
export function renderRights(meta: LessonMeta) {
  return html`<span>${t('meta.authors', { value: meta.authors.join(', ') })}</span>
    <span>${t('meta.rightsHolder', { value: meta.rightsHolder })}</span>
    <span>${t('meta.license', { value: meta.license })}</span>
    ${meta.origin ? html`<span>${t('meta.origin', { value: meta.origin })}</span>` : nothing}
    <span>${t('meta.madeWith')}</span>`;
}
