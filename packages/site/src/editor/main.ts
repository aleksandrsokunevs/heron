import 'katex/dist/katex.min.css';
import '@heron/player/fonts';
import '@heron/player/base.css';
import '../site.css';
import './editor.css';
import '../rich/rich.css';
import { HeronEditor } from './editor.ts';

const editor = new HeronEditor();
editor.draftId = new URLSearchParams(location.search).get('draft') ?? '';
document.body.prepend(editor);
