import { describe, expect, it } from 'vitest';
import {
  AnsiRenderer,
  CellBuffer,
  Input,
  type TermEvent,
  TerminalInputParser,
  TerminalKeys,
  codeForChar,
  headless,
  narrow,
  platform,
  rgb,
  xterm256,
} from '../src';
import { demos } from '../examples/sketches';

const parse = (...chunks: string[]) => {
  const p = new TerminalInputParser();
  const out: TermEvent[] = [];
  for (const c of chunks) p.feed(c, (e) => out.push(e));
  return out;
};
const keys = (...chunks: string[]) => parse(...chunks).map((e) => (e.type === 'key' ? `${e.code}:${e.kind}${e.text ? `:${e.text}` : ''}` : e.type));

describe('terminal input parser', () => {
  it('reads characters, controls and legacy escape sequences', () => {
    expect(keys('aZ 3!')).toEqual(['KeyA:press:a', 'KeyZ:press:Z', 'Space:press: ', 'Digit3:press:3', 'Digit1:press:!']);
    expect(keys('\r\t\x7f\x1b')).toEqual(['Enter:press', 'Tab:press', 'Backspace:press', 'Escape:press']);
    expect(keys('\x1b[A\x1b[B\x1bOC\x1b[D\x1b[3~\x1b[5~\x1bOP')).toEqual([
      'ArrowUp:press', 'ArrowDown:press', 'ArrowRight:press', 'ArrowLeft:press', 'Delete:press', 'PageUp:press', 'F1:press',
    ]);
    const [ctrlC] = parse('\x03');
    expect(ctrlC).toMatchObject({ code: 'KeyC', ctrl: true });
    const [altX] = parse('\x1bx');
    expect(altX).toMatchObject({ code: 'KeyX', alt: true });
    expect(altX).not.toHaveProperty('text');
  });

  it('keeps an escape sequence split across chunks', () => {
    expect(keys('\x1b[', '1;1:3A')).toEqual(['ArrowUp:release']);
  });

  it('reads kitty keyboard protocol presses, repeats and releases', () => {
    expect(keys('\x1b[97u\x1b[97;1:2u\x1b[97;1:3u')).toEqual(['KeyA:press:a', 'KeyA:repeat:a', 'KeyA:release']);
    expect(keys('\x1b[57441u\x1b[97:65;2u\x1b[57441;2:3u')).toEqual(['ShiftLeft:press', 'KeyA:press:A', 'ShiftLeft:release']);
    expect(keys('\x1b[1;1:3D\x1b[27u\x1b[13;1:3u\x1b[32u')).toEqual(['ArrowLeft:release', 'Escape:press', 'Enter:release', 'Space:press: ']);
    expect(parse('\x1b[99;5u')[0]).toMatchObject({ code: 'KeyC', ctrl: true, exact: true });
    expect(parse('\x1b[?15u')).toEqual([{ type: 'kitty', flags: 15 }]);
  });

  it('reads SGR mouse and focus reports', () => {
    expect(parse('\x1b[<0;10;5M\x1b[<32;11;5M\x1b[<0;11;5m\x1b[<2;1;1M\x1b[<65;3;4M\x1b[O')).toEqual([
      { type: 'mouse', x: 9, y: 4, button: 'left', action: 'press' },
      { type: 'mouse', x: 10, y: 4, button: 'left', action: 'move' },
      { type: 'mouse', x: 10, y: 4, button: 'left', action: 'release' },
      { type: 'mouse', x: 0, y: 0, button: 'right', action: 'press' },
      { type: 'mouse', x: 2, y: 3, button: 'wheel-down', action: 'press' },
      { type: 'focus', focused: false },
    ]);
  });

  it('maps characters to US keyboard codes', () => {
    expect(codeForChar('?')).toEqual({ code: 'Slash', shift: true });
    expect(codeForChar('[')).toEqual({ code: 'BracketLeft', shift: false });
    expect(codeForChar('é').code).toBe('Unidentified');
  });
});

describe('terminal keys', () => {
  const key = (code: string, extra: object = {}) => ({ type: 'key' as const, code, kind: 'press' as const, shift: false, alt: false, ctrl: false, exact: false, ...extra });

  it('holds a tapped key in legacy terminals, then lets go', () => {
    const input = new Input();
    const k = new TerminalKeys(input, { holdMs: 200 });
    k.key(key('ArrowLeft'), 0);
    expect(input.pressed('left')).toBe(true);
    input.endStep();
    k.update(150);
    expect(input.down('left')).toBe(true);
    k.update(210);
    expect(input.down('left')).toBe(false);
    expect(input.released('left')).toBe(true);
  });

  it('keeps a key down through auto-repeat without new presses, and learns the repeat delay', () => {
    const input = new Input();
    const k = new TerminalKeys(input);
    k.key(key('ArrowLeft'), 0);
    input.endStep();
    // Repeat delay 250 ms, then a repeat every 33 ms.
    for (let t = 250; t < 1000; t += 33) {
      k.update(t);
      k.key(key('ArrowLeft'), t);
      expect(input.down('left')).toBe(true);
      if (t > 250) expect(input.pressed('left')).toBe(false);
      input.endStep();
    }
    expect(k.holdMs).toBe(310);
    k.update(1200);
    expect(input.down('left')).toBe(false);
  });

  it('counts a quick second tap as a second press', () => {
    const input = new Input();
    const k = new TerminalKeys(input, { holdMs: 300 });
    k.key(key('Space'), 0);
    input.endStep();
    k.key(key('Space'), 120);
    expect(input.pressed('fire')).toBe(true);
  });

  it('passes kitty presses and releases straight through', () => {
    const input = new Input();
    const k = new TerminalKeys(input);
    k.key(key('ShiftLeft', { exact: true }), 0);
    k.update(5000);
    expect(input.key('ShiftLeft')).toBe(true);
    k.key(key('ShiftLeft', { exact: true, kind: 'release' }), 5001);
    expect(input.key('ShiftLeft')).toBe(false);
  });
});

describe('ANSI renderer', () => {
  it('draws everything first, then only cells that changed', () => {
    const buf = new CellBuffer(4, 2);
    const r = new AnsiRenderer(buf, undefined, { originX: 2, originY: 1 });
    buf.text(0, 0, 'hi', rgb(255, 0, 0));
    const first = r.frame();
    expect(first).toContain('\x1b[2J');
    expect(first).toContain('\x1b[2;3H');
    expect(first).toContain('38;2;255;0;0');
    expect(first).toContain('hi');
    expect(r.lastDirtyCount).toBe(8);
    expect(r.frame()).toBe('');
    buf.set(3, 1, '@', rgb(0, 255, 0));
    const next = r.frame();
    expect(r.lastDirtyCount).toBe(1);
    expect(next).toContain('\x1b[3;6H');
    expect(next).toContain('@');
    expect(next).not.toContain('hi');
  });

  it('blends translucent colors and keeps one color code per run', () => {
    const buf = new CellBuffer(3, 1);
    buf.text(0, 0, 'abc', rgb(255, 255, 255, 128), rgb(0, 0, 100));
    const out = new AnsiRenderer(buf).frame();
    expect(out.match(/38;2;128;128;178/g)).toHaveLength(1);
    expect(out).toContain('abc');
  });

  it('maps colors to the 256 and 16 color palettes', () => {
    expect(xterm256(255, 0, 0)).toBe(196);
    expect(xterm256(128, 128, 128)).toBe(244);
    const buf = new CellBuffer(1, 1);
    buf.set(0, 0, 'x', rgb(250, 220, 60));
    expect(new AnsiRenderer(buf, undefined, { colors: '256' }).frame()).toContain('38;5;');
    expect(new AnsiRenderer(buf, undefined, { colors: '16' }).frame()).toMatch(/\x1b\[93;40m/);
  });

  it('keeps every cell one column wide', () => {
    expect(narrow('ア'.codePointAt(0)!)).toBe('ｱ');
    expect(narrow('Ａ'.codePointAt(0)!)).toBe('A');
    expect(narrow('漢'.codePointAt(0)!)).toBe('?');
    const buf = new CellBuffer(2, 1);
    buf.text(0, 0, 'ア\u0007');
    expect(new AnsiRenderer(buf).frame()).toContain('ｱ ');
  });

  it('guesses terminal colors from the environment', () => {
    expect(platform.terminalColors({ COLORTERM: 'truecolor' })).toBe('truecolor');
    expect(platform.terminalColors({ TERM_PROGRAM: 'Apple_Terminal', TERM: 'xterm-256color' })).toBe('256');
    expect(platform.terminalColors({ TERM: 'xterm-256color' })).toBe('256');
    expect(platform.terminalColors({ TERM: 'xterm' })).toBe('16');
  });

  it('presents every game without errors', () => {
    for (const d of demos) {
      const size = d.screen ?? { cols: 80, rows: 45 };
      const { g, loop } = headless({ cols: size.cols, rows: size.rows }, d.setup);
      const r = new AnsiRenderer(g.buffer);
      loop.step(30);
      const out = r.frame();
      expect(out.length, d.id).toBeGreaterThan(size.cols * size.rows);
      // No control characters other than escape sequences reach the terminal.
      expect(out.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, ''), d.id).not.toMatch(/[\x00-\x1f]/);
    }
  });
});
