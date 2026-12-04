import 'katex/dist/katex.min.css';
import './player.css';
import { DATA_ELEMENT_ID, type EmbeddedLesson } from './embed.ts';
import { HeronPlayer } from './player.ts';

const player = document.querySelector('heron-player');
const data = document.getElementById(DATA_ELEMENT_ID)?.textContent;
if (player instanceof HeronPlayer && data) {
  // The exporter has already validated the lesson against the schema.
  const { lesson, assets } = JSON.parse(data) as EmbeddedLesson;
  player.assets = assets;
  player.lesson = lesson;
}
