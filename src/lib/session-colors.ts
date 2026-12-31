/**
 * The palette of the sessions (Execution Context §4): the only place with these
 * names and colours. The number is the value saved in `sessions.color`.
 */
export const SESSION_COLORS = [
  { name: "Pink", hex: "#db61a2" },
  { name: "Blue", hex: "#4493f8" },
  { name: "Orange", hex: "#f0883e" },
  { name: "Yellow", hex: "#f1e05a" },
  { name: "Purple", hex: "#ab7df8" },
  { name: "Turquoise", hex: "#39c5cf" },
  { name: "White", hex: "#f0f6fc" },
  { name: "Red", hex: "#f85149" },
  { name: "Green", hex: "#3fb950" },
  { name: "Grey", hex: "#8b949e" },
] as const;

/** Older rows only: shown, never offered. */
export const GREY = 9;

/** The 9 colours offered, in the order of the picker. */
export const PICKER_COLORS = [7, 2, 3, 8, 1, 4, 0, 5, 6] as const;

const GREY_COLOR = SESSION_COLORS[GREY];

export function sessionColor(value: number): { name: string; hex: string } {
  return SESSION_COLORS[value] ?? GREY_COLOR;
}

/**
 * E-05: the colour preselected for a new session, the first number not in
 * `used`. When all 9 are used, the first one again.
 */
export function firstUnusedColor(used: Iterable<number>): number {
  const taken = new Set(used);
  for (let color = 0; color < GREY; color += 1) {
    if (!taken.has(color)) return color;
  }
  return 0;
}
