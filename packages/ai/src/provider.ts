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

export type AiProvider = {
  /** Shown to the person, for example "Google Gemini". */
  readonly name: string;
  /** The text of the answer; JSON when `json` is set. */
  generate(prompt: string, options?: { json?: boolean; signal?: AbortSignal }): Promise<string>;
};
