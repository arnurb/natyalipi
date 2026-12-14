import * as N from '../../src';
import { type Sketch, type SketchSetup, defaultBindings, headless } from '../../src';

/**
 * Running learner code for the tutorials. A tutorial step's code is the body
 * of a sketch setup function: plain JavaScript with `g` (the sketch) and every
 * engine export (ramps, rgb, LightMap, PauseMenu...) in scope, exactly like
 * `sketch(options, (g) => { ...here... })` in a game.
 *
 * The same code runs two ways, both inside the sandboxed tutorial frame:
 * live on a canvas for the learner to play, and headless with scripted keys
 * for the step's check. Tests use the headless half to prove that every
 * step's solution passes its check and its starter code does not.
 */

/** Engine exports a step can use by name. */
const NAMES = Object.keys(N).filter((k) => /^[A-Za-z_$][\w$]*$/.test(k) && k !== 'default');

/** The grid tutorials run on: small enough that glyphs stay big beside the editor. */
export const LEARN_COLS = 64;
export const LEARN_ROWS = 32;

/** How long one call into learner code may run before it is stopped (a runaway loop). */
const BUDGET_MS = 1500;

export class LearnerError extends Error {
  constructor(
    message: string,
    /** 1-based line in the learner's code, when it could be found. */
    readonly line?: number,
  ) {
    super(message);
  }
}

/**
 * Loop protection: puts a time check at the start of every braced for, while
 * and do body, on the same line so line numbers do not move. A loop that
 * never ends then throws instead of freezing the page. Strings, template
 * literals, regexes are skipped roughly; comments exactly.
 */
export function protectLoops(code: string): string {
  let out = '';
  let i = 0;
  const n = code.length;
  const skipString = (q: string) => {
    const start = i++;
    while (i < n && code[i] !== q) {
      if (code[i] === '\\') i++;
      i++;
    }
    i++;
    out += code.slice(start, i);
  };
  while (i < n) {
    const c = code[i]!;
    if (c === '/' && code[i + 1] === '/') {
      const end = code.indexOf('\n', i);
      const stop = end < 0 ? n : end;
      out += code.slice(i, stop);
      i = stop;
    } else if (c === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2);
      const stop = end < 0 ? n : end + 2;
      out += code.slice(i, stop);
      i = stop;
    } else if (c === '"' || c === "'" || c === '`') {
      skipString(c);
    } else if (/[A-Za-z_$]/.test(c) && (i === 0 || !/[\w$.]/.test(code[i - 1]!))) {
      const m = /^[A-Za-z_$][\w$]*/.exec(code.slice(i))![0];
      out += m;
      i += m.length;
      if (m === 'do') {
        const ws = /^\s*/.exec(code.slice(i))![0];
        if (code[i + ws.length] === '{') {
          out += `${ws}{__loop();`;
          i += ws.length + 1;
        }
      } else if (m === 'for' || m === 'while') {
        const ws = /^\s*/.exec(code.slice(i))![0];
        if (code[i + ws.length] !== '(') continue;
        // Copy through the matching close paren.
        let depth = 0;
        let j = i + ws.length;
        for (; j < n; j++) {
          const q = code[j]!;
          if (q === '"' || q === "'" || q === '`') {
            // Skip a string inside the parens, so a ')' in it does not end them.
            for (j++; j < n && code[j] !== q; j++) if (code[j] === '\\') j++;
            continue;
          }
          if (q === '(') depth++;
          else if (q === ')' && --depth === 0) break;
        }
        out += code.slice(i, j + 1);
        i = j + 1;
        const ws2 = /^\s*/.exec(code.slice(i))![0];
        if (code[i + ws2.length] === '{') {
          out += `${ws2}{__loop();`;
          i += ws2.length + 1;
        }
      }
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

let deadline = Infinity;
let ticks = 0;
function __loop(): void {
  if (++ticks % 4096 === 0 && Date.now() > deadline) throw new LearnerError('A loop ran for too long and was stopped. Check its condition.');
}
function guarded<T>(fn: () => T): T {
  deadline = Date.now() + BUDGET_MS;
  try {
    return fn();
  } finally {
    deadline = Infinity;
  }
}

const HEADER = `"use strict";const {${NAMES.join(',')}} = __N;{`;

function build(code: string): (n: typeof N, g: Sketch, loop: () => void) => void {
  // Learner code sits in its own block, so it can declare names like `rect` that the engine also exports.
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  return new Function('__N', 'g', '__loop', `${HEADER}\n${protectLoops(code)}\n}`) as never;
}

/** Lines between the top of a compiled function and the learner's first line, as this browser counts them. */
let offset: number | undefined;
function lineOffset(): number {
  if (offset !== undefined) return offset;
  offset = 0;
  try {
    build('throw new Error("x");')(N, undefined as never, __loop);
  } catch (e) {
    const line = stackLine(e);
    if (line !== undefined) offset = line - 1;
  }
  return offset;
}

function stackLine(e: unknown): number | undefined {
  const stack = String((e as Error)?.stack ?? '');
  // Chrome and Node: "at eval (eval at ..., <anonymous>:5:9)". Firefox: "... > Function:5:9".
  const m = /<anonymous>:(\d+):\d+|Function:(\d+):\d+/.exec(stack);
  return m ? Number(m[1] ?? m[2]) : undefined;
}

/** Turn anything thrown by learner code into a LearnerError with a line number in their code. */
export function toLearnerError(e: unknown): LearnerError {
  if (e instanceof LearnerError) return e;
  const line = stackLine(e);
  const at = line === undefined ? undefined : line - lineOffset();
  const name = (e as Error)?.name && (e as Error).name !== 'Error' ? `${(e as Error).name}: ` : '';
  return new LearnerError(`${name}${(e as Error)?.message ?? String(e)}`, at !== undefined && at > 0 ? at : undefined);
}

/**
 * Compile a step's code into a sketch setup. Throws a LearnerError for a
 * syntax error. The setup it returns traps errors from update and draw too:
 * the first one stops the sketch's own code and goes to `onError`, so a typo
 * mid-game shows a message instead of a frozen canvas.
 */
export function compile(code: string, onError: (e: LearnerError) => void): SketchSetup {
  let fn: ReturnType<typeof build>;
  try {
    fn = build(code);
  } catch (e) {
    throw toLearnerError(e);
  }
  return (g) => {
    let failed = false;
    const fail = (e: unknown) => {
      if (failed) return;
      failed = true;
      onError(toLearnerError(e));
    };
    // update and draw become accessors, so whatever the code assigns (even later, from a
    // state change) is called through a guard.
    for (const k of ['update', 'draw'] as const) {
      let user: ((...a: never[]) => void) | undefined;
      const wrapped = (...a: unknown[]) => {
        if (failed || !user) return;
        try {
          guarded(() => (user as (...b: unknown[]) => void)(...a));
        } catch (e) {
          fail(e);
        }
      };
      Object.defineProperty(g, k, {
        configurable: true,
        get: () => (user ? wrapped : undefined),
        set: (v) => {
          user = typeof v === 'function' ? v : undefined;
        },
      });
    }
    try {
      guarded(() => fn(N, g, __loop));
    } catch (e) {
      fail(e);
    }
  };
}

/** What a step's check can do with a headless run of the learner's code. */
export interface Probe {
  g: Sketch;
  /** Run n simulation steps, then draw once. */
  step(n?: number): void;
  /** Hold an action's key (left, right, up, down, fire, pause) for n steps, then let go. */
  hold(action: string, n: number): void;
  /** Press and release an action's key, one step each. */
  tap(action: string): void;
  /** The screen as text, one line per row. */
  screen(): string;
  /** Case-insensitive: is this text anywhere on screen (within one row)? */
  has(text: string): boolean;
  /** How many cells show this glyph. */
  count(ch: string): number;
  /** First cell showing this glyph, reading rows top to bottom. */
  find(ch: string): { x: number; y: number } | undefined;
  glyph(x: number, y: number): string;
  /** Distinct glyphs on screen, spaces left out. */
  glyphs(): Set<string>;
  /** Distinct foreground colors of non-space cells. */
  colors(): number;
  /** How many times the code called g.<name>(...) or g.buffer.<name>(...) so far. */
  calls(name: string): number;
}

/** A check returns true when the goal is met, or a short hint saying what is still missing. */
export type Check = (p: Probe) => true | string;

export type CheckResult = { ok: true } | { ok: false; message: string; error?: LearnerError };

const SPIED = ['beep', 'jingle', 'banner', 'text', 'char', 'rect', 'line', 'clear', 'hsl', 'rgb'] as const;
const SPIED_BUFFER = ['setDepth'] as const;

/** Run code headless and judge it with a check. Never throws. */
export function runCheck(code: string, check: Check, size: { cols?: number; rows?: number } = {}): CheckResult {
  let error: LearnerError | undefined;
  let setup: SketchSetup;
  try {
    setup = compile(code, (e) => (error ??= e));
  } catch (e) {
    const err = toLearnerError(e);
    return { ok: false, message: err.message, error: err };
  }
  const calls = new Map<string, number>();
  const { g, loop } = headless({ cols: size.cols ?? LEARN_COLS, rows: size.rows ?? LEARN_ROWS, seed: 7 }, (sk) => {
    const spy = (obj: Record<string, unknown>, name: string) => {
      const orig = obj[name] as (...a: unknown[]) => unknown;
      obj[name] = (...a: unknown[]) => {
        calls.set(name, (calls.get(name) ?? 0) + 1);
        return orig.apply(obj === (sk as unknown) ? sk : sk.buffer, a);
      };
    };
    for (const m of SPIED) spy(sk as unknown as Record<string, unknown>, m);
    for (const m of SPIED_BUFFER) spy(sk.buffer as unknown as Record<string, unknown>, m);
    setup(sk);
  });
  const buf = g.buffer;
  const rows = () => g.buffer.toText().split('\n');
  const key = (action: string) => {
    const k = defaultBindings[action]?.[0];
    if (!k) throw new Error(`no key for action ${action}`);
    return k;
  };
  const probe: Probe = {
    g,
    step: (n = 1) => loop.step(n),
    hold(action, n) {
      g.input.keyDown(key(action));
      loop.step(n);
      g.input.keyUp(key(action));
      loop.step(1);
    },
    tap(action) {
      g.input.keyDown(key(action));
      loop.step(1);
      g.input.keyUp(key(action));
      loop.step(1);
    },
    screen: () => buf.toText(),
    has: (text) => rows().some((r) => r.toLowerCase().includes(text.toLowerCase())),
    count(ch) {
      const c = ch.codePointAt(0)!;
      let k = 0;
      for (let i = 0; i < buf.size; i++) if (buf.glyph[i] === c) k++;
      return k;
    },
    find(ch) {
      const c = ch.codePointAt(0)!;
      for (let i = 0; i < buf.size; i++) if (buf.glyph[i] === c) return { x: i % buf.cols, y: Math.floor(i / buf.cols) };
      return undefined;
    },
    glyph: (x, y) => buf.getGlyph(x, y),
    glyphs() {
      const s = new Set<string>();
      for (let i = 0; i < buf.size; i++) if (buf.glyph[i] !== 32) s.add(String.fromCodePoint(buf.glyph[i]!));
      return s;
    },
    colors() {
      const s = new Set<number>();
      for (let i = 0; i < buf.size; i++) if (buf.glyph[i] !== 32) s.add(buf.fg[i]!);
      return s.size;
    },
    calls: (name) => calls.get(name) ?? 0,
  };
  let verdict: true | string;
  try {
    loop.step(1);
    verdict = error ? error.message : check(probe);
  } catch (e) {
    verdict = (e as Error).message;
  }
  if (error) return { ok: false, message: error.message, error };
  return verdict === true ? { ok: true } : { ok: false, message: verdict };
}
