import '@heron/player/fonts';
import '@heron/player/base.css';
import '../site.css';
import '../people.css';
import './models.css';
import { HeronModels } from './models.ts';

document.body.prepend(new HeronModels());
