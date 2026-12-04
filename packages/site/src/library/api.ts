import type { ServerProblem, Source, SourceChange } from '@heron/server/types';

export type { Source, SourceChange };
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

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  let response: Response;
  try {
    // When the sign-in has ended, the answer is a redirect to another site.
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

const sendJson = async (method: string, path: string, value: unknown, keepalive = false) =>
  (await (await call(path, { method, body: JSON.stringify(value), keepalive })).json()) as Source;

export const listSources = async () => (await (await call('sources')).json()) as Source[];

/** The same file is kept once; `known` is true if it has been there already. */
export async function uploadFile(file: Blob, name: string) {
  const response = await call(`sources?name=${encodeURIComponent(name)}`, {
    method: 'POST',
    body: file,
  });
  return { source: (await response.json()) as Source, known: response.status === 200 };
}

export const addLink = (url: string) => sendJson('POST', 'links', { url });

export const updateSource = (id: string, change: SourceChange, leaving = false) =>
  sendJson('PATCH', `sources/${id}`, change, leaving);

export const removeSource = (id: string) => call(`sources/${id}`, { method: 'DELETE' });

export const fileAddress = (id: string) => `api/sources/${id}/file`;

export const loadFile = async (id: string) => (await call(`sources/${id}/file`)).blob();
