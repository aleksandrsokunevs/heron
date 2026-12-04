import '@heron/player/fonts';
import '@heron/player/base.css';
import '../site.css';
import '../people.css';
import { HeronFeedback } from './feedback.ts';

document.body.prepend(new HeronFeedback());
