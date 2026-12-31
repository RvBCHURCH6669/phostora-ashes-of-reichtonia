import tuning from '../../data/tuning.json';

/** Which rings of Midstad the demons hold after so many nights: "after" in the part "fallen" of data/tuning.json. */
export function lostAfter(night: number): string[] {
  let rings: string[] = [];
  for (const [n, list] of Object.entries(tuning.fallen.after)) if (night >= Number(n)) rings = list;
  return rings;
}
