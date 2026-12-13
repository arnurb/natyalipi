import type { KeySink } from '../platform/keyboard';

/**
 * Terminal input: turns the bytes a terminal sends in raw mode into the same
 * key and pointer events the browser gives, so games run unchanged.
 *
 * Keys are named by KeyboardEvent.code ('ArrowUp', 'KeyW', 'Space'), like the
 * browser. Two kinds of terminal are handled:
 * - Terminals with the kitty keyboard protocol (kitty, Ghostty, WezTerm, foot,
 *   recent Alacritty and iTerm2) report every press, repeat and release, even
 *   for Shift on its own. Holding a key works exactly as in the browser.
 * - Other terminals only send a character when a key goes down and again on
 *   each auto-repeat, and never say when it goes up. TerminalKeys holds a key
 *   for a short while after each character and lets go when the repeats stop.
 *
 * The parser is plain string handling with no I/O, so it is tested directly.
 */

export type KeyKind = 'press' | 'repeat' | 'release';

export interface TermKeyEvent {
  type: 'key';
  /** KeyboardEvent.code name, or 'Unidentified' for a character with no US key. */
  code: string;
  /** The text the key types (one character), when it types any. */
  text?: string;
  kind: KeyKind;
  shift: boolean;
  alt: boolean;
  ctrl: boolean;
  /** True when the terminal reports kinds itself (kitty protocol), so a release will come. */
  exact: boolean;
}

export interface TermMouseEvent {
  type: 'mouse';
  /** Terminal cell, 0-based. */
  x: number;
  y: number;
  button: 'left' | 'middle' | 'right' | 'none' | 'wheel-up' | 'wheel-down';
  action: 'press' | 'release' | 'move';
}

export type TermEvent =
  | TermKeyEvent
  | TermMouseEvent
  /** The terminal answered the kitty keyboard query: releases will be reported. */
  | { type: 'kitty'; flags: number }
  | { type: 'focus'; focused: boolean };

const SHIFTED: Record<string, string> = {
  '!': '1', '@': '2', '#': '3', $: '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9', ')': '0',
  _: '-', '+': '=', '{': '[', '}': ']', '|': '\\', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/', '~': '`',
};
const PUNCT: Record<string, string> = {
  ' ': 'Space', '-': 'Minus', '=': 'Equal', '[': 'BracketLeft', ']': 'BracketRight', '\\': 'Backslash',
  ';': 'Semicolon', "'": 'Quote', ',': 'Comma', '.': 'Period', '/': 'Slash', '`': 'Backquote',
};

/** The US-layout key that types `ch`, and whether Shift is needed for it. */
export function codeForChar(ch: string): { code: string; shift: boolean } {
  if (ch >= 'a' && ch <= 'z') return { code: `Key${ch.toUpperCase()}`, shift: false };
  if (ch >= 'A' && ch <= 'Z') return { code: `Key${ch}`, shift: true };
  if (ch >= '0' && ch <= '9') return { code: `Digit${ch}`, shift: false };
  const base = SHIFTED[ch];
  if (base) return { code: codeForChar(base).code, shift: true };
  const p = PUNCT[ch];
  return p ? { code: p, shift: false } : { code: 'Unidentified', shift: false };
}

/** kitty keyboard protocol codes for keys that are not plain characters. */
const KITTY_KEYS: Record<number, string> = {
  27: 'Escape', 13: 'Enter', 9: 'Tab', 127: 'Backspace', 8: 'Backspace',
  57358: 'CapsLock', 57359: 'ScrollLock', 57360: 'NumLock', 57361: 'PrintScreen', 57362: 'Pause', 57363: 'ContextMenu',
  57409: 'NumpadDecimal', 57410: 'NumpadDivide', 57411: 'NumpadMultiply', 57412: 'NumpadSubtract', 57413: 'NumpadAdd',
  57414: 'NumpadEnter', 57415: 'NumpadEqual', 57417: 'ArrowLeft', 57418: 'ArrowRight', 57419: 'ArrowUp',
  57420: 'ArrowDown', 57421: 'PageUp', 57422: 'PageDown', 57423: 'Home', 57424: 'End', 57425: 'Insert', 57426: 'Delete',
  57441: 'ShiftLeft', 57442: 'ControlLeft', 57443: 'AltLeft', 57444: 'MetaLeft', 57447: 'ShiftRight',
  57448: 'ControlRight', 57449: 'AltRight', 57450: 'MetaRight',
};
for (let i = 0; i <= 9; i++) KITTY_KEYS[57399 + i] = `Numpad${i}`;
for (let i = 13; i <= 35; i++) KITTY_KEYS[57376 + i - 13] = `F${i}`;

/** Final bytes of CSI and SS3 key sequences: arrows, Home/End and F1-F4. */
const FINAL_KEYS: Record<string, string> = {
  A: 'ArrowUp', B: 'ArrowDown', C: 'ArrowRight', D: 'ArrowLeft', H: 'Home', F: 'End', P: 'F1', Q: 'F2', R: 'F3', S: 'F4',
};
/** CSI n ~ keys. */
const TILDE_KEYS: Record<number, string> = {
  1: 'Home', 2: 'Insert', 3: 'Delete', 4: 'End', 5: 'PageUp', 6: 'PageDown', 7: 'Home', 8: 'End',
  11: 'F1', 12: 'F2', 13: 'F3', 14: 'F4', 15: 'F5', 17: 'F6', 18: 'F7', 19: 'F8', 20: 'F9', 21: 'F10', 23: 'F11', 24: 'F12',
};

const KINDS: KeyKind[] = ['press', 'press', 'repeat', 'release'];

function key(code: string, kind: KeyKind, mods: number, exact: boolean, text?: string): TermKeyEvent {
  const ev: TermKeyEvent = { type: 'key', code, kind, shift: (mods & 1) !== 0, alt: (mods & 2) !== 0, ctrl: (mods & 4) !== 0, exact };
  if (text !== undefined && !ev.ctrl && !ev.alt && kind !== 'release') ev.text = text;
  return ev;
}

/** One character typed in legacy mode (no kitty protocol), possibly after ESC for Alt. */
function legacyChar(ch: string, alt: boolean): TermKeyEvent {
  const c = ch.codePointAt(0)!;
  const mods = alt ? 2 : 0;
  if (ch === '\r' || ch === '\n') return key('Enter', 'press', mods, false);
  if (ch === '\t') return key('Tab', 'press', mods, false);
  if (c === 127 || c === 8) return key('Backspace', 'press', mods, false);
  if (c === 0) return key('Space', 'press', mods | 4, false);
  if (c < 27) return key(`Key${String.fromCharCode(64 + c)}`, 'press', mods | 4, false);
  if (c < 32) return key('Unidentified', 'press', mods | 4, false);
  const { code, shift } = codeForChar(ch);
  return key(code, 'press', mods | (shift ? 1 : 0), false, ch);
}

/** Splits terminal input into key, mouse and focus events. Keeps an unfinished escape sequence for the next chunk. */
export class TerminalInputParser {
  private pending = '';

  feed(data: string, emit: (ev: TermEvent) => void): void {
    const s = this.pending + data;
    this.pending = '';
    let i = 0;
    while (i < s.length) {
      const ch = s[i]!;
      if (ch !== '\x1b') {
        const cp = s.codePointAt(i)!;
        const one = String.fromCodePoint(cp);
        emit(legacyChar(one, false));
        i += one.length;
        continue;
      }
      // ESC on its own at the end of a chunk is the Escape key.
      if (i + 1 >= s.length) {
        emit(key('Escape', 'press', 0, false));
        i++;
        continue;
      }
      const next = s[i + 1]!;
      if (next === '[') {
        // CSI: parameters, then one final byte in @..~.
        let j = i + 2;
        while (j < s.length && !(s.charCodeAt(j) >= 0x40 && s.charCodeAt(j) <= 0x7e)) j++;
        if (j >= s.length) {
          this.pending = s.slice(i);
          return;
        }
        this.csi(s.slice(i + 2, j), s[j]!, emit);
        i = j + 1;
      } else if (next === 'O') {
        if (i + 2 >= s.length) {
          this.pending = s.slice(i);
          return;
        }
        const code = FINAL_KEYS[s[i + 2]!];
        if (code) emit(key(code, 'press', 0, false));
        i += 3;
      } else if (next === '\x1b') {
        emit(key('Escape', 'press', 0, false));
        i++;
      } else {
        // Alt+key arrives as ESC then the key.
        const cp = s.codePointAt(i + 1)!;
        const one = String.fromCodePoint(cp);
        emit(legacyChar(one, true));
        i += 1 + one.length;
      }
    }
  }

  private csi(params: string, final: string, emit: (ev: TermEvent) => void): void {
    if (params.startsWith('<') && (final === 'M' || final === 'm')) {
      const [b = 0, x = 1, y = 1] = params.slice(1).split(';').map(Number);
      const base = b & 3;
      const ev: TermMouseEvent = { type: 'mouse', x: x - 1, y: y - 1, button: 'none', action: final === 'm' ? 'release' : 'press' };
      if (b & 64) {
        ev.button = base === 0 ? 'wheel-up' : 'wheel-down';
        ev.action = 'press';
      } else {
        ev.button = base === 0 ? 'left' : base === 1 ? 'middle' : base === 2 ? 'right' : 'none';
        if (b & 32) ev.action = 'move';
      }
      emit(ev);
      return;
    }
    if (params.startsWith('?')) {
      if (final === 'u') emit({ type: 'kitty', flags: Number(params.slice(1)) || 0 });
      return; // other replies (device attributes) are ignored
    }
    if (params === '' && (final === 'I' || final === 'O')) {
      emit({ type: 'focus', focused: final === 'I' });
      return;
    }
    const fields = params.split(';');
    const [codeField = '', modField = ''] = fields;
    const [modsRaw, eventRaw] = modField.split(':');
    const mods = Math.max(0, (Number(modsRaw) || 1) - 1);
    const event = Number(eventRaw) || 1;
    // A kind field (or any CSI u key) means the kitty protocol is on.
    const exact = eventRaw !== undefined || final === 'u';
    const kind = KINDS[event] ?? 'press';
    if (final === 'u') {
      const [base, shifted] = codeField.split(':').map((n) => Number(n) || 0);
      const named = KITTY_KEYS[base!];
      if (named) {
        emit(key(named, kind, mods, true));
        return;
      }
      if (!base || base < 32) return;
      const ch = String.fromCodePoint(base);
      const shiftedCh = shifted ? String.fromCodePoint(shifted) : (mods & 1) && ch.length === 1 ? ch.toUpperCase() : ch;
      emit(key(codeForChar(ch).code, kind, mods, true, mods & 1 ? shiftedCh : ch));
      return;
    }
    if (final === '~') {
      const n = Number(codeField.split(':')[0]);
      const code = TILDE_KEYS[n];
      if (code) emit(key(code, kind, mods, exact));
      return; // 200~/201~ (bracketed paste) and unknown keys are ignored
    }
    const code = FINAL_KEYS[final];
    if (code) emit(key(code, kind, mods, exact));
  }
}

export interface TerminalKeysOptions {
  /**
   * Legacy terminals: how long a key stays down after its first character, in
   * ms, before the terminal's auto-repeat starts. Learned from the first held
   * key once repeats are seen. Default 300.
   */
  holdMs?: number;
}

/** Repeats closer together than this are the terminal's auto-repeat, not new taps. */
const REPEAT_GAP_MS = 80;
/** While auto-repeat is streaming, a key lets go this long after the last repeat. */
const REPEAT_HOLD_MS = 110;

/**
 * Feeds key events into a KeySink (Input), making up key releases on
 * terminals that never send them. Call update() every frame.
 */
export class TerminalKeys {
  /** True once the terminal reports releases itself. */
  exact = false;
  /** Current guess at the terminal's delay before auto-repeat, in ms. */
  holdMs: number;
  private readonly fixedHold: boolean;
  private readonly held = new Map<string, { first: number; last: number; count: number; until: number; prevFirst?: number }>();
  /** When each key last went up by timeout, and when that hold began, to spot a late first repeat. */
  private readonly lapsed = new Map<string, { first: number; at: number }>();

  constructor(
    private readonly sink: KeySink,
    options: TerminalKeysOptions = {},
  ) {
    this.holdMs = options.holdMs ?? 300;
    this.fixedHold = options.holdMs !== undefined;
  }

  key(ev: TermKeyEvent, nowMs: number): void {
    if (ev.exact) this.exact = true;
    if (this.exact) {
      if (ev.kind === 'release') this.sink.keyUp(ev.code);
      else this.sink.keyDown(ev.code, ev.text);
      return;
    }
    const h = this.held.get(ev.code);
    if (!h) {
      this.sink.keyDown(ev.code, ev.text);
      const lapsed = this.lapsed.get(ev.code);
      const prevFirst = lapsed && nowMs - lapsed.at < 1000 ? lapsed.first : undefined;
      this.held.set(ev.code, { first: nowMs, last: nowMs, count: 1, until: nowMs + this.holdMs, prevFirst });
      return;
    }
    const gap = nowMs - h.last;
    if (gap < REPEAT_GAP_MS) {
      // Auto-repeat is streaming. The gap before the first repeat is the terminal's repeat delay.
      if (!this.fixedHold) {
        const delay = h.count === 2 ? h.last - h.first : h.count === 1 && h.prevFirst !== undefined ? h.first - h.prevFirst : 0;
        if (delay > 120 && delay < 1000) this.holdMs = Math.round(delay + 60);
        h.prevFirst = undefined;
      }
      this.sink.keyDown(ev.code, ev.text);
      h.until = nowMs + REPEAT_HOLD_MS;
    } else if (h.count === 1 && Math.abs(gap - (this.holdMs - 60)) < 50) {
      // Most likely the first auto-repeat of a held key: keep holding.
      this.sink.keyDown(ev.code, ev.text);
      h.until = nowMs + REPEAT_HOLD_MS * 2;
    } else {
      // A second tap of a key that was still being held for the first.
      this.sink.keyUp(ev.code);
      this.sink.keyDown(ev.code, ev.text);
      h.first = nowMs;
      h.count = 0;
      h.until = nowMs + this.holdMs;
    }
    h.last = nowMs;
    h.count++;
  }

  /** Let go of keys whose hold ran out. */
  update(nowMs: number): void {
    if (this.exact || this.held.size === 0) return;
    for (const [code, h] of this.held) {
      if (nowMs >= h.until) {
        this.held.delete(code);
        this.lapsed.set(code, { first: h.first, at: nowMs });
        this.sink.keyUp(code);
      }
    }
  }

  /** Release everything (focus lost). */
  releaseAll(): void {
    this.held.clear();
    this.sink.releaseAll();
  }
}
