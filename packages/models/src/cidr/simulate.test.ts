import { describe, expect, it } from 'vitest';
import { binary, dotted, maskOf, subnet } from './simulate.ts';

const of = (address: string, prefix: number) => {
  const [a, b, c, d] = address.split('.').map(Number) as [number, number, number, number];
  const r = subnet({ a, b, c, d, prefix });
  return {
    mask: dotted(r.mask),
    network: dotted(r.network),
    broadcast: dotted(r.broadcast),
    first: dotted(r.first),
    last: dotted(r.last),
    hosts: r.hosts,
    size: r.size,
  };
};

describe('subnet', () => {
  it('knows a /24 of a home router', () => {
    expect(of('192.168.1.77', 24)).toEqual({
      mask: '255.255.255.0',
      network: '192.168.1.0',
      broadcast: '192.168.1.255',
      first: '192.168.1.1',
      last: '192.168.1.254',
      hosts: 254,
      size: 256,
    });
  });

  it('splits inside an octet', () => {
    expect(of('192.168.10.37', 26)).toMatchObject({
      mask: '255.255.255.192',
      network: '192.168.10.0',
      broadcast: '192.168.10.63',
      hosts: 62,
    });
    expect(of('10.20.30.200', 27)).toMatchObject({
      network: '10.20.30.192',
      broadcast: '10.20.30.223',
      hosts: 30,
    });
    expect(of('172.16.5.4', 12)).toMatchObject({
      mask: '255.240.0.0',
      network: '172.16.0.0',
      broadcast: '172.31.255.255',
      hosts: 1_048_574,
    });
  });

  it('handles the ends: /0, /31 and /32', () => {
    expect(of('8.8.8.8', 0)).toMatchObject({
      mask: '0.0.0.0',
      network: '0.0.0.0',
      broadcast: '255.255.255.255',
      size: 4_294_967_296,
    });
    expect(of('10.0.0.5', 31)).toMatchObject({
      network: '10.0.0.4',
      broadcast: '10.0.0.5',
      first: '10.0.0.4',
      last: '10.0.0.5',
      hosts: 2,
    });
    expect(of('10.0.0.5', 32)).toMatchObject({ network: '10.0.0.5', hosts: 1 });
  });

  it('writes masks and bits', () => {
    expect(dotted(maskOf(20))).toBe('255.255.240.0');
    expect(binary(maskOf(20))).toBe('11111111.11111111.11110000.00000000');
    expect(binary(subnet({ a: 192, b: 168, c: 1, d: 1, prefix: 24 }).address)).toBe(
      '11000000.10101000.00000001.00000001',
    );
  });
});
