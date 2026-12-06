// What Heron needs from any AI service. Gemini is the first; others can be added beside it.

/** Why an answer did not come; the site explains each to the person. */
export type AiProblem =
  /** The service limits how much it is used, now or for today. */
  | 'quota'
  /** The service would not answer this request. */
  | 'refused'
  /** The answer did not fit into the length that the service allows. */
  | 'long'
  /** The service is down or did not answer in time. */
  | 'unavailable'
  | 'failed';

export class AiError extends Error {
  readonly problem: AiProblem;
  constructor(problem: AiProblem, detail = '') {
    super(detail ? `${problem}: ${detail}` : problem);
    this.problem = problem;
  }
}

/** How long the model may reason before it answers; `default` leaves it to the model. */
export const THINKING_LEVELS = ['default', 'low', 'medium', 'high'] as const;
export type ThinkingLevel = (typeof THINKING_LEVELS)[number];
/** The author's choice (2026-12-06): the default level of Gemini took over 90 s for a lesson. */
export const DEFAULT_THINKING: ThinkingLevel = 'medium';

export type AiOptions = {
  json?: boolean;
  signal?: AbortSignal;
  /** Instead of the model the provider was made with. */
  model?: string;
  thinking?: ThinkingLevel;
};

export type AiProvider = {
  /** Shown to the person, for example "Google Gemini". */
  readonly name: string;
  /** The text of the answer; JSON when `json` is set. */
  generate(prompt: string, options?: AiOptions): Promise<string>;
};
