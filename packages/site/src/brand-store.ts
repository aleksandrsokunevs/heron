import { validateBrand, type Brand } from '@heron/schema';

/** One brand for everything that is made in this browser. */
export const BRAND_KEY = 'heron:brand';

export const EMPTY_BRAND: Brand = { brandVersion: 1, name: '', colors: {}, fonts: {} };

/** True if nothing has been chosen, so that the files keep the look of Heron. */
export const isEmptyBrand = ({ name, logo, colors, fonts }: Brand): boolean =>
  !name.trim() && !logo && Object.keys(colors).length + Object.keys(fonts).length === 0;

export function loadBrand(): Brand | null {
  try {
    const result = validateBrand(JSON.parse(localStorage.getItem(BRAND_KEY) ?? 'null'));
    return result.ok && !isEmptyBrand(result.brand) ? result.brand : null;
  } catch {
    return null;
  }
}

/** False if the browser refuses, for example because its storage is full or blocked. */
export function saveBrand(brand: Brand): boolean {
  try {
    if (isEmptyBrand(brand)) localStorage.removeItem(BRAND_KEY);
    else localStorage.setItem(BRAND_KEY, JSON.stringify(brand));
    return true;
  } catch {
    return false;
  }
}
