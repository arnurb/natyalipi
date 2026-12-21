import { type SketchSetup, hsl, rgb } from '../../src';

/** Shade glyphs from dark to bright: the block elements a terminal font may or may not have. */
const RAMP = ['·', ':', '░', '▒', '▓', '█'];
const TITLE = ' Parity torus ';

/**
 * The parity page's own scene: a lit, spinning torus splatted into the grid
 * with a depth test, in Unicode shade blocks over a smooth truecolor sky, with
 * a rounded box-drawing frame and a line of accented and symbol glyphs. Every
 * mode on the page changes something here: gradients band in 256 and 16
 * colors, shade blocks fall back in ASCII, and each non-ASCII glyph turns
 * into two or three when UTF-8 is read as Latin-1.
 */
export const parityTorus: SketchSetup = (g) => {
  let a = 0.6;
  let b = 0.2;
  let spin = 1;
  const depth = new Float32Array(g.cols * g.rows);

  g.update = (dt) => {
    if (g.pressed('fire')) spin = spin ? 0 : 1;
    a += dt * 0.7 * spin + g.input.axis('left', 'right') * dt * 2;
    b += dt * 0.45 * spin + g.input.axis('up', 'down') * dt * 2;
  };

  g.draw = () => {
    const { cols, rows } = g;
    // Sky: a vertical truecolor gradient, the first thing 16 colors cannot show.
    for (let y = 0; y < rows; y++) {
      const t = y / (rows - 1);
      const bg = rgb(Math.round(12 + 50 * t), Math.round(10 + 18 * t), Math.round(40 + 40 * (1 - t)));
      for (let x = 0; x < cols; x++) g.char(x, y, ' ', bg, bg);
    }
    depth.fill(Infinity);
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    const R = 1.0, r = 0.42;
    const f = Math.min(rows * 1.25, cols * 0.6);
    const cx = cols / 2, cy = rows / 2 + 1;
    const light = norm(-0.4, 0.7, -0.6);
    for (let i = 0; i < 180; i++) {
      const u = (i / 180) * Math.PI * 2;
      const cu = Math.cos(u), su = Math.sin(u);
      for (let j = 0; j < 60; j++) {
        const v = (j / 60) * Math.PI * 2;
        const cv = Math.cos(v), sv = Math.sin(v);
        // Point and normal on the torus, then rotated about X by b and Y by a.
        let px = (R + r * cv) * cu, py = r * sv, pz = (R + r * cv) * su;
        let nx = cv * cu, ny = sv, nz = cv * su;
        [py, pz] = [py * cb - pz * sb, py * sb + pz * cb];
        [ny, nz] = [ny * cb - nz * sb, ny * sb + nz * cb];
        [px, pz] = [px * ca + pz * sa, -px * sa + pz * ca];
        [nx, nz] = [nx * ca + nz * sa, -nx * sa + nz * ca];
        const z = pz + 3.6;
        const sx = Math.floor(cx + (px / z) * f);
        const sy = Math.floor(cy - (py / z) * f * 0.5);
        if (sx < 1 || sy < 1 || sx >= cols - 1 || sy >= rows - 2) continue;
        const k = sy * cols + sx;
        if (z >= depth[k]!) continue;
        depth[k] = z;
        const diff = Math.max(0, nx * light[0] + ny * light[1] + nz * light[2]);
        // Specular: the light reflected toward the viewer at -z.
        const rz = 2 * diff * nz - light[2];
        const spec = Math.max(0, -rz) ** 12;
        const lum = Math.min(1, 0.1 + 0.75 * diff + 0.6 * spec);
        const glyph = RAMP[Math.min(RAMP.length - 1, Math.floor(lum * RAMP.length))]!;
        const hue = (u / (Math.PI * 2) + 0.55) % 1;
        g.char(sx, sy, glyph, hsl(hue, 0.75, 0.25 + 0.5 * lum), hsl(hue, 0.6, 0.06 + 0.14 * lum));
      }
    }
    // Frame and labels: rounded box drawing, arrows, accents, a star and braille.
    const ink = rgb(230, 220, 190);
    const edge = rgb(120, 130, 170);
    for (let x = 1; x < cols - 1; x++) {
      g.char(x, 0, '─', edge);
      g.char(x, rows - 1, '─', edge);
    }
    for (let y = 1; y < rows - 1; y++) {
      g.char(0, y, '│', edge);
      g.char(cols - 1, y, '│', edge);
    }
    g.char(0, 0, '╭', edge);
    g.char(cols - 1, 0, '╮', edge);
    g.char(0, rows - 1, '╰', edge);
    g.char(cols - 1, rows - 1, '╯', edge);
    g.text(Math.max(1, Math.floor((cols - TITLE.length) / 2)), 0, TITLE, ink);
    g.text(2, rows - 2, '→ ← ↑ ↓ rotate · space pause · ★ café, naïve, Ünïcödé ⠿⠶⠤', ink);
  };
};

function norm(x: number, y: number, z: number): [number, number, number] {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}
