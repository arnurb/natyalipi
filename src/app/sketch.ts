import { Beeper, type ToneOptions } from '../audio/beeper';
import { BeeperSink, Music } from '../audio/music';
import { CellBuffer } from '../render/cell-buffer';
import { type Color, type ColorName, hex, hsl, named, rgb } from '../core/color';
import { type Bindings, Input } from '../input/input';
import { FixedStepLoop } from '../core/loop';
import { Pointer } from '../input/pointer';
import { type BannerOptions, banner, pixelText } from '../render/text';
import { fillPixels, setPixel } from '../render/pixels';
import { Random } from '../core/random';
import { createCanvas } from '../platform/canvas';
import { defaultTarget } from '../platform/keyboard';
import { Canvas2DRenderer } from '../render/backends/canvas2d';
import { TextRenderer } from '../render/backends/text';
import type { Credits } from '../ui/credits';
import { Splash } from '../brand/splash';
import { now } from '../platform/frames';
import type { CrtSettings } from '../render/crt';
import { CrtHost, type CrtMode } from './crt-host';

export interface SketchOptions {
  cols?: number;
  rows?: number;
  /** Simulation steps per second. Default 60. */
  stepRate?: number;
  /** Seed for g.random. Default 1. */
  seed?: number;
  bindings?: Bindings;
  /** Browser only (a terminal uses its own font). */
  fontSize?: number;
  fontFamily?: string;
  /** Browser only. Font tried first for wide script clusters such as Devanagari aksharas (see Canvas2DOptions). */
  scriptFontFamily?: string;
  clearColor?: Color;
  /**
   * Browser only. Listen for keys and play sound. Default true. Turn it off for
   * previews and thumbnails that should run on their own without taking input.
   */
  interactive?: boolean;
  /** Browser only. Start the loop right away. Default true. */
  autostart?: boolean;
  /** Who made the game, for its pause menu's Credits screen (see g.credits). */
  credits?: Credits;
  /**
   * Browser and terminal. Open with the animated "Made with Natyalipi" intro (any key
   * or click skips it). Default on for interactive sketches, off for previews
   * and headless runs.
   */
  splash?: boolean;
  /**
   * Browser only. A CRT look over the canvas: settings to turn it on, 'saved'
   * to follow the site-wide choice saved in localStorage (and its changes), or
   * off when unset. Never affects the cell buffer, so headless runs and
   * golden frames are the same either way.
   */
  crt?: CrtSettings | 'saved' | null;
  /** Browser only. 'css' draws the CRT look with CSS only, for pages with many small sketches. Default 'auto' (WebGL2, CSS where missing). */
  crtMode?: CrtMode;
}

/**
 * The object a sketch receives: p5.js-style drawing helpers over a CellBuffer.
 * Assign g.update and g.draw in the setup function.
 */
export class Sketch {
  readonly buffer: CellBuffer;
  readonly input: Input;
  readonly random: Random;
  /** Chiptune tones. Silent headless and until the first key press or click. */
  readonly sound = new Beeper();
  /** Layered, looping music whose stems fade in and out with play. Plays through `sound`. */
  readonly music = new Music(new BeeperSink(this.sound));
  /** Mouse and touch, in cell coordinates (floats). Attached to the canvas in the browser. */
  readonly pointer = new Pointer();
  readonly dt: number;
  /** Simulation steps run so far. */
  frame = 0;
  /** Simulation time in seconds. */
  time = 0;
  update: ((dt: number) => void) | undefined;
  draw: (() => void) | undefined;
  /**
   * What "Exit game" does: set by the page hosting the sketch (the playground
   * goes back to the landing page). Unset headless and in previews.
   */
  onExit: (() => void) | undefined;
  /**
   * Who made the game, from SketchOptions.credits (the page fills it in from
   * its game list). Pass it to the pause menu: new PauseMenu({ credits: g.credits, ... }).
   */
  credits: Credits;

  constructor(options: SketchOptions = {}) {
    this.credits = options.credits ?? [];
    this.buffer = new CellBuffer(options.cols ?? 80, options.rows ?? 45);
    this.input = new Input(options.bindings);
    this.random = new Random(options.seed ?? 1);
    this.dt = 1 / (options.stepRate ?? 60);
  }

  get cols(): number {
    return this.buffer.cols;
  }

  get rows(): number {
    return this.buffer.rows;
  }

  clear(ch: string | number = ' ', fg: Color = named.white, bg: Color = named.transparent): void {
    this.buffer.clear(typeof ch === 'number' ? ch : (ch.codePointAt(0) ?? 32), fg, bg);
  }

  char(x: number, y: number, ch: string | number, fg?: Color, bg?: Color): void {
    this.buffer.set(x, y, ch, fg, bg);
  }

  text(x: number, y: number, str: string, fg?: Color, bg?: Color): void {
    this.buffer.text(x, y, str, fg, bg);
  }

  rect(x: number, y: number, w: number, h: number, ch: string | number, fg?: Color, bg?: Color): void {
    this.buffer.rect(x, y, w, h, ch, fg, bg);
  }

  line(x0: number, y0: number, x1: number, y1: number, ch: string | number, fg?: Color, bg?: Color): void {
    this.buffer.line(x0, y0, x1, y1, ch, fg, bg);
  }

  /** A named color ('yellow') or hex string ('#ffcc00'). */
  color(value: ColorName | `#${string}`): Color {
    return value.startsWith('#') ? hex(value) : named[value as ColorName];
  }

  rgb(r: number, g: number, b: number, a?: number): Color {
    return rgb(r, g, b, a);
  }

  hsl(h: number, s: number, l: number): Color {
    return hsl(h, s, l);
  }

  /** Half-block pixel space is cols wide and rows * 2 tall, with square pixels. */
  get pixelRows(): number {
    return this.buffer.rows * 2;
  }

  /** Set one half-block pixel. */
  pixel(x: number, y: number, fg: Color): void {
    setPixel(this.buffer, x, y, fg);
  }

  /** Fill a rectangle of half-block pixels. */
  pixelRect(x: number, y: number, w: number, h: number, fg: Color): void {
    fillPixels(this.buffer, x, y, w, h, fg);
  }

  /** Draw text in the 3x5 pixel font, in pixel space, optionally scaled. */
  bigText(x: number, y: number, str: string, fg: Color, scale = 1): void {
    pixelText(this.buffer, x, y, str, fg, scale);
  }

  /** ASCII-art banner text: the 3x5 font drawn in cells with '#' (or each letter itself). */
  banner(x: number, y: number, str: string, fg: Color, options?: BannerOptions): void {
    banner(this.buffer, x, y, str, fg, options);
  }

  /** Play a chiptune tone, e.g. g.beep({ freq: 440, duration: 0.05 }). */
  beep(options?: ToneOptions): void {
    this.sound.tone(options);
  }

  /** Play notes in a row, e.g. g.jingle([523, 659, 784], { step: 0.08 }). 0 is a rest. */
  jingle(freqs: readonly number[], options?: ToneOptions & { step?: number }): void {
    this.sound.jingle(freqs, options);
  }

  /** Leave the game: runs onExit if the page set one. */
  exit(): void {
    this.onExit?.();
  }

  /** Raw key held, by KeyboardEvent.code ('ArrowUp', 'KeyW'). */
  key(code: string): boolean {
    return this.input.key(code);
  }

  down(action: string): boolean {
    return this.input.down(action);
  }

  pressed(action: string): boolean {
    return this.input.pressed(action);
  }

  /** @internal one simulation step. */
  _step(dt: number): void {
    this.update?.(dt);
    this.music.update(dt);
    this.frame++;
    this.time += dt;
    this.input.endStep();
    this.pointer.endStep();
  }

  /** @internal one draw. */
  _draw(): void {
    this.draw?.();
  }
}

export type SketchSetup = (g: Sketch) => void;

/** Create a sketch with no display, for tests, tools and servers. Frames are presented as text. */
export function headless(options: SketchOptions, setup: SketchSetup): { g: Sketch; loop: FixedStepLoop; renderer: TextRenderer } {
  const g = new Sketch(options);
  const renderer = new TextRenderer(g.buffer);
  setup(g);
  const loop = new FixedStepLoop(
    {
      update: (dt) => g._step(dt),
      render: () => {
        g._draw();
        renderer.present();
      },
    },
    { stepRate: options.stepRate },
  );
  return { g, loop, renderer };
}

/**
 * @internal The loop a host (page or terminal) runs a sketch with: the
 * "Made with Natyalipi" intro first when `splash` is on, then the game's own
 * update and draw. `present` shows the buffer; returning false skips drawing
 * this frame (the terminal does that while it is behind).
 */
export function hostLoop(g: Sketch, options: SketchOptions, splash: boolean, present: () => void, canDraw: () => boolean = () => true): FixedStepLoop {
  // The intro runs first; the game's own update and draw start once it ends.
  const intro = splash ? new Splash(g.cols, g.rows) : undefined;
  return new FixedStepLoop(
    {
      update: (dt) => {
        if (intro && !intro.done) {
          // The key or click that skips the intro is spent on it, not passed to the game.
          intro.update(dt, g);
          g.input.endStep();
          g.pointer.endStep();
        } else g._step(dt);
      },
      render: () => {
        if (!canDraw()) return;
        if (intro && !intro.done) intro.draw(g.buffer);
        else g._draw();
        present();
      },
    },
    { stepRate: options.stepRate },
  );
}

export interface SketchHandle {
  g: Sketch;
  loop: FixedStepLoop;
  renderer: Canvas2DRenderer;
  /** The CRT look: handle.crt.set(settings) or set(null), handle.crt.using. */
  crt: CrtHost;
  stop(): void;
}

/** Create a sketch, mount a canvas in `parent` (default document.body) and start it. */
export function sketch(options: SketchOptions, setup: SketchSetup, parent?: HTMLElement): SketchHandle {
  const g = new Sketch(options);
  const canvas = createCanvas(parent);
  const renderer = new Canvas2DRenderer(g.buffer, canvas, {
    fontSize: options.fontSize,
    fontFamily: options.fontFamily,
    scriptFontFamily: options.scriptFontFamily,
    clearColor: options.clearColor,
  });
  const interactive = options.interactive ?? true;
  if (interactive) {
    g.input.attach(defaultTarget());
    g.sound.attach(defaultTarget());
    g.pointer.attach(canvas, g.cols, g.rows);
  }
  const crt = new CrtHost(renderer, g.rows, options.crtMode);
  if (options.crt === 'saved') crt.followSaved();
  else if (options.crt) crt.set(options.crt);
  setup(g);
  const loop = hostLoop(g, options, options.splash ?? interactive, () => {
    renderer.present();
    crt.afterPresent(now() / 1000);
  });
  if (options.autostart ?? true) loop.start();
  return {
    g,
    loop,
    renderer,
    crt,
    stop() {
      loop.stop();
      crt.dispose();
      g.music.stop();
      g.input.dispose();
      g.pointer.dispose();
      g.sound.dispose();
      const box = canvas.parentElement;
      if (box?.dataset.natyalipiScreen === '1') box.remove();
      else canvas.remove();
    },
  };
}
