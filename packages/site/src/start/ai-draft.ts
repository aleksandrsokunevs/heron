// A lesson draft from Gemini through the server, or from any AI chat by copying the prompt.
import {
  DRAFT_LIMITS,
  DRAFT_MODELS,
  draftFromAnswer,
  lessonPrompt,
  type DraftRequest,
} from '@heron/ai';
import type { Lesson, LessonIssue } from '@heron/schema';
import { html, LitElement, nothing } from 'lit';
import { live } from 'lit/directives/live.js';
import { draftLesson, loadAiStatus, loadMe, loadModels, problemOf, type AiStatus } from '../api.ts';
import { t } from '../messages.ts';

const SHOWN_ISSUES = 5;
const DEFAULT_MINUTES = 45;

/** Local date, because at night UTC is still on the day before. */
const today = () => new Date().toLocaleDateString('sv-SE');

const clockText = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export class HeronAiDraft extends LitElement {
  static override properties = {
    status: { state: true },
    topic: { state: true },
    details: { state: true },
    minutes: { state: true },
    working: { state: true },
    elapsed: { state: true },
    prompt: { state: true },
    answer: { state: true },
    error: { state: true },
    issues: { state: true },
    notice: { state: true },
  };

  /** Null until the server has answered, or if it could not. */
  declare private status: AiStatus | null;
  declare private topic: string;
  declare private details: string;
  declare private minutes: number;
  declare private working: boolean;
  /** Seconds since the draft was asked for. */
  declare private elapsed: number;
  /** The prompt for another AI, once the teacher has asked for it. */
  declare private prompt: string;
  declare private answer: string;
  declare private error: string;
  declare private issues: LessonIssue[];
  declare private notice: string;
  private abort: AbortController | null = null;

  constructor() {
    super();
    this.status = null;
    this.topic = '';
    this.details = '';
    this.minutes = DEFAULT_MINUTES;
    this.working = false;
    this.elapsed = 0;
    this.prompt = '';
    this.answer = '';
    this.error = '';
    this.issues = [];
    this.notice = '';
  }

  protected override createRenderRoot() {
    return this;
  }

  private get dialog(): HTMLDialogElement | null {
    return this.querySelector('dialog');
  }

  async open(): Promise<void> {
    this.error = '';
    this.notice = '';
    this.dialog?.showModal();
    this.status = await loadAiStatus().catch(() => null);
  }

  private get valid(): boolean {
    const { minMinutes, maxMinutes } = DRAFT_LIMITS;
    return (
      this.topic.trim().length > 0 &&
      Number.isInteger(this.minutes) &&
      this.minutes >= minMinutes &&
      this.minutes <= maxMinutes
    );
  }

  private get request() {
    const details = this.details.trim();
    return { topic: this.topic.trim(), minutes: this.minutes, ...(details && { details }) };
  }

  private finish(lesson: Lesson): void {
    this.dialog?.close();
    this.dispatchEvent(new CustomEvent<Lesson>('lesson', { detail: lesson }));
  }

  private showIssues(issues: LessonIssue[]): void {
    this.issues = issues;
    this.error = t('ai.notAccepted');
  }

  private async generate(): Promise<void> {
    if (!this.valid || this.working) return;
    this.error = '';
    this.issues = [];
    this.notice = '';
    this.working = true;
    this.abort = new AbortController();
    const began = Date.now();
    this.elapsed = 0;
    const clock = setInterval(() => (this.elapsed = Math.floor((Date.now() - began) / 1000)), 1000);
    try {
      const result = await draftLesson(this.request, this.abort.signal);
      if ('lesson' in result) {
        this.finish(result.lesson as Lesson);
        return;
      }
      // The teacher can correct the answer by hand, or give it to another AI.
      this.answer = result.answer;
      this.prompt ||= await this.makePrompt();
      this.showIssues(result.issues);
    } catch (error) {
      if (!this.abort.signal.aborted) this.error = t(`problem.${problemOf(error)}`);
    } finally {
      clearInterval(clock);
      this.working = false;
      this.abort = null;
      this.status = await loadAiStatus().catch(() => this.status);
    }
  }

  private cancel(): void {
    this.abort?.abort();
  }

  private async makePrompt(): Promise<string> {
    const choice = await loadModels()
      .then(({ choice }) => choice.hidden)
      .catch((): string[] => []);
    const models = DRAFT_MODELS.filter((id) => !choice.includes(id));
    const request: DraftRequest = { ...this.request, models };
    return lessonPrompt(request);
  }

  private async showPrompt(): Promise<void> {
    if (!this.valid) return;
    this.prompt = await this.makePrompt();
    await this.updateComplete;
    this.querySelector<HTMLTextAreaElement>('.prompt')?.select();
  }

  private async copyPrompt(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.prompt);
    } catch {
      // Without the permission the text is still selected for copying by hand.
      this.querySelector<HTMLTextAreaElement>('.prompt')?.select();
      return;
    }
    this.notice = t('ai.copied');
  }

  private async useAnswer(): Promise<void> {
    this.error = '';
    this.issues = [];
    const author = (await loadMe().catch(() => null))?.name ?? '';
    const result = draftFromAnswer(this.answer, { author, today: today() });
    if (result.ok) this.finish(result.lesson);
    else this.showIssues(result.issues);
  }

  protected override render() {
    return html`<dialog
      class="dialog wide ai-draft"
      aria-labelledby="ai-title"
      @close=${() => this.cancel()}
    >
      <h2 id="ai-title">${t('ai.title')}</h2>
      <p class="intro">${t('ai.intro')}</p>
      <form
        @submit=${(e: Event) => {
          e.preventDefault();
          void this.generate();
        }}
      >
        ${this.renderFields()} ${this.renderGenerate()}
      </form>
      <div role="alert" class="wrong">
        ${
          this.error
            ? html`<p>${this.error}</p>
                ${
                  this.issues.length > 0
                    ? html`<ul class="issues">
                        ${this.issues
                          .slice(0, SHOWN_ISSUES)
                          .map(
                            ({ path, message }) =>
                              html`<li>${path ? `${path}: ` : ''}${message}</li>`,
                          )}
                        ${
                          this.issues.length > SHOWN_ISSUES
                            ? html`<li>
                                ${t('start.more', { count: this.issues.length - SHOWN_ISSUES })}
                              </li>`
                            : nothing
                        }
                      </ul>`
                    : nothing
                }`
            : nothing
        }
      </div>
      ${this.renderOther()}
      <div class="buttons">
        <button type="button" @click=${() => this.dialog?.close()}>${t('start.close')}</button>
      </div>
    </dialog>`;
  }

  private renderFields() {
    const { topic, details, minMinutes, maxMinutes } = DRAFT_LIMITS;
    return html`<label class="field">
        <span>${t('ai.topic')}</span>
        <input
          type="text"
          name="topic"
          required
          maxlength=${topic}
          .value=${live(this.topic)}
          ?disabled=${this.working}
          @input=${(e: Event) => (this.topic = (e.target as HTMLInputElement).value)}
        />
        <small>${t('ai.topicHint')}</small>
      </label>
      <label class="field minutes">
        <span>${t('ai.minutes')}</span>
        <input
          type="number"
          name="minutes"
          required
          min=${minMinutes}
          max=${maxMinutes}
          step="5"
          .value=${live(String(this.minutes))}
          ?disabled=${this.working}
          @input=${(e: Event) => (this.minutes = (e.target as HTMLInputElement).valueAsNumber)}
        />
      </label>
      <label class="field">
        <span>${t('ai.details')}</span>
        <textarea
          name="details"
          rows="4"
          maxlength=${details}
          .value=${live(this.details)}
          ?disabled=${this.working}
          @input=${(e: Event) => (this.details = (e.target as HTMLTextAreaElement).value)}
        ></textarea>
        <small>${t('ai.detailsHint')}</small>
      </label>
      <p class="privacy">${t('ai.privacy')}</p>`;
  }

  private renderGenerate() {
    const { status } = this;
    if (status && !status.available) return html`<p class="note">${t('ai.noKey')}</p>`;
    const left = status?.remaining ?? 0;
    return html`<div class="generate">
      ${
        this.working
          ? html`<p role="status" class="working">${t('ai.working')}</p>
              <span class="elapsed" aria-hidden="true">${clockText(this.elapsed)}</span>
              <button type="button" @click=${() => this.cancel()}>${t('ai.cancel')}</button>`
          : html`<button
                type="submit"
                class="primary"
                ?disabled=${!this.valid || status === null || left === 0}
              >
                ${t('ai.generate', { provider: status?.provider || 'AI' })}
              </button>
              ${
                status
                  ? html`<span class="left">${t('ai.left', { left, limit: status.limit })}</span>`
                  : nothing
              }`
      }
    </div>`;
  }

  private renderOther() {
    return html`<details class="other" ?open=${this.prompt !== ''}>
      <summary>${t('ai.other')}</summary>
      <p>${t('ai.otherText')}</p>
      ${
        this.prompt
          ? html`<label class="field">
                <span>${t('ai.prompt')}</span>
                <textarea class="prompt" rows="5" readonly .value=${this.prompt}></textarea>
              </label>
              <p class="copy">
                <button type="button" @click=${() => this.copyPrompt()}>${t('ai.copy')}</button>
                <span role="status">${this.notice}</span>
              </p>
              <label class="field">
                <span>${t('ai.answer')}</span>
                <textarea
                  class="answer"
                  rows="6"
                  spellcheck="false"
                  .value=${live(this.answer)}
                  @input=${(e: Event) => (this.answer = (e.target as HTMLTextAreaElement).value)}
                ></textarea>
                <small>${t('ai.answerHint')}</small>
              </label>
              <button
                type="button"
                ?disabled=${!this.answer.trim()}
                @click=${() => this.useAnswer()}
              >
                ${t('ai.useAnswer')}
              </button>`
          : html`<button type="button" ?disabled=${!this.valid} @click=${() => this.showPrompt()}>
              ${t('ai.makePrompt')}
            </button>`
      }
    </details>`;
  }
}

customElements.define('heron-ai-draft', HeronAiDraft);
