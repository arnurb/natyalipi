import type { Sketch } from '../../src';
import { type BrickEvent, type BrickState, bricksmithView } from '../sketches/bricksmith';
import { type PongState, pongView } from '../sketches/pong';
import { type Replay, ReplayPlayer } from './player';
import { type Session, type Track, byId, esc, fmt } from './session';

const policyEl = byId('policy');
const obsEl = byId('obs');

/** A trained agent's episode: shows its action probabilities and the observation it saw. */
export function agentSession(g: Sketch, rep: Replay): Session {
  const drawPong = pongView(g);
  const brick = bricksmithView(g);
  const isBrick = rep.game.startsWith('bricksmith');
  let alive: number[] = [];
  let carry = 0;
  const player = new ReplayPlayer(rep, {
    before: (s) => {
      if (isBrick) alive = brick.before(s as BrickState);
    },
    after: (s, events, dt) => {
      if (isBrick) brick.after(s as BrickState, alive, events as BrickEvent[], dt);
    },
  });
  const t = player.trace;
  const names = rep.action_names ?? player.spec.actions;
  buildBars(policyEl, names);
  buildBars(obsEl, player.spec.obsNames);

  const m = rep.meta ?? {};
  const label = (k: string) => (m[k] !== undefined ? `${k} <b>${esc(String(m[k]))}</b>` : '');
  const ticks: Track['ticks'] = [];
  for (let i = 0; i < t.length; i++) if (t.rewards[i]) ticks.push({ step: i + 1, color: t.rewards[i]! > 0 ? '#6fcf7f' : '#e2554b' });

  return {
    get length() {
      return t.length;
    },
    get step() {
      return player.step;
    },
    get done() {
      return player.done;
    },
    fileName: `${rep.game}-seed${rep.seed}`,
    track: {
      from: 1,
      rows: [
        { name: 'return', color: '#257de0', values: t.returns },
        ...(rep.extras?.value ? [{ name: 'value estimate', color: '#f47230', values: rep.extras.value }] : []),
      ],
      ticks,
    },
    info: [
      `<b>${esc(rep.env_id)}</b> · seed <b>${rep.seed}</b> · ${rep.length} steps · return <b>${fmt(rep.total_reward)}</b>`,
      t.verified
        ? '<span class="badge ok">✓ reproduced exactly</span>'
        : `<span class="badge bad">✗ does not reproduce: got ${fmt(t.total)} over ${t.length} steps${t.endedEarly ? ' (game ended early)' : ''}</span>`,
      [label('policy'), label('run'), label('timesteps'), label('recorded')].filter(Boolean).join(' · '),
    ].join('<br>'),
    frame(dt, speed) {
      carry += speed;
      while (carry >= 1) {
        carry -= 1;
        if (!player.frame(dt)) return false;
      }
      return true;
    },
    seek(k) {
      player.seek(k);
      brick.reset();
      carry = 0;
    },
    draw(speed) {
      const footer = `REPLAY  step ${player.step}/${t.length}  ${speed}x  return ${fmt(player.total)}`;
      if (rep.game === 'volley') drawPong(player.state as PongState, { names: ['AGENT', 'CPU'], footer });
      else brick.draw(player.state as BrickState, { footer });
    },
    panel() {
      const k = Math.min(player.step, rep.length - 1);
      const a = player.action;
      const probs = rep.extras?.probs?.[k];
      names.forEach((_, i) => setBar(policyEl, i, probs ? probs[i]! : i === a ? 1 : 0, probs ? probs[i]!.toFixed(2) : i === a ? 'taken' : '', false, i === a));
      const obs = player.observation();
      player.spec.obsNames.forEach((_, i) => setBar(obsEl, i, obs[i]!, obs[i]!.toFixed(2), true));
      const value = rep.extras?.value?.[k];
      byId('now').innerHTML =
        `step <b>${player.step}</b> / ${t.length} · action <b>${a < 0 ? 'built-in CPU' : esc(names[a] ?? String(a))}</b>` +
        ` · last reward <b>${fmt(player.lastReward)}</b> · return <b>${fmt(player.total)}</b>` +
        (value !== undefined ? ` · value <b>${value.toFixed(2)}</b>` : '');
    },
  };
}

function buildBars(el: HTMLElement, names: string[]) {
  el.innerHTML = names.map((n) => `<span class="name">${esc(n)}</span><span class="bar"><i></i></span><span class="val">·</span>`).join('');
}

function setBar(el: HTMLElement, i: number, value: number, text: string, signed: boolean, on = false) {
  const name = el.children[i * 3] as HTMLElement;
  const bar = el.children[i * 3 + 1]!.firstElementChild as HTMLElement;
  const val = el.children[i * 3 + 2] as HTMLElement;
  name.classList.toggle('on', on);
  const v = Math.max(-1, Math.min(1, value));
  if (signed) {
    bar.style.left = `${50 + Math.min(0, v) * 50}%`;
    bar.style.width = `${Math.abs(v) * 50}%`;
  } else {
    bar.style.left = '0';
    bar.style.width = `${Math.max(0, v) * 100}%`;
  }
  val.textContent = text;
}
