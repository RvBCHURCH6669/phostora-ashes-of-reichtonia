import { doJob, type Job } from './jobs';
import { fetchFrom, keyOf, putAway } from './shelf';

// Runs in the background: takes a job, draws it, hands the pictures back without copying them. Whatever was drawn before is taken from the shelf.
const me = self as unknown as { onmessage: (e: MessageEvent<Job>) => void; postMessage(value: unknown, give: ArrayBufferLike[]): void };
me.onmessage = (e) => void work(e.data);

async function work(job: Job): Promise<void> {
  // Pictures of the creator change with every click, so they are not worth keeping
  const key = job.kind === 'stand' || job.kind === 'portrait' ? '' : keyOf(job);
  const old = key ? await fetchFrom(key) : null;
  const done = old ?? doJob(job);
  if (key && !old) void putAway(key, done);
  const give: ArrayBufferLike[] = [];
  // Every picture inside travels without being copied
  const look = (v: unknown): void => {
    if (v instanceof Uint8ClampedArray || v instanceof Uint8Array) give.push(v.buffer);
    else if (Array.isArray(v)) v.forEach(look);
    else if (v && typeof v === 'object') Object.values(v).forEach(look);
  };
  look(done);
  me.postMessage(done, [...new Set(give)]);
}
