import '@heron/player/fonts';
import '@heron/player/base.css';
import '../site.css';
import './brand.css';
import { HeronBrand } from './page.ts';

document.body.prepend(new HeronBrand());
