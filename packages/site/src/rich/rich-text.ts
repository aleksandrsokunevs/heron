import { Editor } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';
import katex from 'katex';
import { html, LitElement, nothing, type PropertyValues } from 'lit';
import { live } from 'lit/directives/live.js';
import { t } from '../messages.ts';
import { documentExtensions, Formula, isLossless, toDocument, toMarkdown } from './document.ts';
import './formula-input.ts';
import type { FormulaChangeEvent } from './formula-input.ts';

const VisibleFormula = Formula.extend({
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('span');
      dom.className = 'math';
      const latex = String(node.attrs['latex']);
      if (latex.trim()) dom.innerHTML = katex.renderToString(latex, { throwOnError: false });
      else dom.textContent = t('rich.emptyFormula');
      return { dom };
    };
  },
});

export type RichTextEvent = CustomEvent<string>;

/** Text as the class will see it. The value is the Markdown of the lesson. */
export class HeronRichText extends LitElement {
  static override properties = {
    value: { attribute: false },
    label: { attribute: false },
    source: { state: true },
    /** The text has something that only Markdown can keep. */
    sourceOnly: { state: true },
    active: { state: true },
    address: { state: true },
  };

  declare value: string;
  declare label: string;
  declare private source: boolean;
  declare private sourceOnly: boolean;
  declare private active: boolean;
  /** Address in the link panel; null if the panel is closed. */
  declare private address: string | null;

  private editor: Editor | undefined;
  private shown: string | undefined;

  constructor() {
    super();
    this.value = '';
    this.label = '';
    this.source = false;
    this.sourceOnly = false;
    this.active = false;
    this.address = null;
    this.addEventListener('focusin', () => (this.active = true));
    // The formula field moves the focus in two steps, with nothing focused in between.
    this.addEventListener('focusout', () =>
      setTimeout(() => (this.active = this.contains(document.activeElement))),
    );
  }

  protected override createRenderRoot() {
    return this;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.editor?.destroy();
    this.editor = undefined;
    this.shown = undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.requestUpdate();
  }

  override focus(): void {
    void this.updateComplete.then(() => {
      if (this.source) this.querySelector('textarea')?.focus();
      else this.editor?.commands.focus('end');
    });
  }

  private send(value: string): void {
    this.shown = value;
    this.value = value;
    this.dispatchEvent(new CustomEvent<string>('heron-text', { detail: value }));
  }

  private createEditor(element: Element): Editor {
    return new Editor({
      element,
      extensions: [...documentExtensions, VisibleFormula],
      editorProps: {
        attributes: {
          class: 'text',
          role: 'textbox',
          'aria-multiline': 'true',
          'aria-label': this.label,
        },
        handleClickOn: (_view, _position, node) => {
          if (node.type.name === 'formula') this.editClickedFormula();
          return false;
        },
        // Pictures cannot be added here yet, and the ones from Word are links to its own files.
        transformPastedHTML: (pasted) => pasted.replace(/<img\b[^>]*>/gi, ''),
      },
      onUpdate: ({ editor }) => this.send(toMarkdown(editor.state.doc)),
      onTransaction: () => this.requestUpdate(),
      onSelectionUpdate: () => {
        this.address = null;
        this.removeEmptyFormulas();
      },
    });
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (!changed.has('value') || this.value === this.shown) return;
    this.sourceOnly = !isLossless(this.value);
    if (this.sourceOnly) this.source = true;
  }

  protected override updated(): void {
    const place = this.querySelector('.editor-place');
    if (!place) return;
    this.editor ??= this.createEditor(place);
    if (this.value === this.shown || this.source) return;
    this.shown = this.value;
    this.editor.commands.setContent(toDocument(this.value).toJSON() as object, {
      emitUpdate: false,
    });
  }

  private setSource(source: boolean): void {
    this.sourceOnly = !source && !isLossless(this.value);
    this.source = source || this.sourceOnly;
    if (!this.source) this.shown = undefined;
    this.focus();
  }

  private get formula(): { position: number; latex: string } | null {
    const selection = this.editor?.state.selection;
    if (!(selection instanceof NodeSelection) || selection.node.type.name !== 'formula')
      return null;
    return { position: selection.from, latex: String(selection.node.attrs['latex']) };
  }

  private async addFormula(): Promise<void> {
    const { editor } = this;
    if (!editor) return;
    const position = editor.state.selection.from;
    editor.chain().insertContent({ type: 'formula' }).setNodeSelection(position).run();
    this.active = true;
    await this.updateComplete;
    this.querySelector('heron-formula')?.focus();
  }

  /** ProseMirror finishes a click a moment later and would take the focus back. */
  private editClickedFormula(): void {
    setTimeout(() => {
      if (this.formula) this.querySelector('heron-formula')?.focus();
    }, 60);
  }

  private setFormula(position: number, latex: string): void {
    if (!this.editor) return;
    const { state, view } = this.editor;
    const change = state.tr.setNodeMarkup(position, undefined, { latex });
    view.dispatch(change.setSelection(NodeSelection.create(change.doc, position)));
  }

  private leaveFormula(position: number): void {
    this.querySelector('heron-formula')?.flush();
    this.editor
      ?.chain()
      .setTextSelection(position + 1)
      .focus()
      .run();
  }

  private removeEmptyFormulas(): void {
    if (!this.editor) return;
    const { state, view } = this.editor;
    const selected = this.formula?.position;
    const empty: number[] = [];
    state.doc.descendants((node, position) => {
      if (node.type.name !== 'formula' || position === selected) return;
      if (!String(node.attrs['latex']).trim()) empty.push(position);
    });
    if (empty.length === 0) return;
    const change = state.tr;
    for (const position of empty.reverse()) change.delete(position, position + 1);
    view.dispatch(change);
  }

  private setLink(): void {
    const address = (this.address ?? '').trim();
    const full = /^[a-z]+:/i.test(address) ? address : `https://${address}`;
    const chain = this.editor?.chain().focus().extendMarkRange('link');
    if (address && /^(https?|mailto):./i.test(full)) chain?.setLink({ href: full }).run();
    else chain?.unsetLink().run();
    this.address = null;
  }

  protected override render() {
    return html`<div class="rich">
      ${this.renderToolbar()} ${this.address === null ? nothing : this.renderLink(this.address)}
      <div class="editor-place" ?hidden=${this.source}></div>
      ${
        this.source
          ? html`<textarea
              rows="3"
              class="code"
              aria-label=${this.label}
              .value=${live(this.value)}
              @input=${(e: Event) => this.send((e.target as HTMLTextAreaElement).value)}
            ></textarea>`
          : this.renderFormula()
      }
      ${this.sourceOnly ? html`<small>${t('rich.sourceOnly')}</small>` : nothing}
      ${this.source && !this.sourceOnly ? html`<small>${t('block.textHint')}</small>` : nothing}
    </div>`;
  }

  private renderToolbar() {
    const { editor, source } = this;
    const button = (label: string, sign: unknown, action: () => void, pressed?: boolean) =>
      html`<button
        type="button"
        aria-label=${label}
        title=${label}
        aria-pressed=${pressed === undefined ? nothing : String(pressed)}
        @mousedown=${(e: Event) => e.preventDefault()}
        @click=${action}
      >
        ${sign}
      </button>`;
    const is = (name: string, attributes?: object) => editor?.isActive(name, attributes) ?? false;
    const run = () => editor?.chain().focus();
    return html`<div class="toolbar" role="toolbar" aria-label=${t('rich.toolbar')}>
      ${
        source
          ? nothing
          : html`${button(t('rich.bold'), html`<b>B</b>`, () => run()?.toggleBold().run(), is('bold'))}
            ${button(t('rich.italic'), html`<i>I</i>`, () => run()?.toggleItalic().run(), is('italic'))}
            ${button(
              t('rich.heading'),
              t('rich.headingSign'),
              () => run()?.toggleHeading({ level: 1 }).run(),
              is('heading', { level: 1 }),
            )}
            ${button(t('rich.bullets'), '•', () => run()?.toggleBulletList().run(), is('bulletList'))}
            ${button(t('rich.numbers'), '1.', () => run()?.toggleOrderedList().run(), is('orderedList'))}
            ${button(t('rich.formula'), html`<i>f</i>(x)`, () => this.addFormula())}
            ${button(
              t('rich.link'),
              t('rich.linkSign'),
              () => {
                this.address = String(editor?.getAttributes('link')['href'] ?? '');
              },
              is('link'),
            )}
            ${
              this.active && is('table')
                ? html`${button(t('rich.addRow'), t('rich.addRowSign'), () => run()?.addRowAfter().run())}
                  ${button(t('rich.addColumn'), t('rich.addColumnSign'), () =>
                    run()?.addColumnAfter().run(),
                  )}
                  ${button(t('rich.deleteRow'), t('rich.deleteRowSign'), () => run()?.deleteRow().run())}
                  ${button(t('rich.deleteColumn'), t('rich.deleteColumnSign'), () =>
                    run()?.deleteColumn().run(),
                  )}
                  ${button(t('rich.deleteTable'), t('rich.deleteTableSign'), () =>
                    run()?.deleteTable().run(),
                  )}`
                : button(t('rich.table'), t('rich.tableSign'), () =>
                    run()?.insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run(),
                  )
            }`
      }
      <button
        type="button"
        class="source"
        aria-pressed=${String(source)}
        title=${t('rich.sourceHint')}
        @click=${() => this.setSource(!source)}
      >
        Markdown
      </button>
    </div>`;
  }

  private renderLink(address: string) {
    return html`<form
      class="panel"
      @submit=${(e: Event) => {
        e.preventDefault();
        this.setLink();
      }}
    >
      <input
        type="text"
        placeholder="https://"
        aria-label=${t('rich.address')}
        .value=${live(address)}
        @input=${(e: Event) => (this.address = (e.target as HTMLInputElement).value)}
      />
      <button type="submit">${t('rich.setLink')}</button>
    </form>`;
  }

  private renderFormula() {
    const { formula } = this;
    if (!formula || !this.active) return nothing;
    const { position, latex } = formula;
    return html`<div
      class="panel"
      tabindex="-1"
      @keydown=${{
        // Before the formula field, for which Escape means LaTeX.
        capture: true,
        handleEvent: (e: KeyboardEvent) => {
          const inField = (e.target as Element).closest('math-field, textarea') !== null;
          if (e.key !== 'Escape' && !(e.key === 'Enter' && inField)) return;
          e.preventDefault();
          e.stopPropagation();
          this.leaveFormula(position);
        },
      }}
    >
      <heron-formula
        .latex=${latex}
        .label=${t('rich.formula')}
        @heron-formula=${(e: FormulaChangeEvent) => this.setFormula(position, e.detail)}
      ></heron-formula>
      <button type="button" @click=${() => this.leaveFormula(position)}>${t('rich.done')}</button>
    </div>`;
  }
}

customElements.define('heron-rich-text', HeronRichText);

declare global {
  interface HTMLElementTagNameMap {
    'heron-rich-text': HeronRichText;
  }
}
