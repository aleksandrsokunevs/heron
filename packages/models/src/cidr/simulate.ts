// IPv4 subnets: everything follows from the address and the length of the prefix.

export type CidrConfig = {
  /** The four octets of the address, 0…255. */
  a: number;
  b: number;
  c: number;
  d: number;
  /** Number of network bits, 0…32. */
  prefix: number;
};

export type CidrResult = {
  address: number;
  mask: number;
  network: number;
  broadcast: number;
  /** First and last address for a host; with /31 and /32 the whole subnet. */
  first: number;
  last: number;
  /** Addresses in the subnet. */
  size: number;
  /** Addresses that can be given to hosts (RFC 3021 for /31, one host for /32). */
  hosts: number;
};

/** The address as one unsigned 32-bit number. */
export const toNumber = ({ a, b, c, d }: Pick<CidrConfig, 'a' | 'b' | 'c' | 'd'>): number =>
  ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;

export const dotted = (value: number): string =>
  [24, 16, 8, 0].map((shift) => (value >>> shift) & 255).join('.');

/** 32 bits in four groups of eight, as "11000000.10101000.…". */
export const binary = (value: number): string =>
  [24, 16, 8, 0].map((shift) => ((value >>> shift) & 255).toString(2).padStart(8, '0')).join('.');

export const maskOf = (prefix: number): number =>
  prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;

export function subnet(config: CidrConfig): CidrResult {
  const address = toNumber(config);
  const mask = maskOf(config.prefix);
  const network = (address & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const size = 2 ** (32 - config.prefix);
  if (config.prefix >= 31) {
    return {
      address,
      mask,
      network,
      broadcast,
      first: network,
      last: broadcast,
      size,
      hosts: size,
    };
  }
  return {
    address,
    mask,
    network,
    broadcast,
    first: network + 1,
    last: broadcast - 1,
    size,
    hosts: size - 2,
  };
}
