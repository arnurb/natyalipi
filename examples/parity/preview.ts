import { type AnsiColors, type Charset, type SketchSetup, TerminalSerializer, VirtualTerminal, headless } from '../../src';
import { parityTorus } from './scene';

/** The modes the landing tile cycles through, four seconds each. */
const MODES: { colors: AnsiColors; charset: Charset; label: string }[] = [
  { colors: 'truecolor', charset: 'utf8', label: 'truecolor utf-8' },
  { colors: '256', charset: 'cp437', label: '256-color cp437' },
  { colors: '16', charset: 'ascii', label: '16-color ascii' },
  { colors: '16', charset: 'mojibake', label: 'utf-8 read as latin-1' },
];

const HALF = 39;

/**
 * Landing tile for the parity inspector: the parity torus as the browser draws it
 * on the left, and on the right the same frame sent through TerminalSerializer
 * and read back by a VirtualTerminal, cycling color and charset modes.
 */
export const parityPreview: SketchSetup = (g) => {
  const inner = headless({ cols: HALF, rows: g.rows }, parityTorus);
  const serializer = new TerminalSerializer(HALF, g.rows);
  const vt = new VirtualTerminal(HALF, g.rows);
  let t = 0;
  let mode = -1;

  g.update = (dt) => {
    t += dt;
    inner.loop.step(1);
    const m = Math.floor(t / 4) % MODES.length;
    if (m !== mode) {
      mode = m;
      serializer.colors = MODES[m]!.colors;
      serializer.charset = MODES[m]!.charset;
      vt.charset = MODES[m]!.charset;
      vt.reset();
    }
  };

  g.draw = () => {
    vt.feed(serializer.frame(inner.g.buffer).bytes);
    g.clear();
    const out = g.buffer;
    for (let y = 0; y < g.rows; y++) {
      for (let x = 0; x < HALF; x++) {
        const o = y * g.cols + x;
        const i = y * HALF + x;
        out.glyph[o] = inner.g.buffer.glyph[i]!;
        out.fg[o] = inner.g.buffer.fg[i]!;
        out.bg[o] = inner.g.buffer.bg[i]!;
        const r = o + HALF + 1;
        out.glyph[r] = vt.screen.glyph[i]!;
        out.fg[r] = vt.screen.fg[i]!;
        out.bg[r] = vt.screen.bg[i]!;
      }
      g.char(HALF, y, '│', g.color('gray'));
    }
    const label = (x: number, s: string) => g.text(x, 1, ` ${s} `, g.color('black'), g.color('green'));
    label(2, 'browser');
    label(HALF + 3, `terminal: ${MODES[mode]!.label}`);
  };
};
