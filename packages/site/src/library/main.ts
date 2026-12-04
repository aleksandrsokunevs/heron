import 'katex/dist/katex.min.css';
import '@heron/player/fonts';
import '@heron/player/base.css';
import '../site.css';
import '../rich/rich.css';
import './library.css';
import { HeronLibrary } from './library.ts';

document.body.prepend(new HeronLibrary());
