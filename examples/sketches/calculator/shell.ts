import { CALC_WIDTH, PauseMenu, type PocketMachine, type PocketModel, PocketMachine as Machine, type Sketch, type SketchSetup, calculatorHeight, drawCalculator, drawListing, rgb, wrapText } from '../../../src';

/** A calculator BASIC game: the machine, the program typed into it, and a demo player for the attract screen. */
export interface CalcGame {
  title: string;
  model: PocketModel;
  /** The BASIC program, as it would be typed in. */
  source: string;
  /** Keys of the PC keyboard that stand in for calculator keys, as [KeyboardEvent.code, calculator key]. */
  keys?: [string, string][];
  /** The bottom line while playing: the keys in brief. */
  help: string;
  /** How to play, a few sentences, on the card under the machine. */
  howTo: string;
  /** PC keys and what they do on the calculator, for the card. */
  controls: [string, string][];
  /** The demo player: presses keys on the machine. */
  bot: (m: PocketMachine, dt: number, memo: Record<string, unknown>) => void;
}

const X0 = 1;
const LIST_X = X0 + CALC_WIDTH + 2;

/**
 * The shared sketch for calculator games: the machine on the left, the
 * program listing on the right with the running line lit, the help line at
 * the bottom. A demo player runs it on the title screen; EXE (Enter) takes
 * over. Tab switches between the machine's own speed and six times faster.
 */
export function calcSketch(game: CalcGame): SketchSetup {
  return (g: Sketch) => {
    g.input.bind('exe', ['Enter', 'NumpadEnter']);
    g.input.bind('del', ['Backspace']);
    g.input.bind('turbo', ['Tab']);
    g.input.bind('pause', ['Escape']);
    for (const code of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']) g.input.bind(`k:${code}`, [code]);
    for (const [code] of game.keys ?? []) g.input.bind(`k:${code}`, [code]);
    const random = () => g.random.next();
    let m = new Machine(game.model, game.source, random);
    let demo = true;
    let memo: Record<string, unknown> = {};
    let turbo = false;
    const pause = new PauseMenu({ credits: g.credits, cols: g.cols, rows: g.rows });
    const wire = () => {
      m.onBeep = (n) => {
        if (!demo) g.beep({ freq: n ? 440 : 1760, duration: n ? 0.18 : 0.05, volume: 0.25 });
      };
    };
    wire();
    const start = (asDemo: boolean) => {
      m = new Machine(game.model, game.source, random);
      demo = asDemo;
      memo = {};
      wire();
      m.speed = game.model.speed * (turbo && !asDemo ? 6 : 1);
    };

    g.update = (dt) => {
      if (pause.open) {
        const a = pause.update(g);
        if (a === 'restart') start(false);
        else if (a === 'title') start(true);
        return;
      }
      if (g.pressed('pause')) return pause.show();
      if (g.pressed('turbo') && !demo) {
        turbo = !turbo;
        m.speed = game.model.speed * (turbo ? 6 : 1);
      }
      if (demo) {
        if (g.pressed('exe') || g.input.typed.length) start(false);
        else game.bot(m, dt, memo);
      } else {
        if (g.pressed('exe')) m.exe();
        if (g.pressed('del')) m.del();
        const mapped = new Set<string>();
        for (const [code, key] of game.keys ?? []) {
          if (g.pressed(`k:${code}`)) {
            m.press(key);
            if (code === 'Space') mapped.add(' ');
          }
        }
        for (const ch of g.input.typed) if (!mapped.has(ch)) m.press(ch);
        if (game.model.dialect === 'casio') {
          // The graphing models' Getkey sees the key held down now.
          const held = g.key('ArrowLeft') ? [38, '<'] : g.key('ArrowRight') ? [27, '>'] : g.key('ArrowUp') ? [28, '^'] : g.key('ArrowDown') ? [37, 'v'] : [0, ''];
          m.hold(held[0] as number, held[1] as string);
        }
      }
      m.update(dt);
    };

    const dim = rgb(120, 126, 134);
    const text = rgb(200, 204, 210);
    const head = rgb(214, 176, 98);
    const keyFg = rgb(242, 193, 78);
    const bright = rgb(230, 232, 236);
    const model = game.model;
    g.draw = () => {
      g.clear();
      const b = g.buffer;
      const st = m.basic.state;
      const left = { running: 'RUN', exe: 'STOP  EXE?', input: 'INPUT', waiting: 'RUN', ended: 'END', error: 'ERROR' }[st];
      const right = demo ? 'DEMO' : turbo ? 'FAST' : '';
      drawCalculator(b, X0, 1, m, { left, right });
      // The machine in a line, then the program.
      b.text(LIST_X, 1, `${model.name}: like the ${model.like}`, head);
      b.text(LIST_X, 2, `${model.cols} x ${model.rows} characters, ${model.speed} statements a second`, dim);
      drawListing(b, LIST_X, 4, g.cols - LIST_X - 1, g.rows - 6, m, `PROGRAM: ${game.title.toUpperCase()}`);
      // How to play, and the keys.
      let y = 1 + calculatorHeight(model) + 1;
      const w = CALC_WIDTH;
      b.text(X0, y++, 'HOW TO PLAY', head);
      for (const line of wrapText(game.howTo, w)) if (y < g.rows - 3) b.text(X0, y++, line, text);
      y++;
      const all: [string, string][] = [...game.controls, ['Tab', 'six times faster'], ['Esc', 'menu']];
      const kw = Math.max(...all.map(([k]) => k.length));
      for (const [k, what] of all) {
        if (y >= g.rows - 2) break;
        b.text(X0, y, k, keyFg);
        for (const line of wrapText(what, w - kw - 2)) if (y < g.rows - 2) b.text(X0 + kw + 2, y++, line, text);
      }
      const help = demo ? 'demo playing  -  Enter: play   Esc: menu' : `${game.help}   Enter: EXE   Tab: fast   Esc: menu`;
      b.text(X0, g.rows - 1, help.slice(0, g.cols - 2), demo ? bright : dim);
      pause.draw(b);
    };
  };
}

/** Type a line of keys into the machine one key at a time, then EXE. Returns true while still typing. */
export function typeLine(m: PocketMachine, memo: Record<string, unknown>, text: string, dt: number, pace = 0.16): boolean {
  const t = ((memo.typeT as number) ?? 0) + dt;
  memo.typeT = t;
  if (t < pace) return true;
  memo.typeT = 0;
  const done = (memo.typed as number) ?? 0;
  if (done < text.length) {
    m.press(text[done]!);
    memo.typed = done + 1;
    return true;
  }
  m.exe();
  memo.typed = 0;
  return false;
}

/** Press EXE after the machine has been stopped on a line for a while (the demo player reading it). */
export function readAndGoOn(m: PocketMachine, memo: Record<string, unknown>, dt: number, wait = 1.4): void {
  if (m.basic.state !== 'exe') {
    memo.readT = 0;
    return;
  }
  const t = ((memo.readT as number) ?? 0) + dt;
  memo.readT = t;
  if (t >= wait) {
    memo.readT = 0;
    m.exe();
  }
}
