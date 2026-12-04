import { validateBrand, type Brand } from '@heron/schema';
import { get, send } from './api.ts';

export const EMPTY_BRAND: Brand = { brandVersion: 1, name: '', colors: {}, fonts: {} };

/** True if nothing has been chosen, so that the files keep the look of Heron. */
export const isEmptyBrand = ({ name, logo, colors, fonts }: Brand): boolean =>
  !name.trim() && !logo && Object.keys(colors).length + Object.keys(fonts).length === 0;

function checked(value: unknown): Brand | null {
  const result = validateBrand(value);
  return result.ok && !isEmptyBrand(result.brand) ? result.brand : null;
}

/** The brand of the school, the same for everyone. Rejects if the server does not answer. */
export const loadBrand = async (): Promise<Brand | null> => checked(await get('brand'));

/** Only an administrator may do this. */
export const saveBrand = (brand: Brand, leaving = false) =>
  send('PUT', 'brand', isEmptyBrand(brand) ? null : brand, leaving);

const OLD_KEY = 'heron:brand';

/** The brand that this browser kept before there were accounts. */
export function oldBrand(): Brand | null {
  try {
    return checked(JSON.parse(localStorage.getItem(OLD_KEY) ?? 'null'));
  } catch {
    return null;
  }
}
export const forgetOldBrand = () => localStorage.removeItem(OLD_KEY);
