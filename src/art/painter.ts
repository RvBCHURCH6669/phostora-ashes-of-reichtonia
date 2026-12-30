import { doJob, type Job } from './jobs';

// Runs in the background: takes a job, draws it, hands the pictures back without copying them.
const me = self as unknown as { onmessage: (e: MessageEvent<Job>) => void; postMessage(value: unknown, give: ArrayBufferLike[]): void };
me.onmessage = (e) => {
  const done = doJob(e.data);
  const give = Array.isArray(done) ? done.flatMap((p) => (p.glow ? [p.body.px.buffer, p.glow.px.buffer] : [p.body.px.buffer])) : [done.px.buffer];
  me.postMessage(done, give);
};
