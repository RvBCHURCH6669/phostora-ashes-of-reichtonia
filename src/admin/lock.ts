import { ADMIN_PASSWORD } from './password';

/** After so many wrong tries the box stays shut for a while. */
export const TRIES = 5;
export const SHUT_SECONDS = 30;
const KEY = 'phostora.lantern';

/** A short fingerprint of a word. Only fingerprints are compared, so the password itself is never put on the page. */
function print(word: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const c of word.trim().toUpperCase()) {
    a = Math.imul(a ^ c.charCodeAt(0), 2654435761);
    b = Math.imul(b ^ c.charCodeAt(0), 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${(b >>> 0).toString(36)}-${(a >>> 0).toString(36)}`;
}

/** Counts wrong tries. Loading the page again does not help: the count is kept until the browser tab is closed. That somebody knew the password is never kept anywhere. */
export class Lock {
  private wrong = 0;
  private until = 0;
  constructor(private readonly now: () => number = Date.now, private readonly store: Pick<Storage, 'getItem' | 'setItem'> | null = typeof sessionStorage === 'undefined' ? null : sessionStorage) {
    try {
      const [n, t] = (this.store?.getItem(KEY) ?? '').split(' ').map(Number);
      this.wrong = n || 0;
      this.until = t || 0;
    } catch {
      // Then it begins at nought
    }
  }
  private keep(): void {
    try {
      this.store?.setItem(KEY, `${this.wrong} ${this.until}`);
    } catch {
      // A browser that keeps nothing counts as long as the page is open
    }
  }
  /** Seconds until somebody may try again. */
  get wait(): number {
    return Math.max(0, Math.ceil((this.until - this.now()) / 1000));
  }
  try(word: string): 'right' | 'wrong' | 'shut' {
    if (this.wait) return 'shut';
    if (print(word) === print(ADMIN_PASSWORD)) {
      this.wrong = 0;
      this.keep();
      return 'right';
    }
    if (++this.wrong >= TRIES) {
      this.wrong = 0;
      this.until = this.now() + SHUT_SECONDS * 1000;
    }
    this.keep();
    return this.wait ? 'shut' : 'wrong';
  }
}
