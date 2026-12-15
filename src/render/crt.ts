import type { KeyValueStore } from '../platform/storage';

/**
 * A CRT look for the browser backend: a post-process over the Canvas2D
 * renderer's canvas, drawn with WebGL2 (CrtDisplay) or, where WebGL2 is
 * missing, with CSS filters and overlays (crtCss). It never changes the
 * CellBuffer, so game logic, headless runs and golden frames are untouched.
 *
 * Phosphor colors follow the JEDEC/EIA phosphor types monochrome monitors used:
 * P1 green (IBM 5151 era terminals), P3 amber (Wyse, Zenith), P4 white
 * (VT100-style terminals). "color" is a consumer TV with an aperture grille.
 */

export type CrtPhosphor = 'green' | 'amber' | 'white' | 'color';

export interface CrtSettings {
  phosphor: CrtPhosphor;
  /** Barrel distortion of the glass, 0 (flat) to 1 (old TV). */
  curvature: number;
  /** Dark gaps between scanlines, 0 to 1. */
  scanlines: number;
  /** Glow that bright glyphs bleed into their neighbours, 0 to 1. */
  bloom: number;
  /** Phosphor afterglow: how long a lit glyph takes to fade, 0 (instant) to 1 (long P39-style trails). */
  persistence: number;
  /** Shadow mask / aperture grille stripes, 0 to 1 (color phosphor only; monochrome tubes had none). */
  mask: number;
  /** Mains hum: brightness flicker and a slow rolling bar, 0 to 1. Always off with reduced motion. */
  flicker: number;
  /** Darker corners, 0 to 1. */
  vignette: number;
}

export const CRT_PHOSPHORS: readonly CrtPhosphor[] = ['green', 'amber', 'white', 'color'];

/** Linear RGB tint of each monochrome phosphor at full brightness. */
export const PHOSPHOR_TINT: Record<Exclude<CrtPhosphor, 'color'>, readonly [number, number, number]> = {
  green: [0.2, 1.0, 0.35],
  amber: [1.0, 0.66, 0.08],
  white: [0.86, 0.92, 1.0],
};

/** Starting settings per phosphor: a monochrome monitor for the three tints, a TV for color. */
export const CRT_PRESETS: Record<CrtPhosphor, CrtSettings> = {
  green: { phosphor: 'green', curvature: 0.35, scanlines: 0.5, bloom: 0.45, persistence: 0.35, mask: 0, flicker: 0.25, vignette: 0.4 },
  amber: { phosphor: 'amber', curvature: 0.35, scanlines: 0.5, bloom: 0.45, persistence: 0.3, mask: 0, flicker: 0.25, vignette: 0.4 },
  white: { phosphor: 'white', curvature: 0.3, scanlines: 0.45, bloom: 0.35, persistence: 0.15, mask: 0, flicker: 0.2, vignette: 0.35 },
  color: { phosphor: 'color', curvature: 0.5, scanlines: 0.55, bloom: 0.4, persistence: 0.1, mask: 0.45, flicker: 0.3, vignette: 0.5 },
};

/** The tunable amounts, in the order a settings panel shows them. */
export const CRT_AMOUNTS = ['curvature', 'scanlines', 'bloom', 'persistence', 'mask', 'flicker', 'vignette'] as const;
export type CrtAmount = (typeof CRT_AMOUNTS)[number];

/** The saved choice: whether the CRT look is on, and its settings (kept while off, like a theme). */
export interface CrtPreference {
  on: boolean;
  settings: CrtSettings;
}

export const CRT_PREFERENCE_KEY = 'natyalipi.crt';

const clamp01 = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);

/** Settings from untrusted data (storage, a URL): unknown phosphors fall back to green, amounts are clamped to 0..1. */
export function normalizeCrt(raw: unknown): CrtSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const phosphor = CRT_PHOSPHORS.includes(r.phosphor as CrtPhosphor) ? (r.phosphor as CrtPhosphor) : 'green';
  const base = CRT_PRESETS[phosphor];
  const out = { ...base };
  for (const k of CRT_AMOUNTS) out[k] = clamp01(r[k], base[k]);
  return out;
}

export function loadCrtPreference(store: KeyValueStore): CrtPreference {
  try {
    const raw = JSON.parse(store.getItem(CRT_PREFERENCE_KEY) ?? 'null') as { on?: unknown; settings?: unknown } | null;
    if (raw && typeof raw === 'object') return { on: raw.on === true, settings: normalizeCrt(raw.settings) };
  } catch {
    /* unreadable: use the default */
  }
  return { on: false, settings: { ...CRT_PRESETS.green } };
}

export function saveCrtPreference(store: KeyValueStore, pref: CrtPreference): void {
  try {
    store.setItem(CRT_PREFERENCE_KEY, JSON.stringify({ on: pref.on, settings: normalizeCrt(pref.settings) }));
  } catch {
    /* full or blocked: the choice lasts this page only */
  }
}

/** Compact URL form, for pages that cannot read storage (sandboxed frames): "amber" or "amber,0.35,0.5,...". */
export function crtToParam(s: CrtSettings): string {
  return [s.phosphor, ...CRT_AMOUNTS.map((k) => Math.round(s[k] * 100) / 100)].join(',');
}

export function crtFromParam(param: string | null | undefined): CrtSettings | null {
  if (!param) return null;
  const [phosphor, ...nums] = param.split(',');
  if (!CRT_PHOSPHORS.includes(phosphor as CrtPhosphor)) return null;
  const raw: Record<string, unknown> = { phosphor };
  CRT_AMOUNTS.forEach((k, i) => {
    if (nums[i] !== undefined && nums[i] !== '') raw[k] = Number(nums[i]);
  });
  return normalizeCrt(raw);
}

/**
 * CSS for the fallback look, applied to the source canvas and one overlay
 * element: a phosphor tint by filter, scanlines and vignette by gradients, and
 * rounded glass corners. No curvature or afterglow (CSS cannot warp or
 * remember frames). Cheap enough for dozens of thumbnails on one page.
 */
export function crtCss(s: CrtSettings, cellHeightCss: number): { canvasFilter: string; overlayBackground: string; overlayShadow: string; radius: string } {
  const hue = { green: 75, amber: -12, white: 170, color: 0 }[s.phosphor];
  const canvasFilter =
    s.phosphor === 'color'
      ? `saturate(1.15) contrast(1.05) brightness(${(1 + s.scanlines * 0.25).toFixed(2)})`
      : s.phosphor === 'white'
        ? `grayscale(1) sepia(0.25) hue-rotate(${hue}deg) brightness(${(1.05 + s.scanlines * 0.25).toFixed(2)})`
        : `grayscale(1) sepia(1) hue-rotate(${hue}deg) saturate(${s.phosphor === 'green' ? 5 : 3.5}) brightness(${(1.05 + s.scanlines * 0.3).toFixed(2)})`;
  // About eight scanlines per text row, like a terminal's character cell; never finer than 3 CSS px.
  const period = Math.max(3, cellHeightCss / 8);
  const dark = (s.scanlines * 0.55).toFixed(3);
  const lines = `repeating-linear-gradient(to bottom, rgba(0,0,0,0) 0px, rgba(0,0,0,0) ${(period * 0.55).toFixed(2)}px, rgba(0,0,0,${dark}) ${period.toFixed(2)}px)`;
  const vig = `radial-gradient(ellipse at center, rgba(0,0,0,0) ${Math.round(70 - s.vignette * 25)}%, rgba(0,0,0,${(s.vignette * 0.75).toFixed(2)}) 100%)`;
  const glow = s.bloom > 0 ? `drop-shadow(0 0 ${(s.bloom * 3).toFixed(1)}px rgba(255,255,255,${(s.bloom * 0.35).toFixed(2)}))` : '';
  return {
    canvasFilter: `${canvasFilter} ${glow}`.trim(),
    overlayBackground: `${lines}, ${vig}`,
    overlayShadow: `inset 0 0 ${Math.round(8 + s.curvature * 30)}px rgba(0,0,0,${(0.4 + s.curvature * 0.4).toFixed(2)})`,
    radius: `${Math.round(s.curvature * 28)}px`,
  };
}

type GL = WebGL2RenderingContext;

const VERT = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

/** Pass 1: the frame as phosphor light, mixed with the fading previous frame (afterglow). Unwarped, at source resolution. */
const PHOSPHOR_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_src;
uniform sampler2D u_prev;
uniform vec3 u_tint;
uniform float u_mono;
uniform float u_decay;
out vec4 o;
vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }
void main() {
  vec3 c = toLinear(texture(u_src, vec2(v_uv.x, 1.0 - v_uv.y)).rgb);
  if (u_mono > 0.5) {
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    // A brighter, whiter core where a phosphor is driven hard.
    c = u_tint * l + vec3(smoothstep(0.55, 1.0, l) * 0.18);
  }
  vec3 prev = textureLod(u_prev, v_uv, 0.0).rgb;
  o = vec4(max(c, prev * u_decay), 1.0);
}`;

/** Pass 2: the glass. Curvature, bloom, scanlines, mask, flicker and vignette, to the screen. */
const SCREEN_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_light;
uniform vec2 u_size;
uniform float u_curve;
uniform float u_scan;
uniform float u_lines;
uniform float u_bloom;
uniform float u_mask;
uniform float u_flicker;
uniform float u_vignette;
uniform float u_time;
uniform float u_noise;
out vec4 o;
vec2 warp(vec2 uv) {
  vec2 c = uv * 2.0 - 1.0;
  c *= 1.0 + u_curve * 0.12 * (c.yx * c.yx);
  return c * 0.5 + 0.5;
}
// Bloom from the light buffer's mipmaps: a wide, smooth glow for a few taps.
vec3 glow(vec2 uv) {
  vec2 px = 1.0 / u_size;
  vec3 s = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 d = vec2(i == 0 ? 1.0 : i == 1 ? -1.0 : 0.0, i == 2 ? 1.0 : i == 3 ? -1.0 : 0.0);
    s += textureLod(u_light, uv + d * px * 4.0, 2.5).rgb;
    s += textureLod(u_light, uv + d * px * 12.0, 4.5).rgb * 0.6;
  }
  return s / 6.4;
}
void main() {
  vec2 uv = warp(v_uv);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) { o = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec3 c = textureLod(u_light, uv, 0.0).rgb;
  c += glow(uv) * u_bloom * 1.6;
  // Scanlines: brighter lines bloom wider and fill the gap, as on a real tube.
  float y = (1.0 - uv.y) * u_lines;
  float beam = pow(abs(sin(y * 3.14159265)), 1.0 + (1.0 - clamp(dot(c, vec3(0.33)), 0.0, 1.0)) * 2.0);
  c *= mix(1.0, beam * 1.35 + 0.1, u_scan);
  // Aperture grille: one red, green and blue stripe every three device pixels.
  if (u_mask > 0.0) {
    float m = mod(gl_FragCoord.x, 3.0);
    vec3 g = m < 1.0 ? vec3(1.0, 0.25, 0.25) : m < 2.0 ? vec3(0.25, 1.0, 0.25) : vec3(0.25, 0.25, 1.0);
    c *= mix(vec3(1.0), g * 1.6, u_mask * 0.6);
  }
  // Mains hum: a dim bar rolling up the screen and a slight per-frame flicker.
  c *= 1.0 - u_flicker * (0.04 * (0.5 + 0.5 * sin((uv.y + u_time * 0.12) * 6.2831853)) + 0.025 * u_noise);
  vec2 v = uv * (1.0 - uv.yx);
  c *= pow(clamp(v.x * v.y * 16.0, 0.0, 1.0), u_vignette * 0.35);
  // Soften the very edge of the glass.
  vec2 e = smoothstep(0.0, 0.006, uv) * smoothstep(0.0, 0.006, 1.0 - uv);
  c *= e.x * e.y;
  o = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
}`;

/**
 * The WebGL2 CRT: draws `source` (a 2D canvas the renderer keeps up to date)
 * through two passes onto `output`, a canvas of the same size stacked over it.
 * Call render() after every present. Build it with CrtDisplay.create, which
 * returns null where WebGL2 is unavailable (use crtCss then).
 */
export class CrtDisplay {
  private settings: CrtSettings;
  private reducedMotion: boolean;
  private readonly prog1: WebGLProgram;
  private readonly prog2: WebGLProgram;
  private readonly src: WebGLTexture;
  private readonly light: [WebGLTexture, WebGLTexture];
  private readonly fbo: [WebGLFramebuffer, WebGLFramebuffer];
  private readonly vao: WebGLVertexArrayObject;
  private flip: 0 | 1 = 0;
  private width = 0;
  private height = 0;
  private lost = false;
  private frame = 0;
  private readonly float: boolean;

  static create(source: HTMLCanvasElement, output: HTMLCanvasElement, settings: CrtSettings, options: { rows: number; reducedMotion?: boolean }): CrtDisplay | null {
    const gl = output.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
    if (!gl) return null;
    try {
      return new CrtDisplay(gl, source, output, settings, options.rows, options.reducedMotion ?? false);
    } catch {
      return null;
    }
  }

  private constructor(
    private readonly gl: GL,
    private readonly source: HTMLCanvasElement,
    readonly output: HTMLCanvasElement,
    settings: CrtSettings,
    private readonly rows: number,
    reducedMotion: boolean,
  ) {
    this.settings = settings;
    this.reducedMotion = reducedMotion;
    // Float light buffers keep slow afterglow from banding; 8-bit where the GPU cannot render to floats.
    this.float = gl.getExtension('EXT_color_buffer_float') !== null;
    this.prog1 = program(gl, VERT, PHOSPHOR_FRAG);
    this.prog2 = program(gl, VERT, SCREEN_FRAG);
    const vao = gl.createVertexArray();
    const buf = gl.createBuffer();
    if (!vao || !buf) throw new Error('WebGL2 buffers unavailable');
    this.vao = vao;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    for (const p of [this.prog1, this.prog2]) {
      const loc = gl.getAttribLocation(p, 'a_pos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    }
    this.src = texture(gl);
    this.light = [texture(gl), texture(gl)];
    for (const t of this.light) {
      this.allocate(t, 1, 1);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    }
    this.fbo = [framebuffer(gl, this.light[0]), framebuffer(gl, this.light[1])];
    output.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
    });
  }

  /** False once the GPU dropped the context; the host should fall back to the plain canvas. */
  get ok(): boolean {
    return !this.lost;
  }

  set(settings: CrtSettings): void {
    this.settings = settings;
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  /**
   * Draw one frame. `sourceChanged` false skips re-uploading the source
   * (afterglow still fades). `timeSec` drives the rolling hum bar.
   */
  render(timeSec: number, sourceChanged = true): void {
    if (this.lost) return;
    const { gl, settings: s } = this;
    const w = this.source.width;
    const h = this.source.height;
    if (w !== this.width || h !== this.height) {
      this.width = w;
      this.height = h;
      this.output.width = w;
      this.output.height = h;
      for (const t of this.light) this.allocate(t, w, h);
      for (const f of this.fbo) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      sourceChanged = true;
    }
    gl.bindVertexArray(this.vao);
    gl.viewport(0, 0, w, h);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.src);
    if (sourceChanged) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.source);

    // Pass 1: light = max(frame, previous light * decay), into the other buffer.
    const prev = this.flip;
    const next = (1 - prev) as 0 | 1;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[next]);
    gl.useProgram(this.prog1);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.light[prev]);
    const p1 = this.prog1;
    gl.uniform1i(gl.getUniformLocation(p1, 'u_src'), 0);
    gl.uniform1i(gl.getUniformLocation(p1, 'u_prev'), 1);
    const tint = s.phosphor === 'color' ? [1, 1, 1] : PHOSPHOR_TINT[s.phosphor];
    gl.uniform3f(gl.getUniformLocation(p1, 'u_tint'), tint[0]!, tint[1]!, tint[2]!);
    gl.uniform1f(gl.getUniformLocation(p1, 'u_mono'), s.phosphor === 'color' ? 0 : 1);
    gl.uniform1f(gl.getUniformLocation(p1, 'u_decay'), s.persistence * 0.88);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.flip = next;
    // Mipmaps feed the bloom (and keep the texture complete for its mipmap filter).
    gl.bindTexture(gl.TEXTURE_2D, this.light[next]);
    gl.generateMipmap(gl.TEXTURE_2D);

    // Pass 2: the glass, to the screen.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(this.prog2);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.light[next]);
    const p2 = this.prog2;
    const u = (name: string) => gl.getUniformLocation(p2, name);
    gl.uniform1i(u('u_light'), 0);
    gl.uniform2f(u('u_size'), w, h);
    gl.uniform1f(u('u_curve'), s.curvature);
    gl.uniform1f(u('u_scan'), s.scanlines);
    // About eight scanlines per text row, never finer than three device pixels.
    gl.uniform1f(u('u_lines'), Math.min(this.rows * 8, h / 3));
    gl.uniform1f(u('u_bloom'), s.bloom);
    gl.uniform1f(u('u_mask'), s.phosphor === 'color' ? s.mask : 0);
    gl.uniform1f(u('u_flicker'), this.reducedMotion ? 0 : s.flicker);
    gl.uniform1f(u('u_vignette'), s.vignette);
    gl.uniform1f(u('u_time'), this.reducedMotion ? 0 : timeSec);
    gl.uniform1f(u('u_noise'), hashNoise(this.frame++));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private allocate(t: WebGLTexture, w: number, h: number): void {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (this.float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }

  dispose(): void {
    const { gl } = this;
    gl.deleteTexture(this.src);
    for (const t of this.light) gl.deleteTexture(t);
    for (const f of this.fbo) gl.deleteFramebuffer(f);
    gl.deleteProgram(this.prog1);
    gl.deleteProgram(this.prog2);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

/** A repeatable 0..1 value per frame for flicker (no Math.random, so a recording replays the same). */
function hashNoise(n: number): number {
  let x = (n * 2654435761) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >>> 13;
  return (x & 0xffff) / 0xffff;
}

function program(gl: GL, vs: string, fs: string): WebGLProgram {
  const p = gl.createProgram();
  if (!p) throw new Error('WebGL2 program unavailable');
  for (const [type, text] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ] as const) {
    const sh = gl.createShader(type);
    if (!sh) throw new Error('WebGL2 shader unavailable');
    gl.shaderSource(sh, text);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(`CRT shader: ${gl.getShaderInfoLog(sh) ?? ''}`);
    gl.attachShader(p, sh);
  }
  gl.bindAttribLocation(p, 0, 'a_pos');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`CRT program: ${gl.getProgramInfoLog(p) ?? ''}`);
  return p;
}

function texture(gl: GL): WebGLTexture {
  const t = gl.createTexture();
  if (!t) throw new Error('WebGL2 texture unavailable');
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

function framebuffer(gl: GL, tex: WebGLTexture): WebGLFramebuffer {
  const f = gl.createFramebuffer();
  if (!f) throw new Error('WebGL2 framebuffer unavailable');
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return f;
}
