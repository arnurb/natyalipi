import { POCKET_20, type PocketMachine } from '../../../src';
import { type CalcGame, calcSketch, readAndGoOn, typeLine } from './shell';

/**
 * Cipherlock: the hit-and-blow number lock, a staple of the games pages in
 * pocket computer program libraries. The machine picks four different
 * digits; you type a guess and it says how many are hits (right digit, right
 * place) and blows (right digit, wrong place). Ten tries to open it.
 */
export const CIPHERLOCK_BAS = `10 REM CIPHERLOCK
20 C$="":T=0
30 FOR I=1 TO 4
40 D$=STR$(INT(RAN#*10))
50 FOR J=1 TO LEN(C$)
60 IF MID(C$,J,1)=D$ THEN 40
70 NEXT J
80 C$=C$+D$:NEXT I
90 PRINT "CIPHERLOCK  4 DIGITS"
100 T=T+1
110 PRINT "TRY";T;:INPUT G$
120 IF LEN(G$)<>4 THEN 110
130 H=0:B=0
140 FOR I=1 TO 4:FOR J=1 TO 4
150 IF MID(G$,I,1)<>MID(C$,J,1) THEN 180
160 IF I=J THEN H=H+1:GOTO 180
170 B=B+1
180 NEXT J:NEXT I
190 PRINT G$;"  ";H;" HIT ";B;" BLOW"
200 IF H=4 THEN 250
210 IF T<10 THEN 100
220 PRINT "JAMMED. CODE ";C$
230 GOTO 20
250 PRINT "OPENED: ";T;" TRIES"
260 GOTO 20
`;

/** Hits and blows of a guess against a code. */
export function score(guess: string, code: string): [number, number] {
  let h = 0;
  let b = 0;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      if (guess[i] !== code[j]) continue;
      if (i === j) h++;
      else b++;
    }
  }
  return [h, b];
}

const ALL: string[] = [];
for (let n = 0; n < 10000; n++) {
  const s = String(n).padStart(4, '0');
  if (new Set(s).size === 4) ALL.push(s);
}

/** The demo player: keeps every code that fits the answers so far and tries one of them. */
function bot(m: PocketMachine, dt: number, memo: Record<string, unknown>): void {
  const b = m.basic;
  if (b.state === 'exe' && b.currentLine === 190 && memo.noted !== b.num('T')) {
    memo.noted = b.num('T');
    const g = b.str('G');
    const hb = [b.num('H'), b.num('B')];
    memo.left = ((memo.left as string[]) ?? ALL).filter((c) => {
      const [h, bl] = score(g, c);
      return h === hb[0] && bl === hb[1];
    });
  }
  if (b.state === 'exe' && (b.currentLine === 220 || b.currentLine === 250)) memo.left = undefined;
  readAndGoOn(m, memo, dt, 1.6);
  if (b.state !== 'input') return;
  if (!memo.guess) {
    const left = (memo.left as string[]) ?? ALL;
    memo.guess = left[Math.floor(((b.num('T') * 7919 + left.length) % 997) / 997 * left.length)] ?? '0123';
  }
  if (!typeLine(m, memo, memo.guess as string, dt)) memo.guess = undefined;
}

export const cipherlockGame: CalcGame = {
  title: 'Cipherlock',
  model: POCKET_20,
  source: CIPHERLOCK_BAS,
  help: 'type 4 digits   Bksp: DEL',
  howTo: 'The lock holds four different digits. At TRY?, type four digits and press EXE. The answer: HIT is a right digit in the right place, BLOW a right digit in the wrong place. Press EXE to try again. Open it within ten tries.',
  controls: [['0 to 9', 'type a digit'], ['Backspace', 'DEL: rub one out'], ['Enter', 'EXE: enter, or go on']],
  bot,
};

export const cipherlock = calcSketch(cipherlockGame);
