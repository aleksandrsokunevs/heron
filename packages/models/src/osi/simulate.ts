// How data goes down the layers of the sender, over the wire and up the layers of the receiver.

export const PROTOCOLS = ['tcp', 'udp'] as const;
export type Protocol = (typeof PROTOCOLS)[number];

/** Layers from the top; the application layer stands for layers 7–5 of the OSI model. */
export const LAYERS = ['application', 'transport', 'network', 'link', 'physical'] as const;
export type Layer = (typeof LAYERS)[number];

export type Field = { key: string; value: string };
export type Header = {
  layer: Exclude<Layer, 'application' | 'physical'>;
  name: string;
  /** Bytes before the data. */
  bytes: number;
  /** Bytes after the data: the checksum of Ethernet and the padding to its minimum size. */
  trailer: number;
  fields: Field[];
};

/** Everything the data gets on the way down, from the inside out. */
export type Frame = { data: number; headers: Header[] };

/** Ethernet carries at least 46 bytes; a shorter packet is padded. */
export const ETHERNET_MIN_PAYLOAD = 46;
const SOURCE_PORT = 49152;
const PORTS: Record<Protocol, number> = { tcp: 80, udp: 53 };
const IP_PROTOCOL: Record<Protocol, number> = { tcp: 6, udp: 17 };

export function bytesOf(message: string): number {
  return new TextEncoder().encode(message).length;
}

export function encapsulate(message: string, protocol: Protocol): Frame {
  const data = bytesOf(message);
  const transport: Header =
    protocol === 'tcp'
      ? {
          layer: 'transport',
          name: 'TCP',
          bytes: 20,
          trailer: 0,
          fields: [
            { key: 'sourcePort', value: String(SOURCE_PORT) },
            { key: 'destinationPort', value: String(PORTS.tcp) },
            { key: 'sequence', value: '1' },
          ],
        }
      : {
          layer: 'transport',
          name: 'UDP',
          bytes: 8,
          trailer: 0,
          fields: [
            { key: 'sourcePort', value: String(SOURCE_PORT) },
            { key: 'destinationPort', value: String(PORTS.udp) },
            { key: 'length', value: String(8 + data) },
          ],
        };
  const network: Header = {
    layer: 'network',
    name: 'IP',
    bytes: 20,
    trailer: 0,
    fields: [
      { key: 'sourceIp', value: '192.168.1.10' },
      { key: 'destinationIp', value: '10.0.0.5' },
      { key: 'ttl', value: '64' },
      { key: 'protocol', value: String(IP_PROTOCOL[protocol]) },
    ],
  };
  const packet = data + transport.bytes + network.bytes;
  const padding = Math.max(0, ETHERNET_MIN_PAYLOAD - packet);
  const link: Header = {
    layer: 'link',
    name: 'Ethernet',
    bytes: 14,
    trailer: 4 + padding,
    fields: [
      { key: 'destinationMac', value: '00:1a:2b:3c:4d:5e' },
      { key: 'sourceMac', value: '00:aa:bb:cc:dd:ee' },
      { key: 'type', value: '0x0800' },
      ...(padding > 0 ? [{ key: 'padding', value: `${padding} B` }] : []),
    ],
  };
  return { data, headers: [transport, network, link] };
}

/** Size with the first `count` headers, bytes. */
export function sizeWith({ data, headers }: Frame, count: number): number {
  return headers.slice(0, count).reduce((sum, h) => sum + h.bytes + h.trailer, data);
}

export type Stage = {
  side: 'sender' | 'receiver';
  layer: Layer;
  /** Headers the data has here. */
  headers: number;
};

/** Down the sender, over the wire between the two physical layers, up the receiver. */
export const STAGES: readonly Stage[] = [
  ...LAYERS.map((layer, i) => ({ side: 'sender' as const, layer, headers: Math.min(i, 3) })),
  ...[...LAYERS]
    .reverse()
    .map((layer, i) => ({ side: 'receiver' as const, layer, headers: Math.min(4 - i, 3) })),
];
export const LAST = STAGES.length - 1;

export type Moment = {
  /** The stage the data is at, or leaves. */
  stage: Stage;
  /** The stage it goes to; the same at the end. */
  next: Stage;
  /** 0 at `stage`, 1 at `next`. */
  progress: number;
};

export function momentAt(position: number): Moment {
  const clamped = Math.min(LAST, Math.max(0, position));
  const index = Math.min(Math.floor(clamped), LAST);
  return {
    stage: STAGES[index] as Stage,
    next: STAGES[Math.min(index + 1, LAST)] as Stage,
    progress: clamped - index,
  };
}

export type Motion = {
  mode: 'stopped' | 'step' | 'run';
  /** Position at the moment `at`: the index of the stage, with the part of the way to the next. */
  position: number;
  /** Clock time, ms, so that two windows on one computer show the same. */
  at: number;
};

/** Position now. The motion needs no messages while it runs, only its beginning. */
export function positionAt({ mode, position, at }: Motion, stepTime: number, now: number): number {
  if (mode === 'stopped') return position;
  const limit = mode === 'step' ? Math.min(LAST, Math.floor(position) + 1) : LAST;
  return Math.min(limit, position + Math.max(0, now - at) / 1000 / stepTime);
}
