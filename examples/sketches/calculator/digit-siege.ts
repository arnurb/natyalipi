import { POCKET_12, type PocketMachine } from '../../../src';
import { type CalcGame, calcSketch, readAndGoOn } from './shell';

/**
 * Digit Siege: a calculator BASIC take on the digit-invader game that Casio
 * built into the MG-880 game calculator (1980), the way owners of the
 * 12-column pocket computers retyped arcade ideas in BASIC.
 *
 * The LCD: your aim digit, your lives, a ']' wall, then nine cells of field.
 * Digits march in from the right and the row closes on you. '.' steps your
 * aim 0-9 and then n (the saucer); '+' fires at the nearest matching digit.
 * When the digits you have shot add up to a multiple of ten, a saucer comes
 * next. 16 invaders and 30 shots a wave; a row that reaches the wall costs a life.
 */
export const DIGIT_SIEGE_BAS = `10 REM DIGIT SIEGE
20 S=0:L=3:V=1:Z=0
30 Q$="":G=0:N=16:R=16:M=30:U=0:T=0
40 D=24-2*V:IF D<8 THEN D=8
50 A$=MID("0123456789n",G+1,1)
60 PRINT CSR 0;A$;L;"]";MID("         ",1,9-LEN(Q$));Q$;
70 K$=KEY
80 IF K$="." THEN G=G+1:IF G>10 THEN G=0
90 IF K$="+" THEN GOSUB 300
100 IF R=0 THEN 400
110 IF M=0 THEN 500
120 T=T+1:IF T<D THEN 50
130 T=0:IF LEN(Q$)=9 THEN 200
140 B$=" ":IF N=0 THEN 170
150 N=N-1:B$=STR$(INT(RAN#*10))
160 IF U=1 THEN B$="n":U=0
170 Q$=Q$+B$:GOTO 50
200 L=L-1:BEEP 1
210 FOR I=1 TO 9:IF MID(Q$,I,1)<>" " THEN R=R-1
220 NEXT I
230 Q$="":CLS:PRINT "  WALL HIT"
240 IF L=0 THEN 500
250 GOTO 40
300 M=M-1:BEEP 0
310 FOR I=1 TO LEN(Q$)
320 IF MID(Q$,I,1)=A$ THEN 350
330 NEXT I
340 RETURN
350 Q$=MID(Q$,1,I-1)+MID(Q$,I+1):R=R-1
360 IF A$="n" THEN S=S+300:RETURN
370 S=S+10*(9-LEN(Q$)+I):Z=Z+VAL(A$)
380 IF Z-10*INT(Z/10)=0 THEN IF VAL(A$)>0 THEN U=1
390 RETURN
400 S=S+10*M:V=V+1
410 CLS:PRINT "WAVE ";V-1;" CLEAR"
420 GOTO 30
500 CLS:PRINT "END ";S
510 GOTO 20
`;

/** The demo player: aim at the nearest invader, then fire. */
function bot(m: PocketMachine, dt: number, memo: Record<string, unknown>): void {
  readAndGoOn(m, memo, dt, 1.2);
  if (m.basic.state !== 'running') return;
  const t = ((memo.t as number) ?? 0) + dt;
  memo.t = t;
  if (t < 0.14) return;
  memo.t = 0;
  const row = m.basic.str('Q').trim();
  if (!row) return;
  const want = row[0]!;
  const aim = '0123456789n'[m.basic.num('G')];
  m.press(aim === want ? '+' : '.');
}

export const digitSiegeGame: CalcGame = {
  title: 'Digit Siege',
  model: POCKET_12,
  source: DIGIT_SIEGE_BAS,
  keys: [['ArrowUp', '.'], ['ArrowRight', '.'], ['Space', '+'], ['ArrowLeft', '+']],
  help: '. or Up: aim   + or Space: fire',
  howTo: 'Digits march in from the right toward your wall ]. The first LCD cell is your aim, the second your lives. Step your aim until it matches the nearest digit, then fire. Shoot digits that add up to a multiple of ten and a saucer n comes next: aim at n for 300. Each wave is 16 digits and 30 shots; a row that reaches the wall costs a life.',
  controls: [['. or Up', 'step the aim'], ['+ or Space', 'fire'], ['Enter', 'EXE: go on']],
  bot,
};

export const digitSiege = calcSketch(digitSiegeGame);
