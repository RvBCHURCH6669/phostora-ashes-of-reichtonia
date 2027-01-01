import type { Job } from './jobs';

// A shelf in the browser for finished pictures. Drawing a city takes seconds; taking it down from here takes none. Every
// new version of the game starts with an empty shelf, because its pictures may be different.

declare const __BUILD__: string;
const BUILD = typeof __BUILD__ === 'string' ? __BUILD__ : '';
const NAME = 'ashes-pictures';
/** Nobody wants a game to fill their phone. */
const MOST = 260e6;

type Box = { text: string; parts: number[]; kinds: string; data: Blob };
/** Small changes of a job may not matter to its picture, but they always get a place of their own. */
export const keyOf = (job: Job): string => JSON.stringify(job);

/** Takes a result apart: words on one side, points on the other. */
function wrap(value: unknown): { text: string; kinds: string; parts: number[]; bytes: Uint8Array } {
  const list: (Uint8Array | Uint8ClampedArray)[] = [];
  const text = JSON.stringify(value, (_, v: unknown) => {
    if (v instanceof Uint8ClampedArray || v instanceof Uint8Array) return { $: list.push(v) - 1 };
    return v;
  });
  const bytes = new Uint8Array(list.reduce((n, a) => n + a.length, 0));
  let at = 0;
  for (const a of list) {
    bytes.set(a, at);
    at += a.length;
  }
  return { text, kinds: list.map((a) => (a instanceof Uint8ClampedArray ? 'c' : 'u')).join(''), parts: list.map((a) => a.length), bytes };
}
function unwrap(box: Omit<Box, 'data'>, bytes: ArrayBuffer): unknown {
  let at = 0;
  const list = box.parts.map((n, i) => {
    // Each picture gets a piece of memory of its own, so that it can be handed on without being copied again
    const own = bytes.slice(at, at + n);
    at += n;
    return box.kinds[i] === 'c' ? new Uint8ClampedArray(own) : new Uint8Array(own);
  });
  return JSON.parse(box.text, (_, v: unknown) => (v && typeof v === 'object' && '$' in v ? list[(v as { $: number }).$] : v));
}
const through = (data: Blob, s: GenericTransformStream): Promise<ArrayBuffer> => new Response(data.stream().pipeThrough(s as unknown as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer();

let base: Promise<IDBDatabase | null> | null = null;
let held = 0;
function open(): Promise<IDBDatabase | null> {
  return (base ??= new Promise((done) => {
    if (!BUILD || typeof indexedDB === 'undefined' || typeof CompressionStream === 'undefined') return done(null);
    try {
      const r = indexedDB.open(NAME, 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore('pictures');
        r.result.createObjectStore('facts');
      };
      r.onerror = r.onblocked = () => done(null);
      r.onsuccess = () => {
        const db = r.result;
        const t = db.transaction(['pictures', 'facts'], 'readwrite');
        const facts = t.objectStore('facts');
        const was = facts.get('build');
        was.onsuccess = () => {
          if (was.result === BUILD) return;
          t.objectStore('pictures').clear();
          facts.put(BUILD, 'build');
          facts.put(0, 'size');
        };
        const size = facts.get('size');
        size.onsuccess = () => void (held = Number(size.result) || 0);
        t.oncomplete = () => done(db);
        t.onerror = t.onabort = () => done(null);
      };
    } catch {
      done(null);
    }
  }));
}

/** While the game is being worked on, the pictures lie with the local server (see tools/shelf.mjs). */
const near = (key: string): string => `/__shelf/${encodeURIComponent(key)}`;
async function fetchNear(key: string): Promise<unknown> {
  const r = await fetch(near(key)).catch(() => null);
  if (r?.status !== 200) return null;
  const all = await r.arrayBuffer();
  const long = new DataView(all).getUint32(0);
  return unwrap(JSON.parse(new TextDecoder().decode(new Uint8Array(all, 4, long))) as Omit<Box, 'data'>, all.slice(4 + long));
}
async function putNear(key: string, value: unknown): Promise<void> {
  const { bytes, ...words } = wrap(value);
  const head = new TextEncoder().encode(JSON.stringify(words));
  const long = new Uint8Array(4);
  new DataView(long.buffer).setUint32(0, head.length);
  await fetch(near(key), { method: 'PUT', body: new Blob([long, head, bytes as Uint8Array<ArrayBuffer>]) }).catch(() => undefined);
}

export async function fetchFrom(key: string): Promise<unknown> {
  if (import.meta.env.DEV) return fetchNear(key);
  const db = await open();
  if (!db) return null;
  try {
    const box = await new Promise<Box | undefined>((done, fail) => {
      const r = db.transaction('pictures').objectStore('pictures').get(key);
      r.onsuccess = () => done(r.result as Box | undefined);
      r.onerror = () => fail(r.error);
    });
    return box ? unwrap(box, await through(box.data, new DecompressionStream('deflate-raw'))) : null;
  } catch {
    return null;
  }
}

/** Puts a copy away. It happens beside the work, and nobody waits for it. */
export async function putAway(key: string, value: unknown): Promise<void> {
  if (import.meta.env.DEV) return putNear(key, value);
  if (!BUILD || held > MOST) return;
  const { bytes, ...words } = wrap(value);
  const db = await open();
  if (!db) return;
  try {
    const data = new Blob([await through(new Blob([bytes as Uint8Array<ArrayBuffer>]), new CompressionStream('deflate-raw'))]);
    const t = db.transaction(['pictures', 'facts'], 'readwrite');
    t.objectStore('pictures').put({ ...words, data } satisfies Box, key);
    const facts = t.objectStore('facts');
    const size = facts.get('size');
    size.onsuccess = () => void facts.put((held = (Number(size.result) || 0) + data.size), 'size');
  } catch {
    // No room: then it is drawn again the next time
  }
}
