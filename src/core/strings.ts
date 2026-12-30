import strings from '../../data/strings.json';

const table = strings as Record<string, string>;

/** Looks up a line of interface text. {name} pieces are filled in from `values`. */
export function t(key: string, values: Record<string, string | number> = {}): string {
  const line = table[key];
  if (line === undefined) return `[${key}]`;
  return line.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ''));
}
