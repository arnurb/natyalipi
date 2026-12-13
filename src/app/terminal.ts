import type { FixedStepLoop } from '../core/loop';
import { now } from '../platform/frames';
import { every, exitProcess, openTerminal, type TerminalColors, type TerminalIO } from '../platform/terminal';
import { AnsiRenderer } from '../render/backends/ansi';
import { type TermEvent, TerminalInputParser, TerminalKeys } from '../input/terminal-keys';
import { Sketch, type SketchOptions, type SketchSetup, hostLoop } from './sketch';

export interface TerminalSketchOptions extends SketchOptions {
  /** Shown when the terminal is too small for the game. */
  title?: string;
  /** Override the colors guessed from the environment. */
  colors?: TerminalColors;
  /** Report the mouse as the pointer. Default true. */
  mouse?: boolean;
  /** Frames drawn per second. Default 60. The simulation always steps at stepRate. */
  fps?: number;
  /** Terminals without key releases: ms a key stays held after a tap (see TerminalKeys). */
  holdMs?: number;
  /**
   * A terminal opened before (openTerminal), so several sketches can run one
   * after another, as the game picker does. It is left open on stop().
   * Without one, the sketch opens the process's terminal and closes it on stop().
   */
  io?: TerminalIO;
}

export interface TerminalHandle {
  g: Sketch;
  loop: FixedStepLoop;
  renderer: AnsiRenderer;
  keys: TerminalKeys;
  /** Stop the game and stop listening. Closes the terminal if the sketch opened it. */
  stop(): void;
  /** Resolves once stop() has run. */
  readonly stopped: Promise<void>;
}

/**
 * Run a sketch in the terminal it was started from: the same game code as in
 * the browser, drawn with ANSI colors by AnsiRenderer and played with the
 * keyboard (and mouse, where the terminal reports it). Ctrl+C quits.
 *
 * The game is centered; when the terminal is smaller than the game the
 * simulation pauses and a note asks for a bigger window or a smaller font.
 * Sound is silent: a terminal has no audio.
 */
export function terminalSketch(options: TerminalSketchOptions, setup: SketchSetup): TerminalHandle {
  const owned = !options.io;
  const io = options.io ?? openTerminal({ colors: options.colors, mouse: options.mouse });
  const g = new Sketch(options);
  const renderer = new AnsiRenderer(g.buffer, (s) => markBehind(io.write(s)), { colors: options.colors ?? io.colors, clearColor: options.clearColor });
  const keys = new TerminalKeys(g.input, { holdMs: options.holdMs });
  const parser = new TerminalInputParser();

  let behind = false;
  const markBehind = (ok: boolean) => {
    if (ok || behind) return;
    behind = true;
    io.onDrain(() => (behind = false));
  };

  let originX = 0;
  let originY = 0;
  let fits = true;
  const layout = () => {
    fits = io.cols >= g.cols && io.rows >= g.rows;
    originX = Math.max(0, Math.floor((io.cols - g.cols) / 2));
    originY = Math.max(0, Math.floor((io.rows - g.rows) / 2));
    renderer.setOrigin(originX, originY);
    if (!fits) io.write(tooSmall(options.title ?? 'This game', g.cols, g.rows, io.cols, io.rows));
  };

  const onEvent = (ev: TermEvent) => {
    const t = now();
    switch (ev.type) {
      case 'key':
        if (ev.ctrl && ev.code === 'KeyC' && ev.kind !== 'release') {
          quit();
          return;
        }
        keys.key(ev, t);
        return;
      case 'kitty':
        keys.exact = true;
        return;
      case 'focus':
        if (!ev.focused) {
          keys.releaseAll();
          g.pointer.inside = false;
        }
        return;
      case 'mouse': {
        const x = ev.x - originX + 0.5;
        const y = ev.y - originY + 0.5;
        if (ev.button === 'wheel-up' || ev.button === 'wheel-down') {
          g.pointer.move(x, y);
          g.pointer.scroll(ev.button === 'wheel-up' ? -1 : 1);
        } else if (ev.action === 'move') g.pointer.move(x, y);
        else if (ev.action === 'press') {
          if (ev.button === 'right') g.pointer.pressRight(x, y);
          else if (ev.button === 'left') g.pointer.press(x, y);
          else g.pointer.move(x, y);
        } else if (ev.button === 'right') g.pointer.releaseRight(x, y);
        else {
          // SGR reports which button went up, but some terminals say 'none'.
          if (g.pointer.down) g.pointer.release(x, y);
          if (g.pointer.rightDown && ev.button !== 'left') g.pointer.releaseRight(x, y);
        }
        return;
      }
    }
  };

  setup(g);
  const loop = hostLoop(g, options, options.splash ?? true, () => renderer.present(), () => fits && !behind);

  const unData = io.onData((data) => parser.feed(data, onEvent));
  const unResize = io.onResize(layout);
  layout();
  const fps = options.fps ?? 60;
  const stopTimer = every(1000 / fps, () => {
    const t = now();
    keys.update(t);
    if (fits) loop.tick(t);
  });

  let resolveStopped!: () => void;
  const stopped = new Promise<void>((r) => (resolveStopped = r));
  let running = true;
  const stop = () => {
    if (!running) return;
    running = false;
    stopTimer();
    unData();
    unResize();
    g.music.stop();
    if (owned) io.close();
    resolveStopped();
  };
  const quit = () => {
    stop();
    if (!owned) io.close();
    exitProcess(0);
  };
  // "Exit game" in a pause menu leaves the program unless the host says otherwise.
  g.onExit = quit;

  return { g, loop, renderer, keys, stop, stopped };
}

/** The note shown instead of the game while the terminal is too small for it. */
function tooSmall(title: string, cols: number, rows: number, haveCols: number, haveRows: number): string {
  const lines = [
    `${title} needs a ${cols} x ${rows} terminal.`,
    `This one is ${haveCols} x ${haveRows}.`,
    '',
    'Make the terminal bigger, or its font smaller',
    '(Cmd or Ctrl and minus). Ctrl+C quits.',
  ];
  const top = Math.max(0, Math.floor((haveRows - lines.length) / 2));
  let out = '\x1b[0m\x1b[2J';
  lines.forEach((line, i) => {
    const text = line.slice(0, haveCols);
    out += `\x1b[${top + i + 1};${Math.max(1, Math.floor((haveCols - text.length) / 2) + 1)}H${text}`;
  });
  return out;
}
