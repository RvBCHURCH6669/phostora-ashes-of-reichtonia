import { doJob, type Job } from './jobs';

// Runs in the background: takes a job, draws it, hands the pictures back without copying them.
const me = self as unknown as { onmessage: (e: MessageEvent<Job>) => void; postMessage(value: unknown, give: ArrayBufferLike[]): void };
me.onmessage = (e) => {
  const done = doJob(e.data);
  const give: ArrayBufferLike[] = [];
  // Every picture inside travels without being copied
  const look = (v: unknown): void => {
    if (v instanceof Uint8ClampedArray) give.push(v.buffer);
    else if (Array.isArray(v)) v.forEach(look);
    else if (v && typeof v === 'object') Object.values(v).forEach(look);
  };
  look(done);
  me.postMessage(done, give);
};
