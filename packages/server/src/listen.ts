import { serve } from '@hono/node-server';
import type { AddressInfo } from 'node:net';
import { createApp, type Options as AppOptions } from './app.ts';

export type Options = AppOptions & { port: number; hostname: string };

/** Starts the server; `stop` lets go of the port and the database. */
export function listen({ port, hostname, ...options }: Options) {
  const app = createApp(options);
  return new Promise<{ port: number; stop: () => Promise<void> }>((resolve) => {
    const server = serve({ fetch: app.fetch, port, hostname }, (address: AddressInfo) =>
      resolve({
        port: address.port,
        stop: () =>
          new Promise((stopped) => {
            server.close(() => {
              app.close();
              stopped();
            });
            if ('closeAllConnections' in server) server.closeAllConnections();
          }),
      }),
    );
  });
}
