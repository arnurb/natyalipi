import { readFileSync } from 'node:fs';
import { type AnsiColors, type Sketch, platform, terminalSketch, wrapText } from '../../src';
import { type Demo, demos as allDemos } from '../sketches';

/** Games a terminal can show: Devanagari games are browser only. */
const demos = allDemos.filter((d) => !d.browserOnly);

/**
 * Natyalipi in a terminal: `npx natyalipi` (or `npm run terminal` in the repo)
 * opens a game picker, and `npx natyalipi pong` starts one game. The games are the same modules
 * the website runs; only the host differs (ANSI output, raw keys, SGR mouse).
 */

// The same file runs as `npm run terminal` in the repo and as the `natyalipi`
// command from the npm package, so the help shows whichever was typed.
const cmd = process.env.npm_lifecycle_event === 'terminal' ? 'npm run terminal --' : 'natyalipi';
const HELP = `Play Natyalipi games in this terminal.

  ${cmd.replace(/ --$/, '').padEnd(32)} pick a game from a menu
  ${`${cmd} <game>`.padEnd(32)} play one game, e.g. pong or wickrun
  ${`${cmd} --list`.padEnd(32)} list the games

Options:
  --version          print the version
  --no-splash        skip the "Made with Natyalipi" intro
  --no-mouse         do not take over the mouse
  --colors=<mode>    truecolor, 256 or 16 (guessed from the terminal otherwise)
  --hold=<ms>        terminals without key releases: how long a tapped key stays down

Ctrl+C quits. Esc opens a game's pause menu.`;

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const value = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const wanted = args.find((a) => !a.startsWith('-'));

if (flag('version') || args.includes('-v')) {
  // dist-terminal/natyalipi.mjs sits next to package.json, in the repo and in the npm package.
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
  console.log(pkg.version);
  process.exit(0);
}
if (flag('help') || flag('h') || args.includes('-h')) {
  console.log(HELP);
  process.exit(0);
}
if (flag('list')) {
  for (const d of demos) console.log(`${d.id.padEnd(16)} ${{ games: 'game   ', tech: 'tech   ', atari: 'atari  ', classic: 'classic', calculator: 'calc   ', iscii: 'iscii  ' }[d.section]}  ${size(d).cols}x${size(d).rows}  ${d.title}`);
  process.exit(0);
}

const colors = value('colors') as AnsiColors | undefined;
if (colors && !['truecolor', '256', '16'].includes(colors)) {
  console.error(`--colors must be truecolor, 256 or 16, not '${colors}'`);
  process.exit(2);
}
const holdArg = value('hold');
const holdMs = holdArg ? Number(holdArg) : undefined;
const splash = !flag('no-splash');

function size(d: Demo): { cols: number; rows: number } {
  return d.screen ?? { cols: 80, rows: 45 };
}

function find(name: string): Demo | undefined {
  const key = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return demos.find((d) => d.id === key || d.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') === key);
}

if (wanted && !find(wanted)) {
  console.error(`No game called '${wanted}'. Try one of:\n  ${demos.map((d) => d.id).join(', ')}`);
  process.exit(2);
}
if (!platform.isTerminal()) {
  console.error('Natyalipi needs an interactive terminal: run it without piping its input or output.');
  process.exit(1);
}

const io = platform.openTerminal({ colors, mouse: !flag('no-mouse') });

function play(d: Demo, onExit: () => void): void {
  const handle = terminalSketch({ ...size(d), credits: d.credits, title: d.title, splash, holdMs, colors, io }, d.setup);
  handle.g.onExit = () => {
    handle.stop();
    onExit();
  };
}

const quit = () => {
  io.close();
  process.exit(0);
};

if (wanted) play(find(wanted)!, quit);
else picker(0, true);

/** The game menu: a small sketch of its own, sized to fit an 80 x 24 terminal. Three columns: games, classics (with calculator BASIC under them), tech demos (with the Atari era under them). */
function picker(start: number, intro: boolean): void {
  const games = demos.filter((d) => d.section === 'games');
  const classics = demos.filter((d) => d.section === 'classic');
  const tech = demos.filter((d) => d.section === 'tech');
  const atari = demos.filter((d) => d.section === 'atari');
  const COL2 = 42;
  const TOP = 7;
  const COLS = [2, 28, 54];
  const WIDTH = 26;
  // Where each entry sits: one column each for games, classics and tech demos.
  const order: Demo[] = [];
  const spots: { x: number; y: number }[] = [];
  const headers: { x: number; y: number; text: string }[] = [];
  // Calculator BASIC games sit under the classics, in the same column.
  const calcs = demos.filter((d) => d.section === 'calculator');
  ([['GAMES', games, 0, TOP], ['CLASSIC TERMINAL', classics, 1, TOP], ['CALCULATOR BASIC', calcs, 1, TOP + classics.length + 2], ['TECH DEMOS', tech, 2, TOP], ['ATARI ERA', atari, 2, TOP + tech.length + 2]] as const).forEach(([title, list, c, top]) => {
    headers.push({ x: COLS[c]!, y: top - 1, text: title });
    list.forEach((d, i) => {
      order.push(d);
      spots.push({ x: COLS[c]!, y: top + i });
    });
  });
  let selected = Math.min(start, order.length - 1);
  const handle = terminalSketch({ cols: 80, rows: 24, title: 'The game menu', splash: splash && intro, holdMs, colors, io }, (g: Sketch) => {
    const launch = () => {
      const d = order[selected]!;
      handle.stop();
      play(d, () => picker(selected, false));
    };
    /** The entry in the other column nearest in height. */
    const across = (toX: number) => {
      const here = spots[selected]!;
      let best = selected;
      let gap = Infinity;
      spots.forEach((s, i) => {
        if (s.x === toX && Math.abs(s.y - here.y) < gap) {
          gap = Math.abs(s.y - here.y);
          best = i;
        }
      });
      return best;
    };
    g.update = () => {
      if (g.pressed('down')) selected = (selected + 1) % order.length;
      if (g.pressed('up')) selected = (selected - 1 + order.length) % order.length;
      const col = COLS.indexOf(spots[selected]!.x);
      if (g.pressed('right') && col < COLS.length - 1) selected = across(COLS[col + 1]!);
      if (g.pressed('left') && col > 0) selected = across(COLS[col - 1]!);
      const p = g.pointer;
      if (p.inside && Number.isFinite(p.x)) {
        const hit = spots.findIndex(({ x, y }) => Math.floor(p.y) === y && p.x >= x && p.x < x + WIDTH);
        if (hit >= 0 && p.pressed) {
          selected = hit;
          launch();
          return;
        }
      }
      if (g.pressed('fire') || g.pressed('Enter')) launch();
      else if (g.pressed('pause') || g.pressed('KeyQ')) quit();
    };
    const dim = g.rgb(120, 130, 140);
    const ink = g.rgb(255, 196, 90);
    g.draw = () => {
      g.clear();
      g.banner(2, 0, 'NATYALIPI', ink);
      g.text(COL2, 1, 'terminal player', g.color('white'));
      g.text(COL2, 3, `terminal ${io.cols} x ${io.rows}`, dim);
      for (const h of headers) g.text(h.x, h.y, h.text, ink);
      order.forEach((d, i) => {
        const { x, y } = spots[i]!;
        const s = size(d);
        const fits = io.cols >= s.cols && io.rows >= s.rows;
        const on = i === selected;
        const label = `${on ? '>' : ' '} ${d.title}`;
        g.text(x, y, label.padEnd(18), on ? g.rgb(20, 20, 24) : fits ? g.color('white') : dim, on ? ink : undefined);
        g.text(x + 19, y, `${s.cols}x${s.rows}`, fits ? dim : g.rgb(200, 90, 80));
      });
      const d = order[selected]!;
      const lines = wrapText(d.origin ? `After ${d.origin.after}. ${d.blurb}` : d.blurb, 76);
      g.text(2, 22, lines.length > 1 ? `${lines[0]!.slice(0, 73)}...` : (lines[0] ?? ''), g.rgb(190, 200, 210));
      g.text(2, 23, 'arrows choose   enter plays   esc in a game pauses   q quits', dim);
    };
  });
  handle.g.onExit = quit;
}
