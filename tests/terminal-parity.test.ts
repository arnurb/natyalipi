import { describe, expect, it } from 'vitest';
import { AnsiRenderer, CellBuffer, TerminalSerializer, VirtualTerminal, compareScreens, glyphFor, headless, hex, named, serializeGrid, xterm256, xtermColor } from '../src';
import { cube } from '../examples/sketches/cube';

const text = (b: Uint8Array) => Array.from(b, (c) => String.fromCharCode(c)).join('');

function scene(): CellBuffer {
  const b = new CellBuffer(20, 6);
  b.text(1, 1, 'Hello ░▒▓█ ─│┌┐', hex('#ff8800'), hex('#102030'));
  b.text(2, 3, 'é → ★ ⠿', hex('#33ccff'));
  b.set(19, 5, '#', hex('#ffffff'));
  return b;
}

describe('terminal serializer', () => {
  it('uses only portable sequences: clear, cursor moves and SGR colors', () => {
    const f = serializeGrid(scene());
    const finals = [...text(f.bytes).matchAll(/\x1b\[([0-9;]*)([A-Za-z])/g)].map((m) => m[2]);
    expect(new Set(finals)).toEqual(new Set(['m', 'J', 'H', ...finals.filter((c) => 'ABCD'.includes(c!))]));
    expect(text(f.bytes)).not.toMatch(/\x1b\[\?/); // no private modes
    expect(f.spans.reduce((n, s) => n + s.end - s.start, 0)).toBe(f.bytes.length);
    expect(Object.values(f.bytesBy).reduce((a, b) => a + b, 0)).toBe(f.bytes.length);
    expect(f.full).toBe(true);
    expect(f.cells).toBe(120);
  });

  it('round-trips through the virtual terminal in truecolor UTF-8', () => {
    const src = scene();
    const vt = new VirtualTerminal(20, 6);
    vt.feed(serializeGrid(src).bytes);
    const p = compareScreens(src, vt.screen);
    expect(p.glyphsMatch).toBe(p.cells);
    expect(p.colorError).toBe(0);
    expect(vt.screen.toText()).toBe(src.toText());
  });

  it('sends only what changed, then nothing', () => {
    const src = scene();
    const s = new TerminalSerializer(20, 6);
    const vt = new VirtualTerminal(20, 6);
    vt.feed(s.frame(src).bytes);
    src.set(5, 4, '@', hex('#ff0000'));
    const diff = s.frame(src);
    expect(diff.cells).toBe(1);
    expect(diff.full).toBe(false);
    expect(diff.bytes.length).toBeLessThan(40);
    vt.feed(diff.bytes);
    expect(vt.screen.toText()).toBe(src.toText());
    expect(s.frame(src).bytes.length).toBe(0);
  });

  it('picks short relative moves and re-sends a few unchanged cells instead of jumping', () => {
    const b = new CellBuffer(40, 10);
    const s = new TerminalSerializer(40, 10);
    s.frame(b);
    b.set(10, 5, 'a');
    b.set(12, 5, 'b'); // gap of one blank: re-sending it is shorter than a move
    b.set(14, 6, 'c'); // next row: ESC[B ESC[C beats ESC[7;15H
    const f = s.frame(b);
    const t = text(f.bytes);
    expect(t).toContain('a b');
    expect(t).toContain('\x1b[B\x1b[Cc');
    const vt = new VirtualTerminal(40, 10);
    vt.feed(serializeGrid(b).bytes);
    expect(vt.screen.toText()).toBe(b.toText());
  });

  it('gives the same screen when the bytes arrive one at a time (baud throttle)', () => {
    const src = scene();
    const bytes = serializeGrid(src).bytes;
    const vt = new VirtualTerminal(20, 6);
    for (let k = 0; k < bytes.length; k++) vt.feed(bytes, k, k + 1);
    expect(vt.screen.toText()).toBe(src.toText());
  });

  it('rounds colors to the 256 and 16 color palettes', () => {
    const src = scene();
    for (const colors of ['256', '16'] as const) {
      const vt = new VirtualTerminal(20, 6);
      vt.feed(serializeGrid(src, { colors }).bytes);
      const p = compareScreens(src, vt.screen);
      expect(p.glyphsMatch).toBe(p.cells);
      expect(p.colorError).toBeGreaterThan(0);
      expect(p.colorError).toBeLessThan(0.2);
    }
    expect(xtermColor(xterm256(255, 135, 0))).toBe(hex('#ff8700'));
    expect(xtermColor(9)).toBe(hex('#ff0000'));
    expect(xtermColor(232)).toBe(hex('#080808'));
  });

  it('keeps dark ink visible in 16 colors', () => {
    const b = new CellBuffer(4, 1);
    b.set(0, 0, '.', hex('#262422'), hex('#080707')); // would round to black on black
    b.set(1, 0, '.', hex('#0a0a0a'), hex('#080707')); // as good as invisible in the source too
    b.set(2, 0, '.', hex('#262422'), hex('#ffffff'));
    b.set(3, 0, '.', hex('#f0f0f0'), hex('#d0d0d0')); // light on light
    const vt = new VirtualTerminal(4, 1);
    vt.feed(serializeGrid(b, { colors: '16' }).bytes);
    const same = [0, 1, 2, 3].map((i) => vt.screen.fg[i] === vt.screen.bg[i]);
    expect(same).toEqual([false, true, false, false]);
    expect(vt.screen.fg[0]).toBe(xtermColor(8));
    expect(vt.screen.fg[2]).toBe(xtermColor(0));
    const ansi = new VirtualTerminal(4, 1);
    ansi.feed(new TextEncoder().encode(new AnsiRenderer(b, undefined, { colors: '16' }).frame()));
    expect([...ansi.screen.fg]).toEqual([...vt.screen.fg]);
  });

  it('sends no color code when the palette rounds two colors alike', () => {
    const b = new CellBuffer(10, 1);
    for (let x = 0; x < 10; x++) b.set(x, 0, '#', undefined, hex('#101030'));
    for (let x = 0; x < 10; x++) b.fg[x] = (((0xf0 + x) << 24) | (0x10 << 16) | (0x10 << 8) | 255) >>> 0;
    expect(serializeGrid(b, { colors: '16' }).spans.filter((s) => s.kind === 'color')).toHaveLength(1);
    expect(serializeGrid(b, { colors: 'truecolor' }).spans.filter((s) => s.kind === 'color')).toHaveLength(10);
  });

  it('falls back to CP437 and 7-bit ASCII look-alikes', () => {
    const cp = (s: string) => s.codePointAt(0)!;
    expect(String.fromCodePoint(glyphFor(cp('▓'), 'cp437'))).toBe('▓');
    expect(String.fromCodePoint(glyphFor(cp('╭'), 'cp437'))).toBe('┌');
    expect(String.fromCodePoint(glyphFor(cp('★'), 'cp437'))).toBe('☼');
    expect(String.fromCodePoint(glyphFor(cp('▓'), 'ascii'))).toBe('%');
    expect(String.fromCodePoint(glyphFor(cp('┌'), 'ascii'))).toBe('+');
    expect(String.fromCodePoint(glyphFor(cp('é'), 'ascii'))).toBe('e');
    expect(String.fromCodePoint(glyphFor(cp('→'), 'ascii'))).toBe('>');
    expect(String.fromCodePoint(glyphFor(0x28ff, 'ascii'))).toBe('#');
    expect(String.fromCodePoint(glyphFor(cp('漢'), 'cp437'))).toBe('?');

    const src = scene();
    const ascii = serializeGrid(src, { charset: 'ascii' });
    expect(ascii.bytes.every((b) => b < 0x80)).toBe(true);
    const cp437 = serializeGrid(src, { charset: 'cp437' });
    expect(cp437.bytesBy.text).toBe(cp437.cells); // one byte a glyph
    const vt = new VirtualTerminal(20, 6, { charset: 'cp437' });
    vt.feed(cp437.bytes);
    expect(vt.screen.toText().split('\n')[1]).toBe(' Hello ░▒▓█ ─│┌┐    ');
    expect(vt.screen.toText().split('\n')[3]).toBe('  é → ☼ ▓           ');
    const va = new VirtualTerminal(20, 6, { charset: 'ascii' });
    va.feed(ascii.bytes);
    expect(va.screen.toText().split('\n')[1]).toBe(' Hello :*%# -|++    ');
  });

  it('shows mojibake when UTF-8 is read as Latin-1, pushing the row out of line', () => {
    const b = new CellBuffer(12, 2);
    b.text(0, 0, '█a', named.white);
    const f = serializeGrid(b, { charset: 'mojibake' });
    const vt = new VirtualTerminal(12, 2, { charset: 'mojibake' });
    vt.feed(f.bytes);
    expect(vt.screen.toText().split('\n')[0]).toBe('â–ˆa        ');
    const p = compareScreens(b, vt.screen);
    expect(p.glyphsMatch).toBeLessThan(p.cells);
  });

  it('carries a live 3D scene with full glyph parity in UTF-8', () => {
    const { g, loop } = headless({ cols: 80, rows: 45 }, cube);
    loop.step(30);
    const s = new TerminalSerializer(80, 45);
    const vt = new VirtualTerminal(80, 45);
    for (let k = 0; k < 5; k++) {
      loop.step(3);
      vt.feed(s.frame(g.buffer).bytes);
      const p = compareScreens(g.buffer, vt.screen);
      expect(p.glyphsMatch).toBe(p.cells);
      expect(p.colorError).toBe(0);
    }
  });
});
