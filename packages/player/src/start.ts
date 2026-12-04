import 'katex/dist/katex.min.css';
import './fonts.ts';
import type { Brand, Lesson } from '@heron/schema';
import { applyBrand } from './brand.ts';
import { BRAND_ELEMENT_ID, DATA_ELEMENT_ID, type Assets, type EmbeddedLesson } from './embed.ts';

type Player = HTMLElement & { lesson: Lesson | null; assets: Assets; brand: Brand | null };

/** Puts the player on the page and gives it the lesson that the exporter embedded. */
export function start(Player: new () => Player): void {
  const player = new Player();
  const brand = document.getElementById(BRAND_ELEMENT_ID)?.textContent;
  if (brand) {
    player.brand = JSON.parse(brand) as Brand;
    applyBrand(player.brand);
  }
  const data = document.getElementById(DATA_ELEMENT_ID)?.textContent;
  if (data) {
    // The exporter has already validated the lesson against the schema.
    const { lesson, assets } = JSON.parse(data) as EmbeddedLesson;
    player.assets = assets;
    player.lesson = lesson;
  }
  document.body.prepend(player);
}
