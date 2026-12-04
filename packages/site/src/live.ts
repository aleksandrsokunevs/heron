// Windows of the same browser tell each other at once what is being changed.
import type { Brand, Lesson } from '@heron/schema';

export type LiveMessage =
  /** `version` is there once the server has it. */
  | { type: 'draft'; id: string; lesson: Lesson; version?: number }
  /** A window that has just opened wants to know what the others have. */
  | { type: 'ask'; id: string }
  | { type: 'brand'; brand: Brand | null };

/** Calls `listener` for messages of other windows and other channels of this one. */
export function openLive(listener: (message: LiveMessage) => void) {
  const channel = new BroadcastChannel('heron');
  channel.onmessage = ({ data }: MessageEvent<LiveMessage>) => listener(data);
  return {
    send: (message: LiveMessage) => channel.postMessage(message),
    close: () => channel.close(),
  };
}
export type Live = ReturnType<typeof openLive>;
