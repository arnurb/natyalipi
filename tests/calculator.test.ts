import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BasicError, GRAPH_21, POCKET_12, PocketBasic, PocketLcd, PocketMachine, formatNumber, headless, parseBasic } from '../src';
import { demos } from '../examples/sketches';
import { CALCULATORS } from '../examples/sketches/calculator';
import { backroadGame } from '../examples/sketches/calculator/backroad';
import { cipherlockGame, score } from '../examples/sketches/calculator/cipherlock';
import { digitSiegeGame } from '../examples/sketches/calculator/digit-siege';
import { fallTurn, pilotBurn, softfallGame } from '../examples/sketches/calculator/softfall';
import type { CalcGame } from '../examples/sketches/calculator/shell';

/** Run a program to its end (or a statement limit) on a bare LCD and return the machine. */
function run(source: string, dialect: 'pocket' | 'casio', cols = 20, rows = 1, keys = '') {
  const lcd = new PocketLcd(cols, rows);
  let pending = keys;
  const beeps: number[] = [];
  const b = new PocketBasic(parseBasic(source, dialect), {
    lcd,
    key: () => {
      const k = pending.slice(0, 1);
      pending = pending.slice(1);
      return k;
    },
    getkey: () => 31,
    beep: (n) => beeps.push(n),
  }, () => 0.5);
  for (let i = 0; i < 50 && b.state === 'running'; i++) b.run(1, 1000);
  return { b, lcd, beeps };
}

describe('pocket BASIC', () => {
  it('runs line-numbered programs: FOR, GOSUB, IF THEN line and IF rest-of-line', () => {
    const { b, lcd } = run(`10 S=0:FOR I=1 TO 5:S=S+I:NEXT I
20 GOSUB 100
30 IF S>100 THEN 60
40 IF S=30;T=7:U=8
50 IF S=0 THEN V=9:W=9
60 PRINT "S=";S;" T";T;
70 END
100 S=S*2:RETURN`, 'pocket');
    expect(b.state).toBe('ended');
    expect(b.num('S')).toBe(30);
    expect([b.num('T'), b.num('U'), b.num('V'), b.num('W')]).toEqual([7, 8, 0, 0]);
    expect(lcd.lines()[0]!.trimEnd()).toBe('S=30 T7');
  });

  it('strings, MID, STR$, VAL, and arrays that alias the letters', () => {
    const { b } = run(`10 A$="HELLO":B$=MID(A$,2,3)+MID(A$,5)
20 C=VAL("12")+LEN(STR$(345))`, 'pocket');
    expect(b.str('B')).toBe('ELLO');
    expect(b.num('C')).toBe(15);
    // A(2) is C.
    const { b: b2 } = run('10 A(2)=99', 'pocket');
    expect(b2.num('C')).toBe(99);
  });

  it('PRINT without ; stops for EXE; with ; it carries on along the line', () => {
    const { b, lcd } = run('10 PRINT "AB";:PRINT CSR 5;"C"\n20 PRINT "D"', 'pocket');
    expect(b.state).toBe('exe');
    expect(lcd.lines()[0]!.trimEnd()).toBe('AB   C');
    b.exe();
    b.run(1, 1000);
    expect(lcd.lines()[0]!.trimEnd()).toBe('D');
  });

  it('INPUT waits for typed text and EXE', () => {
    const { b, lcd } = run('10 INPUT "N",N\n20 PRINT N*2', 'pocket');
    expect(b.state).toBe('input');
    b.type('2');
    b.type('1');
    expect(lcd.lines()[0]).toContain('N?21');
    b.exe();
    b.run(1, 1000);
    expect(lcd.lines()[0]!.trimEnd()).toBe('42');
  });

  it('KEY reads a key without stopping', () => {
    const { b } = run('10 K$=KEY:IF K$="" THEN 10\n20 PRINT K$', 'pocket', 12, 1, 'Q');
    expect(b.str('K')).toBe('Q');
  });

  it('reports errors the pocket way', () => {
    const { b, lcd } = run('10 A=1\n20 B=A/0', 'pocket');
    expect(b.state).toBe('error');
    expect(lcd.lines()[0]!.trimEnd()).toBe('ERR3 P0-20');
    expect(() => parseBasic('10 GOTO 99', 'pocket')).toThrow(BasicError);
  });

  it('formats numbers like the machines', () => {
    expect(formatNumber(3)).toBe('3');
    expect(formatNumber(-0.5)).toBe('-0.5');
    expect(formatNumber(1 / 3)).toBe('0.3333333333');
  });
});

describe('Casio BASIC', () => {
  it('assignment, =>, Lbl/Goto, Isz and implicit multiplication', () => {
    const { b } = run(`0->A
Lbl 1
Isz A
A<5=>Goto 1
3A+2(A-1)->B
7Int(17/7)->C`, 'casio');
    expect(b.num('A')).toBe(5);
    expect(b.num('B')).toBe(23);
    expect(b.num('C')).toBe(14);
  });

  it('If/Then/Else/IfEnd, While, Do/LpWhile and For blocks', () => {
    const { b } = run(`0->S
For 1->I To 4
If I>2
Then S+10->S
Else S+1->S
IfEnd
Next
0->W
While W<3
W+1->W
WhileEnd
0->D
Do
D+2->D
LpWhile D<7`, 'casio');
    expect(b.num('S')).toBe(22);
    expect(b.num('W')).toBe(3);
    expect(b.num('D')).toBe(8);
  });

  it('Locate, text output that scrolls, Lists and Getkey', () => {
    const { b, lcd } = run(`ClrText
3->Dim List 1
5->List 1[2]
Locate 2,1,"X"
"A":"B":"C":"D"
Getkey->K
Locate 1,3,List 1[2]+K`, 'casio', 21, 3);
    expect(b.num('K')).toBe(31);
    // Four lines of output on a three-line screen: the screen scrolled once, taking the X and the A with it.
    expect(lcd.lines().map((l) => l.trimEnd())).toEqual(['B', 'C', '36']);
  });

  it('reports a missing Lbl as Go ERROR', () => {
    const { b, lcd } = run('Goto 9', 'casio', 21, 7);
    expect(b.state).toBe('error');
    expect(lcd.lines()[0]!.trimEnd()).toBe('Go ERROR');
  });
});

const GAMES: CalcGame[] = [digitSiegeGame, cipherlockGame, softfallGame, backroadGame];

/** Let the demo player run a game for some seconds. */
function demo(game: CalcGame, seconds: number, onStep?: (m: PocketMachine) => void): PocketMachine {
  let seed = 7;
  const m = new PocketMachine(game.model, game.source, () => ((seed = (seed * 16807) % 2147483647) / 2147483647));
  const memo = {};
  for (let i = 0; i < seconds * 60; i++) {
    game.bot(m, 1 / 60, memo);
    m.update(1 / 60);
    expect(m.basic.state).not.toBe('error');
    onStep?.(m);
  }
  return m;
}

describe('calculator games', () => {
  it('every game is listed with its origin, license, notes anchor and a program that fits', () => {
    const notes = readFileSync('docs/calculator/README.md', 'utf8');
    expect(CALCULATORS).toHaveLength(4);
    for (const c of CALCULATORS) {
      expect(demos).toContain(c);
      expect(c.origin?.license).toBeTruthy();
      expect(c.origin?.doc).toBe('calculator');
      expect(notes).toContain(`<a id="${c.origin!.notes}"></a>`);
    }
    for (const g of GAMES) {
      const m = new PocketMachine(g.model, g.source);
      expect(m.program.steps).toBeLessThanOrEqual(g.model.memory);
      // Every listing line is plain ASCII, as typed on the machine.
      for (const line of m.program.lines) expect(line).toMatch(/^[\x20-\x7e]*$/);
    }
  });

  it('every game runs headless in 80 x 45, with its how-to-play card', () => {
    for (const c of CALCULATORS) {
      expect(c.screen).toBeUndefined();
      const { g, loop } = headless({ cols: 80, rows: 45, seed: 1 }, c.setup);
      loop.step(600);
      const text = g.buffer.toText();
      expect(text).toContain('NATYALIPI');
      expect(text).toContain(c.title.toUpperCase());
      expect(text).toContain('HOW TO PLAY');
      expect(text).toContain('Esc');
    }
  });

  it('Digit Siege: the demo player clears waves and scores', () => {
    let waves = 0;
    demo(digitSiegeGame, 60, (m) => {
      waves = Math.max(waves, m.basic.num('V') - 1);
    });
    expect(waves).toBeGreaterThanOrEqual(2);
  });

  it('Cipherlock: hits and blows, and the demo player opens the lock', () => {
    expect(score('1234', '1243')).toEqual([2, 2]);
    expect(score('5678', '1234')).toEqual([0, 0]);
    let opened = 0;
    demo(cipherlockGame, 60, (m) => {
      if (m.basic.state === 'exe' && m.lcd.lines()[0]!.startsWith('OPENED')) opened = m.basic.num('T');
    });
    expect(opened).toBeGreaterThan(0);
    expect(opened).toBeLessThanOrEqual(10);
  });

  it('Six or Slower: a landing is possible, and the demo pilot makes it', () => {
    let [h, v, f] = [400, 0, 180];
    while (h > 0) [h, v, f] = fallTurn(h, v, f, pilotBurn(h, v, f));
    expect(v).toBeGreaterThanOrEqual(-6);
    let landed = false;
    demo(softfallGame, 30, (m) => {
      if (m.lcd.lines()[0]!.startsWith('DOWN SAFE')) landed = true;
    });
    expect(landed).toBe(true);
  });

  it('Backroad: the road scrolls, the car crashes into a wall, the demo driver goes far', () => {
    const m = new PocketMachine(GRAPH_21, backroadGame.source, () => 0.5);
    m.tap(31);
    m.update(1);
    // Hold right until the car hits the right wall.
    for (let i = 0; i < 60 * 5; i++) {
      m.hold(27);
      m.update(1 / 60);
    }
    expect(m.lcd.lines().join('\n')).toContain('CRASHED');
    let far = 0;
    demo(backroadGame, 60, (mm) => {
      far = Math.max(far, mm.basic.num('T'));
    });
    expect(far).toBeGreaterThan(100);
  });

  it('the 12-column machine is a one-line LCD', () => {
    expect([POCKET_12.cols, POCKET_12.rows]).toEqual([12, 1]);
  });
});
