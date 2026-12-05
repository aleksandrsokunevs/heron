/** Letters without their marks, so that "seciba" finds "Secība". */
export const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
