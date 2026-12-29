/** 0 = empty square, 1 to 7 = the greens (Execution Context §4). */
export type Level = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export function level(done: number, total: number): Level {
  if (done <= 0 || total <= 0) return 0;
  // A full day is the brightest green, whatever the number of sessions (D-06).
  if (done >= total) return 7;
  return Math.min(6, Math.ceil((done * 7) / total)) as Level;
}
