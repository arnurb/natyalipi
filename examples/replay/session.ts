/** Lines and ticks over the length of a replay. Each line has a row and a scale of its own. */
export interface Track {
  rows: { name: string; color: string; values: ArrayLike<number> }[];
  /** Values start at this step: 0 when they include the start of the game, 1 when each belongs to a finished step. */
  from: 0 | 1;
  ticks: { step: number; color: string }[];
}

/** One open replay, of either kind, as the page's player and timeline see it. */
export interface Session {
  readonly length: number;
  readonly step: number;
  readonly done: boolean;
  readonly track: Track;
  /** HTML facts under the pickers. */
  readonly info: string;
  /** Base name for saved files and videos. */
  readonly fileName: string;
  /** Play one display frame (dt seconds) at this speed. Returns false once the replay has ended. */
  frame(dt: number, speed: number): boolean;
  seek(step: number): void;
  draw(speed: number): void;
  /** Bring the side panel up to the current step. */
  panel(): void;
}

export const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function fmt(x: number): string {
  return Number.isInteger(x) ? String(x) : x.toFixed(2);
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
