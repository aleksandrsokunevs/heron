import type {
  Account,
  AiSettings,
  AiSettingsView,
  AiStatus,
  DraftAnswer,
  DraftRequestInput,
  Feedback,
  FeedbackStatus,
  Me,
  ModelChoice,
  ModelLibrary,
  NewFeedback,
  ServerProblem,
} from '@heron/server/types';

export type {
  Account,
  AiSettings,
  AiSettingsView,
  AiStatus,
  Feedback,
  Me,
  ModelChoice,
  ModelLibrary,
};
export type { StoredModel } from '@heron/server/types';
export type ApiProblem = ServerProblem | 'offline';

export class ApiError extends Error {
  readonly problem: ApiProblem;
  constructor(problem: ApiProblem) {
    super(problem);
    this.problem = problem;
  }
}

export const problemOf = (error: unknown): ApiProblem =>
  error instanceof ApiError ? error.problem : 'failed';

export async function call(path: string, init: RequestInit = {}): Promise<Response> {
  let response: Response;
  try {
    // A proxy with its own sign-in answers with a redirect to another site.
    response = await fetch(`api/${path}`, { ...init, redirect: 'error' });
  } catch {
    throw new ApiError('offline');
  }
  if (response.ok) return response;
  try {
    throw new ApiError(((await response.json()) as { problem: ServerProblem }).problem);
  } catch (error) {
    throw error instanceof ApiError ? error : new ApiError('offline');
  }
}

/** `leaving` lets the request finish after the page is closed. */
export const send = (method: string, path: string, value?: unknown, leaving = false) =>
  call(path, {
    method,
    keepalive: leaving,
    ...(value !== undefined && { body: JSON.stringify(value) }),
  });

export const get = async <T>(path: string) => (await (await call(path)).json()) as T;

let me: Promise<Me> | undefined;
/** The person who has signed in, asked once for a page. */
export function loadMe(): Promise<Me> {
  me ??= get<Me>('me').catch((error: unknown) => {
    me = undefined;
    throw error;
  });
  return me;
}

export const signInAddress = () =>
  `login.html?to=${encodeURIComponent(location.pathname + location.search + location.hash)}`;

export async function signOut(): Promise<void> {
  await send('POST', 'logout');
  location.assign('login.html');
}

export const listAccounts = () => get<Account[]>('users');
export const blockAccount = (id: string, blocked: boolean) =>
  send('PATCH', `users/${id}`, { blocked });
export const removeAccount = (id: string) => send('DELETE', `users/${id}`);

export const listFeedback = () => get<Feedback[]>('feedback');
export const sendFeedback = (feedback: NewFeedback) => send('POST', 'feedback', feedback);
export const replyToFeedback = (id: string, text: string) =>
  send('POST', `feedback/${id}/messages`, { text });
export const setFeedbackStatus = (id: string, status: FeedbackStatus) =>
  send('PATCH', `feedback/${id}`, { status });
export const markFeedbackRead = (id: string) => send('POST', `feedback/${id}/read`);
export const removeFeedback = (id: string) => send('DELETE', `feedback/${id}`);

export const loadModels = () => get<ModelLibrary>('models');
export const addModel = async (file: unknown) =>
  (await (await send('POST', 'models', { file })).json()) as ModelLibrary['models'][number];
export const replaceModel = async (id: string, file: unknown) =>
  (await (await send('PUT', `models/${id}`, { file })).json()) as ModelLibrary['models'][number];
export const shareModel = (id: string, shared: boolean) =>
  send('PATCH', `models/${id}`, { shared });
export const removeModel = (id: string) => send('DELETE', `models/${id}`);
export const saveModelChoice = (choice: ModelChoice) => send('PUT', 'model-choice', choice);

export const loadAiStatus = () => get<AiStatus>('ai');
export const loadAiSettings = () => get<AiSettingsView>('ai/settings');
export const saveAiSettings = (settings: AiSettings) => send('PUT', 'ai/settings', settings);
/** How often the page asks whether a draft is ready. */
const DRAFT_POLL = 2000;

const pause = (time: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, time);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new ApiError('failed'));
    });
  });

/**
 * A lesson from the AI of the server; cancelling the signal stops it. The server makes it in the
 * background, because it can take longer than a proxy keeps one request open.
 */
export async function draftLesson(request: DraftRequestInput, signal: AbortSignal) {
  const { id } = (await (
    await call('ai/lesson', { method: 'POST', body: JSON.stringify(request), signal })
  ).json()) as { id: string };
  signal.addEventListener(
    'abort',
    () => void call(`ai/lesson/${id}`, { method: 'DELETE' }).catch(() => {}),
  );
  let lost = 0;
  for (;;) {
    await pause(DRAFT_POLL, signal);
    let response: Response;
    try {
      response = await call(`ai/lesson/${id}`, { signal });
      lost = 0;
    } catch (error) {
      // A short break in the connection does not end the draft.
      if (problemOf(error) === 'offline' && !signal.aborted && ++lost < 5) continue;
      throw error;
    }
    if (response.status === 202) continue;
    void call(`ai/lesson/${id}`, { method: 'DELETE' }).catch(() => {});
    const state = (await response.json()) as { answer: DraftAnswer } | { problem: ServerProblem };
    if ('problem' in state) throw new ApiError(state.problem);
    return state.answer;
  }
}
