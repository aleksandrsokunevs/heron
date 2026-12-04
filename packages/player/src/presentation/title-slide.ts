import type { Brand, Lesson } from '@heron/schema';
import { html, nothing, svg } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { renderLogo } from '../brand.ts';
import type { ContentRenderer } from '../content.ts';
import wordmarkInverse from '../logo/heron-wordmark-inverse.svg?raw';
import wordmark from '../logo/heron-wordmark.svg?raw';
import { renderRights } from '../rights.ts';
import { t } from './messages.ts';

/** "2026. gada 4. decembris"; the time zone must not move the day. */
const formatDate = (date: string) =>
  new Intl.DateTimeFormat('lv-LV', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date));

/** The spinning ball of Hero of Alexandria, as on the cover of the Heron brand. */
const motif = html`<svg viewBox="0 0 520 720" aria-hidden="true">
  ${svg`<rect class="slab" x="40" y="0" width="180" height="720" />
    <rect class="tile" x="372" y="-20" width="200" height="230" rx="8" />
    <rect class="band" x="196" y="560" width="340" height="84" rx="4" />
    <circle class="ball" cx="290" cy="356" r="132" />
    <path class="jet" d="M290 224H424l30-30M290 488H156l-30 30" />
    ${[
      [447, 421],
      [411, 477],
      [447, 291],
      [169, 235],
      [224, 199],
    ].map(([x, y]) => svg`<circle class="steam" cx=${x} cy=${y} r="6" />`)}`}
</svg>`;

/** The opening slide: title, goal and date of the lesson in one of the three layouts. */
export function renderTitleSlide(lesson: Lesson, brand: Brand | null, content: ContentRenderer) {
  const layout = lesson.titleSlide?.layout ?? 'dark';
  const image = layout === 'picture' ? lesson.titleSlide?.image : undefined;
  const goals = (lesson.goal ?? '').split('\n').filter((line) => line.trim());
  const mark = layout === 'dark' ? wordmarkInverse : wordmark;
  return html`<div class="slide title-slide ${layout}">
    ${
      layout === 'picture'
        ? html`<div class="picture ${image && content.isDrawing(image.src) ? 'drawing' : ''}">
            ${
              image
                ? html`<img src=${content.source(image.src)} alt=${image.alt ?? ''} />
                    ${image.credit ? html`<small>${image.credit}</small>` : nothing}`
                : motif
            }
          </div>`
        : nothing
    }
    <div class="body">
      <div class="mark">${brand ? renderLogo(brand) : unsafeHTML(mark)}</div>
      <div class="blocks">
        <h2>${lesson.title}</h2>
        ${
          goals.length > 0
            ? html`<div class="goal">
                <h3>${t(goals.length > 1 ? 'title.goals' : 'title.goal')}</h3>
                ${
                  goals.length > 1
                    ? html`<ul>
                        ${goals.map((goal) => html`<li>${goal}</li>`)}
                      </ul>`
                    : html`<p>${goals}</p>`
                }
              </div>`
            : nothing
        }
        ${
          lesson.date
            ? html`<p class="date">
                <time datetime=${lesson.date}>${formatDate(lesson.date)}</time>
              </p>`
            : nothing
        }
      </div>
    </div>
    <div class="rights">${renderRights(lesson.meta)}</div>
  </div>`;
}
