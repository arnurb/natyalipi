import { GRAPH_21, type PocketMachine } from '../../../src';
import { type CalcGame, calcSketch } from './shell';

/**
 * Backroad: the classroom racing game of the graphing calculators. Writing a
 * line of text at the bottom of the screen scrolls everything up, so each
 * tick prints a new slice of road below and the car, drawn at the top with
 * Locate, drives down into it. Getkey steers. Three lists remember the edges
 * and the rock of the last seven rows, so the program knows what the car is
 * over when that row reaches the top. The road narrows every 60 rows.
 */
export const BACKROAD_BAS = `'BACKROAD
Lbl 0
ClrText
Locate 7,2,"BACKROAD"
Locate 4,4,"LEFT/RIGHT: STEER"
Locate 4,6,"EXE: START"
Do
LpWhile Getkey<>31
ClrText
7->Dim List 1
7->Dim List 2
7->Dim List 3
8->L:7->W:11->X:0->T
For 1->I To 7
L->List 1[I]:L+W+1->List 2[I]:0->List 3[I]
" "
Locate L,7,"|":Locate L+W+1,7,"|"
Next
Lbl 1
Getkey->K
K=38=>X-1->X
K=27=>X+1->X
Isz T
T-60Int(T/60)=0 And W>4=>W-1->W
L+Int(3Ran#)-1->L
L<1=>1->L
L+W+1>21=>20-W->L
0->O
Ran#<.25=>L+1+Int(WRan#)->O
" "
Locate L,7,"|":Locate L+W+1,7,"|"
O>0=>Locate O,7,"*"
T-7Int(T/7)+1->P
L->List 1[P]:L+W+1->List 2[P]:O->List 3[P]
T+1-7Int((T+1)/7)+1->Q
X<=List 1[Q] Or X>=List 2[Q] Or X=List 3[Q]=>Goto 2
Locate X,1,"V"
Goto 1
Lbl 2
X<1=>1->X
X>21=>21->X
Locate X,1,"#"
Locate 6,3," CRASHED "
Locate 6,4," ROWS "
Locate 12,4,T
Do
LpWhile Getkey<>31
Goto 0
`;

/** Which list slot holds the road now on screen row r (1 at the top, 7 at the bottom). */
export function slotForRow(t: number, r: number): number {
  return (((t - (7 - r)) % 7) + 7) % 7;
}

/** The demo driver: steer for the middle of the road two rows ahead, around any rock. */
function bot(m: PocketMachine, _dt: number, memo: Record<string, unknown>): void {
  const b = m.basic;
  const t = b.num('T');
  const k = m.program.stmts[b.last]?.k;
  if (k === 'do' || k === 'lpwhile' || b.list(1).length < 7) {
    // Title or crash screen: press EXE after a moment.
    memo.wait = ((memo.wait as number) ?? 0) + _dt;
    if ((memo.wait as number) > 1.5) {
      memo.wait = 0;
      m.tap(31, 'EXE');
    }
    m.hold(0);
    return;
  }
  const x = b.num('X');
  const row = (r: number) => {
    const i = slotForRow(t, r);
    return { l: b.list(1)[i]!, r: b.list(2)[i]!, rock: b.list(3)[i]! };
  };
  // The next row to reach the top is row 2: the car must be clear of its edges and its rock.
  const next = row(2);
  const ahead = row(3);
  let aim = (ahead.l + ahead.r) / 2;
  if (ahead.rock && Math.abs(ahead.rock - aim) < 1.5) aim = ahead.rock - 1 > ahead.l ? ahead.rock - 2 : ahead.rock + 2;
  let best = 0;
  let bestCost = Infinity;
  for (const dx of [0, -1, 1]) {
    const nx = x + dx;
    if (nx <= next.l || nx >= next.r || nx === next.rock) continue;
    const cost = Math.abs(nx - aim) + (dx ? 0.1 : 0);
    if (cost < bestCost) {
      bestCost = cost;
      best = dx;
    }
  }
  m.hold(best < 0 ? 38 : best > 0 ? 27 : 0);
}

export const backroadGame: CalcGame = {
  title: 'Backroad',
  model: GRAPH_21,
  source: BACKROAD_BAS,
  help: 'Left/Right: steer',
  howTo: 'Your car V drives down the road as the screen scrolls up. Steer to stay between the | walls and miss the * rocks. The road narrows every 60 rows. Your score is the rows you drive.',
  controls: [['Left, Right', 'steer'], ['Enter', 'EXE: start']],
  bot,
};

export const backroad = calcSketch(backroadGame);
