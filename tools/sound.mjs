// Shared by the scripts that write the game's own music.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

export const SR = 44100;
/** A source of chance that always gives the same row of numbers. */
export function chance(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

// ---- A stone hall: eight echoes that feed each other
export function hall(input) {
  const N = input.length;
  const long = [1557, 1789, 2053, 2311, 2617, 2903, 3251, 3571].map((n) => Math.round(n * 1.55));
  const lines = long.map((n) => new Float32Array(n));
  const at = long.map(() => 0);
  const low = long.map(() => 0);
  const out = [new Float32Array(N), new Float32Array(N)];
  const pre = Math.floor(0.045 * SR);
  for (let i = 0; i < N; i++) {
    const y = lines.map((l, j) => l[at[j]]);
    const sum = y.reduce((a, v) => a + v, 0) / 4;
    const x = i >= pre ? input[i - pre] : 0;
    for (let j = 0; j < 8; j++) {
      const back = y[j] - sum;
      low[j] += (back - low[j]) * 0.52;
      lines[j][at[j]] = x + low[j] * 0.945;
      at[j] = (at[j] + 1) % long[j];
    }
    out[0][i] = y[0] - y[2] + y[4] - y[6];
    out[1][i] = y[1] - y[3] + y[5] - y[7];
  }
  return out;
}

/** Turns two channels into a music file of a steady loudness. */
export function save(name, both, keep = false, loud = -18) {
  const N = both[0].length;
  let peak = 0;
  for (const o of both) for (const v of o) peak = Math.max(peak, Math.abs(v));
  const out = new Int16Array(N * 2);
  for (let i = 0; i < N; i++) for (const s of [0, 1]) out[i * 2 + s] = Math.round(Math.tanh((both[s][i] / peak) * 1.5) * 0.9 * 32767);
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + out.byteLength, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22);
  head.writeUInt32LE(SR, 24); head.writeUInt32LE(SR * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(out.byteLength, 40);
  mkdirSync('music', { recursive: true });
  writeFileSync(`music/${name}.wav`, Buffer.concat([head, Buffer.from(out.buffer)]));
  // First measure how loud it really is, then turn it up or down as a whole, so that quiet parts stay quiet
  const said = spawnSync('ffmpeg', ['-hide_banner', '-i', `music/${name}.wav`, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const is = Number(/I:\s+(-?[\d.]+) LUFS/.exec(said)?.[1] ?? loud);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `music/${name}.wav`, '-af', `highpass=f=32,volume=${(loud - is).toFixed(2)}dB,alimiter=limit=0.84:level=false`, '-ar', '44100', '-c:a', 'aac', '-b:a', '80k', '-movflags', '+faststart', `music/${name}.m4a`]);
  if (!keep) rmSync(`music/${name}.wav`);
  return peak;
}
