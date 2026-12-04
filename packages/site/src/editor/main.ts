import '@heron/player/base.css';
import '../site.css';
import './editor.css';
import { HeronEditor } from './editor.ts';

const editor = new HeronEditor();
editor.draftId = new URLSearchParams(location.search).get('draft') ?? '';
document.body.prepend(editor);
