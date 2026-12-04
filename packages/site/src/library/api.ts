import type { Source, SourceChange } from '@heron/server/types';
import { call, get, send } from '../api.ts';

export { ApiError, problemOf } from '../api.ts';
export type { Source, SourceChange };

export const listSources = () => get<Source[]>('sources');

/** The same file is kept once; `known` is true if it has been there already. */
export async function uploadFile(file: Blob, name: string) {
  const response = await call(`sources?name=${encodeURIComponent(name)}`, {
    method: 'POST',
    body: file,
  });
  return { source: (await response.json()) as Source, known: response.status === 200 };
}

export const addLink = async (url: string) =>
  (await (await send('POST', 'links', { url })).json()) as Source;

export const updateSource = (id: string, change: SourceChange, leaving = false) =>
  send('PATCH', `sources/${id}`, change, leaving);

export const removeSource = (id: string) => send('DELETE', `sources/${id}`);

export const fileAddress = (id: string) => `api/sources/${id}/file`;

export const loadFile = async (id: string) => (await call(`sources/${id}/file`)).blob();
