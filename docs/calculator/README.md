# Calculator BASIC: reconstruction notes

From 1981 on, Casio's programmable calculators ran BASIC. The pocket
computers (FX-702P in 1981, then the PB-100 and FX-700P in 1983) had a
one-line LCD of 12 or 20 characters and a few kilobytes at most, and
owners typed in games from the manual's program library, magazines and
each other <citation-chip ref="montfort-2012">[10 PRINT, 2012]</citation-chip>. From the fx-7000G (1985) the graphing models ran a different,
tokenized Casio BASIC with a small text screen, and the fx-9860G class with
its 21 x 7 text screen became the classroom game machine.

This section treats those calculators as a platform
<citation-chip ref="montfort-bogost-2009">[Racing the Beam, 2009]</citation-chip> <citation-chip ref="retrogamecoders-2024-pet">[Retro Game Coders, 2026]</citation-chip>. Each game is a BASIC
program written for it, run by an interpreter in the engine on an emulated
machine with the same LCD size, the same keys and roughly the same speed.
The program listing is shown beside the machine with the running line lit,
so you can watch the BASIC run.

## Method

The same method as the [Classic Terminal Games](../classic/README.md):
*rational reconstruction*. Each game rebuilds a well-documented calculator
game from how it is described, in a new BASIC program with a new name and
new text. No listing was copied from a book, magazine or site; every program
here was written for this project. Each game keeps three lists: what was
*reconstructed*, what was *inferred*, and what was *changed*. The original's
license is recorded and not inherited. Everything here is MIT.

| Natyalipi game | Machine | Reconstructs | Original by | Original's license |
| --- | --- | --- | --- | --- |
| Digit Siege | POCKET-12 (PB-100, FX-700P) | The MG-880 digit invader game | Casio (1980), built into a game calculator | Proprietary firmware |
| Cipherlock | POCKET-20 (FX-702P) | Hit and Blow (Bulls and Cows) | Traditional pencil game | Public domain |
| Six or Slower | POCKET-20 (FX-702P) | Lunar Lander | Jim Storer (1969), then many calculator versions | Genre, no code reused |
| Backroad | GRAPH-21 (fx-9860G) | Calculator racing games | Students and hobbyists, fx-7000G onward | Genre, no code reused |

---

<a id="machines"></a>
## The machines and their BASIC

`src/kits/pocket` (engine docs: `kits/pocket`)

**Reconstructed**
- Display sizes: one line of 12 characters (PB-100, FX-700P), one line of 20
  (FX-702P), and 21 x 7 text on the graphing models (fx-9860G class, whose
  128 x 64 screen shows 21 characters by 7 lines with Locate). Unlit
  character cells show faintly on the LCD.
- Program memory: 544 steps on a PB-100, 1,568 with the 1 KB OR-1 pack (the
  FX-700P's 1,568 steps too), 1,680 bytes on the FX-702P. A keyword is one
  step, as on the machines. Every listing shows its size against the model's
  memory, and the tests check that each program fits.
- Pocket BASIC: line numbers, `:` between statements, `PRINT` with `CSR n`
  and `;`, `INPUT`, `KEY` (and `INKEY$`) to read a key without stopping,
  `IF ... THEN line` and `IF cond;statement`, `GOTO`, `GOSUB`/`RETURN`,
  `FOR`/`NEXT` with `STEP`, `RAN#`, `INT`, `MID`, `LEN`, `VAL`, `STR$`, and
  arrays that alias the 26 letter variables (A(1) is B).
- A `PRINT` without a closing `;` stops the program on that line until EXE
  is pressed (or for the `WAIT` time on the FX-702P).
- Error messages in each machine's style: `ERR2 P0-120` on the pocket
  models, `Syntax ERROR`, `Go ERROR` and so on on the graphing ones.
- Casio BASIC on the graphing models: `->` assignment, `=>` jump-if,
  `Lbl`/`Goto`, `If`/`Then`/`Else`/`IfEnd`, `While`/`WhileEnd`,
  `Do`/`LpWhile`, `For ... To ... Step`/`Next`, `Isz`/`Dsz`, `Locate`,
  `Getkey` with the keyboard's column-row codes (EXE 31, arrows 27, 28, 37,
  38), `ClrText`, `Ran#`, `Int`, `Intg`, `List n[i]` and `n->Dim List k`,
  implicit multiplication (`7Int(T/7)`), and the text screen scrolling up
  when a line of output reaches the bottom.

**Inferred**
- Speeds: 180 statements a second for the 12-column machine, 220 for the
  FX-702P class, 420 for the graphing class. Period reviews only call these
  machines slow; the numbers are tuned so the games feel like the videos of
  them and stay playable.
- `KEY` keeps the last key pressed until the program reads it, where the
  real machines only saw a key held at the moment of reading. At these
  speeds a quick tap would otherwise be missed.
- Numbers print without a leading sign space.

**Changed**
- Sources use `->` and `=>` for the arrow and implication keys, the way
  Casio's own text exports spell them.
- Pocket BASIC here has `CLS` (the PB-100 does not; a blank PRINT did it).
- String variables are not limited to 7 characters as on the PB-100.
- Tab switches to six times the speed, for people who want the game and not
  the wait. The demo always runs at the machine's speed.

---

<a id="digit-siege"></a>
## Digit Siege (after the MG-880 digit invader game)

`examples/sketches/calculator/digit-siege.ts`

**The original.** Casio's MG-880 (1980) was a calculator with a game built
in: digits march in from the right of the 8-digit display and you shoot
them by matching your aim digit. Pocket computer owners rebuilt games like
it in BASIC. Described in
[a hardware remake's notes](https://www.hackster.io/kwx/casio-mg-880-digit-invader-remake-5a5dbb)
and in [press on Casio's 2018 reissue](https://www.engadget.com/2018/03/15/casio-revives-80s-musical-game-playing-calculator/).

**Reconstructed**
- The leftmost cell is your aim; the next shows your lives. The aim key
  steps it 0 to 9, then n (the saucer), then back to 0.
- Fire destroys the nearest invader that matches your aim. The ones behind
  it close up.
- Invaders arrive one at a time from the right and the row moves toward
  you. A row that reaches your wall costs a life.
- 16 invaders and 30 shots a wave; running out of shots ends the game. Each
  wave is faster.
- A saucer comes after some kills, worth extra.

**Inferred**
- The saucer rule. Sources differ (a count of kills, or the sum of the
  digits shot); we use the sum: when the digits you have shot add to a
  multiple of ten, the next arrival is a saucer worth 300.
- Points: ten times the invader's distance from the wall, so early shots pay
  more, and ten for each shot left at the end of a wave.
- A landing clears the whole row.
- Nine cells of field on the 12-column LCD, after the aim, lives and wall.

**Changed**
- Written for a pocket computer in BASIC, not a game calculator's firmware:
  the field is a string, the march is a counted loop, and the whole game
  fits in 656 of 1,568 steps.
- Keys: `.` aims and `+` fires, as on a calculator keypad; Up and Space
  also work.

---

<a id="cipherlock"></a>
## Cipherlock (after Hit and Blow)

`examples/sketches/calculator/cipherlock.ts`

**The original.** Hit and Blow (Bulls and Cows outside Japan) is a pencil
game of guessing a hidden number from clues; it was a natural fit for the
pocket computer program libraries' games pages, which a
[1983 Creative Computing review](https://www.atarimagazines.com/creative/v9n12/20_Casio_FX700P.php)
lists alongside a guessing game shown on the printer.

**Reconstructed**
- The machine picks four different digits.
- Each guess is answered with hits (right digit, right place) and blows
  (right digit, wrong place).
- Guesses are typed at an `INPUT` prompt and the answer stays on the LCD
  until EXE.

**Inferred**
- Ten tries, then the lock jams and shows the code.
- The answer fits one 20-character line: `1234  1 HIT 2 BLOW`.

**Changed**
- The lock theme and every line of text are ours.

---

<a id="softfall"></a>
## Six or Slower (after Lunar Lander)

`examples/sketches/calculator/softfall.ts`

**The original.** The turn-based moon landing began as Jim Storer's 1969
program and became the signature programmable calculator game: each turn
shows height, speed and fuel, and you key in a burn.

**Reconstructed**
- Turns: the LCD shows height, speed and fuel; you type a burn.
- Burns use fuel; gravity speeds the fall every turn.
- You win by touching down slowly enough.

**Inferred**
- The numbers: start at 400 with 180 fuel, gravity 5 a turn, a burn of B
  (0 to 30) adds B/2, and 6 or slower is a safe landing. Tuned so a landing
  is possible with a free fall and a late hard burn, and wasteful hovering
  runs the tank dry.
- One line per turn: `H400 V0 F180:?`, the prompt following the status on
  the same line (a `PRINT ...;` before `INPUT`).

**Changed**
- Our numbers and text, not any published listing's.

---

<a id="backroad"></a>
## Backroad (after calculator racing games)

`examples/sketches/calculator/backroad.ts`

**The original.** On the graphing calculators the racing game is the
classroom classic: a car, a road that winds, and Getkey to steer. Forum
tutorials teach the same shape of program (a loop that reads Getkey, moves
a character with Locate and draws falling things), for example
[the casiocalc.org Casio BASIC tutorial](https://community.casiocalc.org/topic/584-casio-basic-tutorial/).

**Reconstructed**
- The scrolling trick: printing a line of text at the bottom of a full
  screen scrolls everything up, so each tick prints a new slice of road and
  the car, drawn at the top with Locate, seems to drive down into it.
- Getkey steers with the left and right arrow codes (38 and 27); EXE (31)
  starts.
- Lists hold what the program needs to remember, here the edges and the rock
  of the last seven rows, so it knows what the car is over.

**Inferred**
- The road drifts one column at most per row, a rock shows up on a quarter
  of the rows, and the road narrows by one every 60 rows down to four.
- The score is the rows driven.

**Changed**
- A single car glyph `V` and rocks `*`, no graphics screen; everything is
  text, so it runs the same in a terminal.

---

## Sources

- Casio FX-702P, FX-850P, fx-7000G and Casio BASIC entries on Wikipedia, for
  display sizes, memory and dialect.
- [Thimet's Casio PB-100 page](https://thimet.de/CalcCollection/Calculators/Casio-PB-100/Contents.htm):
  12-character 5 x 7 LCD, 544 steps, OR-1 pack to 1,568.
- [Creative Computing, December 1983, on the FX-700P](https://www.atarimagazines.com/creative/v9n12/20_Casio_FX700P.php):
  12-character display, the 73-program library with six games, the Jackpot
  slot machine.
- [P-LAB's PB-100 games](https://p-l4b.github.io/pb100) and
  [Paku Paku for the PB-100](https://cesco.itch.io/paku-paku-casio-pb100):
  what still fits in 544 steps and the `KEY` loop.
- The fx-9860G software guide: `Getkey` returns the code of the last key
  pressed, 0 for none.
