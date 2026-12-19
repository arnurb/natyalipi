import { type Color, defaultTheme, rgb, type Theme } from '../../../src';

/**
 * The sixteen EGA colors, the palette the first wave of PC tycoon games was
 * drawn in. Morning Dispatch! uses nothing else, so it reads like a 1990 DOS screen.
 */
export const EGA = {
  black: rgb(0, 0, 0),
  blue: rgb(0, 0, 170),
  green: rgb(0, 170, 0),
  cyan: rgb(0, 170, 170),
  red: rgb(170, 0, 0),
  magenta: rgb(170, 0, 170),
  brown: rgb(170, 85, 0),
  lgray: rgb(170, 170, 170),
  dgray: rgb(85, 85, 85),
  lblue: rgb(85, 85, 255),
  lgreen: rgb(85, 255, 85),
  lcyan: rgb(85, 255, 255),
  lred: rgb(255, 85, 85),
  lmagenta: rgb(255, 85, 255),
  yellow: rgb(255, 255, 85),
  white: rgb(255, 255, 255),
} as const satisfies Record<string, Color>;

/** Dropdowns and dialogs: light gray panels, black ink, a blue selection bar. */
export const MENU_THEME: Theme = {
  ...defaultTheme,
  fg: EGA.black,
  dim: EGA.dgray,
  accent: EGA.white,
  disabled: EGA.dgray,
  bg: EGA.lgray,
  hoverBg: EGA.blue,
  border: EGA.black,
  box: 'double',
};

/** Dialog boxes that report news: white paper, black ink. */
export const PAPER = { bg: rgb(250, 246, 232), ink: EGA.black, rule: EGA.dgray, faint: rgb(150, 145, 130) };

/** Route colors, in the order routes are built. */
export const ROUTE_COLORS: Color[] = [EGA.lred, EGA.yellow, EGA.lmagenta, EGA.lcyan, EGA.white, EGA.lblue, EGA.lgreen, EGA.red, EGA.magenta, EGA.cyan];
