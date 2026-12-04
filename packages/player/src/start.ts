import 'katex/dist/katex.min.css';
import type { Lesson } from '@heron/schema';
import { DATA_ELEMENT_ID, type Assets, type EmbeddedLesson } from './embed.ts';

type Player = HTMLElement & { lesson: Lesson | null; assets: Assets };

/** Puts the player on the page and gives it the lesson that the exporter embedded. */
export function start(Player: new () => Player): void {
  const player = new Player();
  const data = document.getElementById(DATA_ELEMENT_ID)?.textContent;
  if (data) {
    // The exporter has already validated the lesson against the schema.
    const { lesson, assets } = JSON.parse(data) as EmbeddedLesson;
    player.assets = assets;
    player.lesson = lesson;
  }
  document.body.prepend(player);
}
