import type {
  Account,
  Feedback,
  FeedbackStatus,
  Me,
  NewFeedback,
  ServerProblem,
} from '@heron/server/types';

export type { Account, Feedback, Me };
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
