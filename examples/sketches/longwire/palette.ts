import { type Color, defaultTheme, rgb, type Theme } from '../../../src';

/**
 * Colors for Morning Dispatch! II. The first game kept to the sixteen EGA
 * colors of 1990; this one is dressed like the late nineties: walnut desks,
 * brass fittings, cream paper and a shaded, turnable map.
 */
export const INK = {
  walnut: rgb(34, 23, 16),
  walnutHi: rgb(58, 40, 27),
  brass: rgb(204, 160, 78),
  brassDim: rgb(128, 98, 50),
  cream: rgb(238, 226, 196),
  dim: rgb(160, 142, 112),
  faint: rgb(104, 88, 68),
  paper: rgb(244, 238, 220),
  paperDim: rgb(214, 204, 178),
  ink: rgb(28, 24, 20),
  inkDim: rgb(118, 108, 92),
  felt: rgb(18, 44, 36),
  good: rgb(126, 212, 118),
  bad: rgb(238, 104, 84),
  warn: rgb(244, 192, 84),
  info: rgb(128, 196, 236),
  goodInk: rgb(24, 110, 44),
  badInk: rgb(172, 34, 26),
  black: rgb(0, 0, 0),
  white: rgb(255, 255, 255),
  gold: rgb(255, 210, 84),
  silver: rgb(206, 214, 224),
  bronze: rgb(212, 138, 82),
} as const satisfies Record<string, Color>;

/** Company colors: you, then the three rival owners. */
export const COMPANY: Color[] = [rgb(72, 222, 204), rgb(196, 120, 240), rgb(246, 92, 78), rgb(250, 168, 60)];

/** One color per beat, for bureaus and the copy that runs along the wires. */
export const BEAT_COLOR: Color[] = [rgb(120, 170, 255), rgb(120, 226, 130), rgb(255, 110, 100), rgb(255, 214, 92), rgb(120, 236, 240), rgb(240, 140, 220)];

export const BRASS_THEME: Theme = {
  ...defaultTheme,
  fg: INK.cream,
  dim: INK.dim,
  accent: INK.gold,
  disabled: INK.faint,
  bg: INK.walnut,
  hoverBg: rgb(92, 62, 32),
  border: INK.brass,
  box: 'double',
};

export function mix(a: Color, b: Color, k: number): Color {
  const ch = (s: number) => Math.round(((a >>> s) & 255) * (1 - k) + ((b >>> s) & 255) * k);
  return ((ch(24) << 24) | (ch(16) << 16) | (ch(8) << 8) | 255) >>> 0;
}
export const lit = (c: Color, k: number): Color => (k <= 1 ? mix(INK.black, c, Math.max(0, k)) : mix(c, INK.white, Math.min(1, k - 1)));
