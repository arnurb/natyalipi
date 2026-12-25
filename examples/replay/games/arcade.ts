import { Random, drawTape, sketchTape } from '../../../src';
import { type BrickState, bricksmithView, newBricksmith, stepBricksmith } from '../../sketches/bricksmith';
import { type PongState, WIN_SCORE, newPong, pongView, stepPong } from '../../sketches/pong';
import { makeWickrun } from '../../sketches/wickrun';
import { WickBot, routeField } from '../../sketches/wickrun/bot';
import { LEVELS } from '../../sketches/wickrun/levels';
import { type WickState, embersTaken } from '../../sketches/wickrun/rules';
import type { TapeState } from '../../../src';
import { type Watchable, rose } from './entry';

const DT = 1 / 60;
const W = 80;
const H = (45 - 1) * 2;
/** Real-time games are cut off after ten minutes. */
const TEN_MINUTES = 60 * 60 * 10;

// ---- PongNL ------------------------------------------------------------------

type Move = -1 | 0 | 1;
interface Rally { s: PongState; random: Random }
/** Each side's move; null leaves that side to the game's own CPU player. */
type PongAction = [Move | null, Move | null];

export const pong: Watchable<Rally, PongAction> = {
  seed: 1,
  maxSteps: TEN_MINUTES,
  game: {
    id: 'pong',
    title: 'PongNL',
    stepsPerSecond: 60,
    create: (seed) => ({ s: newPong(W, H, 'two', (seed & 1) as 0 | 1), random: new Random(seed) }),
    step({ s, random }, [left, right]) {
      const was = s.paddles.map((p) => p.score);
      stepPong(s, [left ?? undefined, right ?? undefined], DT, random);
      const [l, r] = s.paddles.map((p) => p.score) as [number, number];
      if (l !== was[0] || r !== was[1]) return [`${l} : ${r}`];
    },
    ending: ({ s }) => (s.phase === 'over' ? `${s.paddles[0].score >= WIN_SCORE ? 'left' : 'right'} wins` : undefined),
    stats: ({ s }) => ({ left: s.paddles[0].score, right: s.paddles[1].score, rally: s.rally }),
    digest: ({ s, random }) => [random.state, s.ball.x, s.ball.y, s.paddles[0].y, s.paddles[1].y],
    describe: (_s, moves) => moves.map((m) => (m === null ? 'CPU' : m < 0 ? 'up' : m > 0 ? 'down' : 'stay')).join(' / '),
  },
  bots: [{ id: 'cpu', name: 'CPU vs CPU', start: () => () => [null, null] }],
  view(g) {
    const draw = pongView(g);
    return { draw: ({ s }) => draw(s, { names: ['LEFT', 'RIGHT'], footer: 'replay' }) };
  },
};

// ---- Bricksmith ---------------------------------------------------------------

interface Forge { s: BrickState; random: Random }
interface BrickAction { move: Move | null; launch: boolean }

export const bricksmith: Watchable<Forge, BrickAction> = {
  seed: 1,
  maxSteps: TEN_MINUTES,
  game: {
    id: 'bricksmith',
    title: 'Bricksmith',
    stepsPerSecond: 60,
    create: (seed) => ({ s: newBricksmith(W, H, 'play'), random: new Random(seed) }),
    step({ s, random }, a) {
      const { level, lives } = s;
      stepBricksmith(s, { move: a.move ?? undefined, launch: a.launch }, DT, random);
      const out: string[] = [];
      if (s.level !== level) out.push(`level ${s.level + 1}`);
      if (s.lives < lives) out.push('ball lost');
      if (rose(lives, s.lives)) out.push('extra life');
      return out;
    },
    ending: ({ s }) => (s.phase === 'won' ? 'all levels cleared' : s.phase === 'over' ? 'out of lives' : undefined),
    stats: ({ s }) => ({ score: s.score, lives: s.lives, level: s.level + 1 }),
    digest: ({ s, random }) => [random.state, s.score, s.paddle.x, ...s.balls.flatMap((b) => [b.x, b.y])],
    describe: (_s, a) => (a.launch ? 'launch' : a.move === null ? 'CPU plays' : a.move < 0 ? 'left' : a.move > 0 ? 'right' : 'stay'),
  },
  bots: [{ id: 'cpu', name: 'Built-in CPU', start: () => ({ s }) => ({ move: null, launch: s.phase === 'serve' && s.timer <= 0 }) }],
  view(g) {
    const v = bricksmithView(g);
    let alive: number[] = [];
    return {
      draw: ({ s }) => v.draw(s, { footer: 'replay' }),
      before: ({ s }) => void (alive = v.before(s)),
      after: ({ s }, moments, dt) => v.after(s, alive, moments.includes('ball lost') ? ['lose'] : [], dt),
      reset: v.reset,
    };
  },
};

// ---- Wickrun: played through its own keys ---------------------------------------

const JUMP_KEYS = ['Space', 'ArrowUp'];
const wickStats = (s: WickState | undefined) => ({ level: (s?.level ?? 0) + 1, embers: s ? s.banked + embersTaken(s) : 0, falls: s?.deaths ?? 0 });

export const wickrun: Watchable<TapeState<WickState>, string[]> = {
  seed: 1,
  seedNote: 'The levels are fixed, so every seed plays alike; it only moves the sparks.',
  maxSteps: TEN_MINUTES,
  game: sketchTape<WickState>({
    id: 'wickrun',
    title: 'Wickrun',
    setup: (report) => makeWickrun({ onState: report }),
    stats: wickStats,
    ending: (s) => (s.phase === 'won' ? 'out of the quarry' : undefined),
    moments: (a, b) => [...(b.level! > a.level! ? [`level ${b.level}`] : []), ...(b.falls! > a.falls! ? ['fell'] : [])],
  }),
  bots: [
    {
      id: 'planner',
      name: 'Look-ahead runner',
      start() {
        let bot: WickBot | undefined;
        let level = -1;
        let jumpKey = 0;
        return ({ state: s }) => {
          if (!s) return ['Enter'];
          // The title screen reports its own demo run until Enter starts the game.
          if (s.time === 0 && level < 0) return [];
          if (s.phase !== 'play') {
            bot?.reset();
            return [];
          }
          if (!bot || s.level !== level) {
            level = s.level;
            bot = new WickBot(routeField(s, LEVELS[level]!.rows));
          }
          const m = bot.input(s);
          const keys: string[] = [];
          if (m.x) keys.push(m.x < 0 ? 'ArrowLeft' : 'ArrowRight');
          if (m.down) keys.push('ArrowDown');
          // A new jump needs a fresh key press, so it moves to the jump key that is up.
          if (m.jump) jumpKey = 1 - jumpKey;
          if (m.jumpHeld) keys.push(JUMP_KEYS[jumpKey]!);
          return keys;
        };
      },
    },
  ],
  view: (g) => ({ draw: (s) => drawTape(s, g.buffer, g.color('black')) }),
};
