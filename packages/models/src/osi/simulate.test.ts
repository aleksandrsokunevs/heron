import { describe, expect, it } from 'vitest';
import { bytesOf, encapsulate, LAST, momentAt, positionAt, sizeWith, STAGES } from './simulate.ts';

describe('encapsulate', () => {
  it('counts the bytes of the message in UTF-8', () => {
    expect(bytesOf('Sveiki')).toBe(6);
    expect(bytesOf('Ķēde')).toBe(6);
  });

  it('adds TCP, IP and Ethernet with their known sizes', () => {
    const frame = encapsulate('x'.repeat(100), 'tcp');
    expect(frame.headers.map((h) => [h.name, h.bytes, h.trailer])).toEqual([
      ['TCP', 20, 0],
      ['IP', 20, 0],
      ['Ethernet', 14, 4],
    ]);
    expect([0, 1, 2, 3].map((n) => sizeWith(frame, n))).toEqual([100, 120, 140, 158]);
  });

  it('gives UDP an 8 byte header with the length of the datagram', () => {
    const frame = encapsulate('x'.repeat(100), 'udp');
    const [udp, ip] = frame.headers;
    expect(udp?.bytes).toBe(8);
    expect(udp?.fields.find((f) => f.key === 'length')?.value).toBe('108');
    expect(ip?.fields.find((f) => f.key === 'protocol')?.value).toBe('17');
    expect(sizeWith(frame, 3)).toBe(146);
  });

  it('pads a short packet to the 64 byte minimum of Ethernet', () => {
    // 7 + 8 + 20 = 35 bytes, so 11 bytes of padding.
    const frame = encapsulate('Sveiki!', 'udp');
    const link = frame.headers[2];
    expect(link?.trailer).toBe(4 + 11);
    expect(link?.fields.find((f) => f.key === 'padding')?.value).toBe('11 B');
    expect(sizeWith(frame, 3)).toBe(64);
    expect(encapsulate('x'.repeat(6), 'tcp').headers[2]?.trailer).toBe(4);
  });
});

describe('stages', () => {
  it('goes down the sender and up the receiver', () => {
    expect(STAGES.map((s) => `${s.side[0]}${s.layer[0]}${s.headers}`)).toEqual([
      'sa0',
      'st1',
      'sn2',
      'sl3',
      'sp3',
      'rp3',
      'rl3',
      'rn2',
      'rt1',
      'ra0',
    ]);
    expect(LAST).toBe(9);
  });

  it('knows where between two stages the data is', () => {
    const { stage, next, progress } = momentAt(4.25);
    expect([stage.side, next.side, progress]).toEqual(['sender', 'receiver', 0.25]);
    expect(momentAt(20).stage).toBe(STAGES[LAST]);
    expect(momentAt(20).next).toBe(STAGES[LAST]);
  });
});

describe('positionAt', () => {
  it('stops one step on, or at the end', () => {
    expect(positionAt({ mode: 'step', position: 2, at: 0 }, 1, 400)).toBeCloseTo(2.4);
    expect(positionAt({ mode: 'step', position: 2, at: 0 }, 1, 5000)).toBe(3);
    expect(positionAt({ mode: 'run', position: 2, at: 0 }, 0.5, 2000)).toBe(6);
    expect(positionAt({ mode: 'run', position: 2, at: 0 }, 0.5, 60_000)).toBe(LAST);
    expect(positionAt({ mode: 'stopped', position: 3.5, at: 0 }, 1, 9000)).toBe(3.5);
  });
});
