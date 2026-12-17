import { POCKET_20, type PocketMachine } from '../../../src';
import { type CalcGame, calcSketch, readAndGoOn, typeLine } from './shell';

/**
 * Six or Slower (id softfall): the turn-based moon landing that programmable calculators made
 * famous. Each turn the LCD shows height, speed (negative is down) and fuel;
 * you type a burn from 0 to 30. Gravity takes 5 off your speed a turn and a
 * burn of B adds B/2, so 10 holds you steady. Touch down at 6 or slower.
 */
export const SOFTFALL_BAS = `10 REM SIX OR SLOWER
20 H=400:V=0:F=180:T=0
30 PRINT "SIX OR SLOWER: LAND"
40 PRINT "H";INT(H);" V";INT(V);" F";F;":";
50 INPUT B
60 IF B<0 THEN B=0
70 IF B>F THEN B=F
80 IF B>30 THEN B=30
90 F=F-B:T=T+1
100 V=V-5+B/2:H=H+V
110 IF H>0 THEN 40
120 IF V>=-6 THEN 150
130 PRINT "CRASH AT ";-INT(V);" M/S"
140 GOTO 20
150 PRINT "DOWN SAFE. FUEL ";F
160 GOTO 20
`;

/** One turn of the program's rules: burn, then move. */
export function fallTurn(h: number, v: number, f: number, burn: number): [number, number, number] {
  const b = Math.max(0, Math.min(30, f, burn));
  const nv = v - 5 + b / 2;
  return [h + nv, nv, f - b];
}

/** Can the lander still come down at 6 or slower: fall free for a while, then burn to hold a fall of 5? */
function canStillLand(h: number, v: number, f: number): boolean {
  for (let wait = 0; wait < 60; wait++) {
    let [ch, cv, cf] = [h, v, f];
    for (let i = 0; i < wait && ch > 0; i++) [ch, cv, cf] = fallTurn(ch, cv, cf, 0);
    if (ch <= 0) return cv >= -6; // longer waits only fall further
    for (let i = 0; ch > 0 && i < 200; i++) [ch, cv, cf] = fallTurn(ch, cv, cf, -2 * cv);
    if (cv >= -6) return true;
  }
  return false;
}

/** The demo pilot: the smallest burn that still leaves a safe landing possible. */
export function pilotBurn(h: number, v: number, f: number): number {
  for (let b = 0; b <= Math.min(30, f); b++) {
    const [nh, nv, nf] = fallTurn(h, v, f, b);
    if (nh <= 0 ? nv >= -6 : canStillLand(nh, nv, nf)) return b;
  }
  return Math.min(30, f);
}

function bot(m: PocketMachine, dt: number, memo: Record<string, unknown>): void {
  const b = m.basic;
  readAndGoOn(m, memo, dt, 1.3);
  if (b.state !== 'input') return;
  if (memo.burn === undefined) memo.burn = String(pilotBurn(b.num('H'), b.num('V'), b.num('F')));
  if (!typeLine(m, memo, memo.burn as string, dt, 0.22)) memo.burn = undefined;
}

export const softfallGame: CalcGame = {
  title: 'Six or Slower',
  model: POCKET_20,
  source: SOFTFALL_BAS,
  help: 'type a burn 0-30   Bksp: DEL',
  howTo: 'Each turn the LCD shows H height, V speed (minus is falling) and F fuel. Type a burn from 0 to 30 and press EXE. Gravity adds 5 to your fall each turn and a burn of B takes off B/2, so 10 holds you steady. Touch down at V of -6 or slower. Fuel is tight: fall free, then burn hard late.',
  controls: [['0 to 9', 'type the burn'], ['Backspace', 'DEL: rub one out'], ['Enter', 'EXE: burn, or go on']],
  bot,
};

export const softfall = calcSketch(softfallGame);
