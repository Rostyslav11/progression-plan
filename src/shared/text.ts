/** "Dual Abductor / Adductor" becomes "dual-abductor-adductor". */
export const toSlug = (text: string): string =>
  text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'unnamed';

/** `slug`, or `slug-2` and so on when it is taken. */
export function freeSlug(slug: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  let free = slug;
  for (let n = 2; used.has(free); n += 1) free = `${slug.slice(0, 60)}-${n}`;
  return free;
}

/** Every word of the search is somewhere in the text, in any order. */
export function matches(text: string, search: string): boolean {
  const plain = (value: string) => value.normalize('NFKD').toLowerCase();
  const haystack = plain(text);
  return plain(search)
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}

/** At most two digits after the point: 7.6, 30, 11.25. */
export const formatNumber = (value: number): string => String(Math.round(value * 100) / 100);

/** Reads a typed amount: "7,6" and "7.6" are the same. Null while it is not a number. */
export function parseAmount(text: string): number | null {
  const cleaned = text.trim().replace(',', '.');
  return /^\d{1,3}(\.\d{0,2})?$/.test(cleaned) ? Number(cleaned) : null;
}

/** "1 week", "3 weeks" */
export const counted = (count: number, thing: string): string => `${count} ${thing}${count === 1 ? '' : 's'}`;

/** "Chest, front delts and triceps" */
export function listText(items: readonly string[]): string {
  const [first = '', ...rest] = items.map((item, index) => (index === 0 ? item : item.toLowerCase()));
  const last = rest.pop();
  return last === undefined ? first : `${[first, ...rest].join(', ')} and ${last}`;
}
