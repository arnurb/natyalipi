import { type GameReplayFile, GameReplayPlayer, type Sketch } from '../../src';
import { type AnyWatchable, findWatchable } from './games';
import { type Session, byId, esc, fmt } from './session';

/** Above this speed, effects such as flying shots no longer hold up the next turn. */
const HOLD_UP_TO = 4;

/** A bot's game: shows the game's own numbers, the bot's action and reason, and the moments worth jumping to. */
export function gameSession(g: Sketch, file: GameReplayFile, onJump: (step: number) => void): Session {
  const w: AnyWatchable | undefined = findWatchable(file.game);
  if (!w) throw new Error(`unknown game '${file.game}'`);
  const player = new GameReplayPlayer(w.game, file);
  const view = w.view(g);
  const { trace } = player;
  const names = Object.keys(trace.stats);
  const notes = file.notes ?? [];
  let carry = 0;

  const momentsEl = byId('moments');
  momentsEl.replaceChildren(
    ...trace.marks.map((m) => {
      const b = document.createElement('button');
      b.textContent = `${clock(m.step)}  ${m.text}`;
      // Land a little before it, to see it happen.
      b.onclick = () => onJump(Math.max(0, m.step - Math.ceil(w.game.stepsPerSecond * 1.5)));
      return b;
    }),
  );
  if (!trace.marks.length) momentsEl.textContent = 'Nothing marked in this game.';

  function clock(step: number): string {
    const sec = Math.floor(step / w!.game.stepsPerSecond);
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }

  const bad = trace.mismatch;
  return {
    get length() {
      return player.length;
    },
    get step() {
      return player.step;
    },
    get done() {
      return player.done;
    },
    fileName: `${file.game}-seed${file.seed}`,
    track: {
      from: 0,
      rows: names.map((name) => ({ name, color: '#257de0', values: trace.stats[name]! })),
      ticks: trace.marks.map((m) => ({ step: m.step, color: '#6fcf7f' })),
    },
    info: [
      `<b>${esc(w.game.title)}</b> · ${esc(file.bot)} · seed <b>${file.seed}</b> · ${clock(player.length)} at 1×`,
      `${bad ? 'Recorded result' : 'Result'}: <b>${esc(file.ending ?? 'stopped at the time limit')}</b>`,
      bad
        ? `<span class="badge bad">✗ does not reproduce: by step ${bad.step}, ${esc(bad.reason)}</span> The game's rules have probably changed since it was recorded.`
        : '<span class="badge ok">✓ reproduced exactly</span>',
      w.seedNote ? esc(w.seedNote) : '',
    ].filter(Boolean).join('<br>'),
    frame(dt, speed) {
      if (view.animate?.(player.state, dt * speed) && speed <= HOLD_UP_TO) return true;
      carry += speed * w.game.stepsPerSecond * dt;
      while (carry >= 1) {
        carry -= 1;
        view.before?.(player.state);
        const more = player.advance();
        view.after?.(player.state, player.moments, dt);
        if (!more) return false;
      }
      return true;
    },
    seek(k) {
      player.seek(k);
      view.reset?.();
      carry = 0;
    },
    draw() {
      view.draw(player.state);
    },
    panel() {
      const stats = names.map((n) => `${esc(n)} <b>${fmt(trace.stats[n]![player.step]!)}</b>`).join(' · ');
      const note = notes.filter(([k]) => k <= player.step).at(-1)?.[1];
      const next = player.nextAction;
      byId('now').innerHTML =
        `step <b>${player.step}</b> / ${player.length} · ${clock(player.step)} · ${next === undefined ? 'the end' : `next: <b>${esc(next)}</b>`}<br>${stats}` + (note ? `<br>bot: ${esc(note)}` : '');
      [...momentsEl.children].forEach((el, i) => el.classList.toggle('past', trace.marks[i]!.step <= player.step));
    },
  };
}
