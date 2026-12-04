import { serve } from '@hono/node-server';
import type { AddressInfo } from 'node:net';
import { createApp, SourceStore } from './app.ts';

export type Options = { data: string; site: string; port: number; hostname: string };

/** Starts the server; `stop` lets go of the port and the database. */
export function listen({ data, site, port, hostname }: Options) {
  const store = new SourceStore(data);
  const app = createApp({ store, site });
  return new Promise<{ port: number; stop: () => Promise<void> }>((resolve) => {
    const server = serve({ fetch: app.fetch, port, hostname }, (address: AddressInfo) =>
      resolve({
        port: address.port,
        stop: () =>
          new Promise((stopped) => {
            server.close(() => {
              store.close();
              stopped();
            });
            if ('closeAllConnections' in server) server.closeAllConnections();
          }),
      }),
    );
  });
}
