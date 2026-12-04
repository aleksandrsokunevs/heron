import '@heron/player/fonts';
import '@heron/player/base.css';
import '../site.css';
import '../people.css';
import { HeronAccount } from './account.ts';

document.body.prepend(new HeronAccount());
