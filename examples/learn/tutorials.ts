import type { Check } from './run';

/**
 * The tutorials. Each is a short scene (about ten minutes) of three to four
 * steps; each step gives starter code, a goal, a check that runs the code
 * headless, and a solution. Steps build on one another: a step's starter is
 * the previous step's solution with room for the new idea.
 *
 * The framing is a travelling theatre troupe (Natyalipi: "the script of
 * play"): each tutorial opens with one line from the director and ends with a
 * choice of which scene to rehearse next. Keep it to that; the code is the star.
 *
 * Learner code is plain JavaScript: the body of a sketch setup, with `g` and
 * every engine export in scope. Avoid template literals in it (they would
 * need escaping here); string + string reads fine for beginners anyway.
 */

export interface Step {
  title: string;
  /** Markdown: what the idea is and why, with the API it needs. */
  body: string;
  /** One line shown in the goal box. */
  goal: string;
  starter: string;
  solution: string;
  check: Check;
}

export interface Choice {
  /** The line shown for the choice, in the troupe's voice. */
  label: string;
  /** Tutorial id, or a page path for the last tutorial's choices. */
  to: string;
}

export interface Tutorial {
  id: string;
  title: string;
  /** What it teaches, for the hub card. */
  blurb: string;
  /** The engine ideas it covers, shown as tags. */
  topics: string[];
  minutes: number;
  /** The director's one-line opening. */
  scene: string;
  steps: Step[];
  /** Where to go next: the end of the scene offers these. */
  next: Choice[];
}

/** Strip the leading newline and the common indent, so code can sit indented in this file. */
function code(s: string): string {
  const lines = s.replace(/^\n/, '').replace(/\s+$/, '').split('\n');
  const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => /^ */.exec(l)![0].length));
  return `${lines.map((l) => l.slice(indent)).join('\n')}\n`;
}

const at = (p: { find(ch: string): { x: number; y: number } | undefined }, ch: string) => p.find(ch);

// ---------------------------------------------------------------- 1. Lights up

const T1_S1 = code(`
  // the play begins
  g.draw = () => {
    g.clear();
    g.text(2, 2, 'the play begins', g.color('yellow'));
  };
`);

const T1_S2 = code(`
  g.draw = () => {
    g.clear();
    const right = g.cols - 1;
    const bottom = g.rows - 1;
    const gold = g.color('#c9a227');
    g.line(0, 0, right, 0, '=', gold);
    g.line(0, bottom, right, bottom, '=', gold);
    g.line(0, 0, 0, bottom, '|', gold);
    g.line(right, 0, right, bottom, '|', gold);
    g.text(2, 2, 'the play begins', g.color('yellow'));
  };
`);

const T1_S3 = code(`
  g.draw = () => {
    g.clear();
    const right = g.cols - 1;
    const bottom = g.rows - 1;
    const gold = g.color('#c9a227');
    g.line(0, 0, right, 0, '=', gold);
    g.line(0, bottom, right, bottom, '=', gold);
    g.line(0, 0, 0, bottom, '|', gold);
    g.line(right, 0, right, bottom, '|', gold);

    const title = 'the play begins';
    for (let i = 0; i < title.length; i++) {
      // hue goes 0..1 around the color wheel; add g.time to make it shimmer
      const hue = i / title.length;
      g.char(2 + i, 2, title[i], g.hsl(hue, 0.8, 0.65));
    }
  };
`);

const T1_S4 = code(`
  g.draw = () => {
    g.clear();
    const right = g.cols - 1;
    const bottom = g.rows - 1;
    const gold = g.color('#c9a227');
    g.line(0, 0, right, 0, '=', gold);
    g.line(0, bottom, right, bottom, '=', gold);
    g.line(0, 0, 0, bottom, '|', gold);
    g.line(right, 0, right, bottom, '|', gold);

    const title = 'the play begins';
    for (let i = 0; i < title.length; i++) {
      const hue = i / title.length + g.time * 0.2;
      g.char(2 + i, 2, title[i], g.hsl(hue, 0.8, 0.65));
    }

    g.banner(18, 12, 'ACT I', g.color('#f2cc8f'));
  };
`);

const lightsUp: Tutorial = {
  id: 'lights-up',
  title: 'Lights up',
  blurb: 'Your first sketch: write on the grid, draw lines and borders, color every letter and set a big banner.',
  topics: ['g.draw', 'g.text', 'g.line', 'colors', 'g.banner'],
  minutes: 8,
  scene: 'The troupe rolls into a new town tonight. The stage is bare. The director hands you the chalk: "Start with the playbill."',
  steps: [
    {
      title: 'Write on the stage',
      body: `
The stage is a grid of character cells: \`g.cols\` across (64 here) and \`g.rows\` down (32). Column 0 is the left edge and row 0 the top.

\`g.draw\` is a function the engine calls every frame. Most sketches start it the same way: \`g.clear()\` wipes the grid, then you draw on it again from scratch.

\`g.text(x, y, words, color)\` writes a string starting at column \`x\`, row \`y\`. \`g.color('yellow')\` gives a named color; \`g.color('#ff8800')\` takes any hex color.

Change the words the code writes. The stage on the right updates as you type.`,
      goal: 'Write "the play begins" on the stage.',
      starter: code(`
        // g.draw runs every frame: clear the stage, then draw on it.
        g.draw = () => {
          g.clear();
          g.text(2, 2, 'hello', g.color('yellow'));
        };
      `),
      solution: T1_S1,
      check: (p) => p.has('the play begins') || 'The stage does not say "the play begins" yet.',
    },
    {
      title: 'Frame it',
      body: `
\`g.line(x0, y0, x1, y1, glyph, color)\` draws a straight line of one glyph between two cells. The top edge is already there, from column 0 to \`g.cols - 1\` on row 0.

Add the other three edges. The last column is \`g.cols - 1\` and the last row is \`g.rows - 1\`: the grid counts from 0, so \`g.cols\` itself is just off the right edge.

Any glyph works. Try \`'|'\` for the sides; cells are about twice as tall as they are wide, so tall glyphs make neat vertical lines.`,
      goal: 'Draw a border all the way round the edge of the stage.',
      starter: code(`
        g.draw = () => {
          g.clear();
          const right = g.cols - 1;
          const bottom = g.rows - 1;
          const gold = g.color('#c9a227');
          g.line(0, 0, right, 0, '=', gold);
          // add the bottom, left and right edges here

          g.text(2, 2, 'the play begins', g.color('yellow'));
        };
      `),
      solution: T1_S2,
      check: (p) => {
        const { cols, rows } = p.g;
        for (let x = 0; x < cols; x++) {
          if (p.glyph(x, rows - 1) === ' ') return 'The bottom edge has a gap at column ' + x + '.';
        }
        for (let y = 0; y < rows; y++) {
          if (p.glyph(0, y) === ' ') return 'The left edge has a gap at row ' + y + '.';
          if (p.glyph(cols - 1, y) === ' ') return 'The right edge has a gap at row ' + y + '.';
        }
        return true;
      },
    },
    {
      title: 'Paint every letter',
      body: `
\`g.char(x, y, glyph, color)\` sets one cell. The loop in the starter writes the title one letter at a time, all in the same yellow.

Give each letter its own color with \`g.hsl(hue, saturation, lightness)\`. Each argument runs from 0 to 1, and hue goes once around the color wheel, so \`i / title.length\` spreads the letters over a rainbow.

Then try adding \`g.time\` (seconds since the sketch started) to the hue and watch it move.`,
      goal: 'Color the title so the stage shows at least 6 different colors.',
      starter: code(`
        g.draw = () => {
          g.clear();
          const right = g.cols - 1;
          const bottom = g.rows - 1;
          const gold = g.color('#c9a227');
          g.line(0, 0, right, 0, '=', gold);
          g.line(0, bottom, right, bottom, '=', gold);
          g.line(0, 0, 0, bottom, '|', gold);
          g.line(right, 0, right, bottom, '|', gold);

          const title = 'the play begins';
          for (let i = 0; i < title.length; i++) {
            g.char(2 + i, 2, title[i], g.color('yellow'));
          }
        };
      `),
      solution: T1_S3,
      check: (p) => p.colors() >= 6 || 'Only ' + p.colors() + ' colors on stage so far. Try g.hsl(i / title.length, 0.8, 0.65).',
    },
    {
      title: 'A banner for the act',
      body: `
Big lettering is made of glyphs too. \`g.banner(x, y, words, color)\` draws text in a 3 by 5 block font, five rows tall, out of \`#\` characters.

Put a banner that says \`ACT I\` in the middle of the stage. It is about 4 columns per letter, so \`x\` near 18 and \`y\` near 12 sit roughly in the centre.

That is a whole title card: text, lines, color and a banner. Every game on this site draws its screens with these same calls.`,
      goal: 'Add a big banner with g.banner(...).',
      starter: T1_S3.replace('  }\n};', '  }\n\n  // a big banner here\n};'),
      solution: T1_S4,
      check: (p) => {
        if (p.calls('banner') === 0) return 'Call g.banner(x, y, \'ACT I\', color) in draw.';
        return p.count('#') >= 20 || 'The banner is off the stage: move it nearer the middle.';
      },
    },
  ],
  next: [
    { label: 'An actor is waiting in the wings for their marks.', to: 'enter-stage-left' },
    { label: 'The backdrop is still blank. Paint a sky.', to: 'depth-of-field' },
  ],
};

// ---------------------------------------------------------------- 2. Enter, stage left

const T2_S1 = code(`
  let x = 2;
  const y = 15;

  // update runs 60 times a second; dt is the time since the last one (1/60 s)
  g.update = (dt) => {
    x += 12 * dt; // 12 columns per second
    if (x >= g.cols) x = 0;
  };

  g.draw = () => {
    g.clear();
    g.char(x, y, '@', g.color('yellow'));
  };
`);

const T2_S2 = code(`
  let x = 30;
  let y = 15;
  const speed = 20;

  g.update = (dt) => {
    if (g.down('right')) x += speed * dt;
    if (g.down('left')) x -= speed * dt;
    // cells are twice as tall as wide, so move half as many rows
    if (g.down('down')) y += (speed / 2) * dt;
    if (g.down('up')) y -= (speed / 2) * dt;
  };

  g.draw = () => {
    g.clear();
    g.char(x, y, '@', g.color('yellow'));
  };
`);

const T2_S3 = code(`
  let x = 30;
  let y = 15;
  const speed = 20;

  g.update = (dt) => {
    if (g.down('right')) x += speed * dt;
    if (g.down('left')) x -= speed * dt;
    if (g.down('down')) y += (speed / 2) * dt;
    if (g.down('up')) y -= (speed / 2) * dt;
    // keep the actor on the stage
    x = Math.max(0, Math.min(g.cols - 1, x));
    y = Math.max(0, Math.min(g.rows - 1, y));
  };

  g.draw = () => {
    g.clear();
    g.char(x, y, '@', g.color('yellow'));
  };
`);

const T2_S4 = code(`
  let x = 30;
  let y = 15;
  const speed = 20;
  const marks = [];

  g.update = (dt) => {
    if (g.down('right')) x += speed * dt;
    if (g.down('left')) x -= speed * dt;
    if (g.down('down')) y += (speed / 2) * dt;
    if (g.down('up')) y -= (speed / 2) * dt;
    x = Math.max(0, Math.min(g.cols - 1, x));
    y = Math.max(0, Math.min(g.rows - 1, y));
    // pressed is true for one update only, the moment the key goes down
    if (g.pressed('fire')) {
      marks.push({ x: Math.floor(x), y: Math.floor(y) });
      g.beep({ freq: 660, duration: 0.05 });
    }
  };

  g.draw = () => {
    g.clear();
    for (const m of marks) g.char(m.x, m.y, '*', g.color('#c9a227'));
    g.char(x, y, '@', g.color('yellow'));
    g.text(1, g.rows - 1, 'marks: ' + marks.length, g.color('gray'));
  };
`);

const moves = (p: Parameters<Check>[0], action: string, axis: 'x' | 'y', sign: 1 | -1): true | string => {
  const a = at(p, '@');
  if (!a) return 'The @ is not on the stage.';
  p.hold(action, 20);
  const b = at(p, '@');
  if (!b) return 'The @ left the stage when ' + action + ' was held.';
  return (b[axis] - a[axis]) * sign > 0 || 'Holding ' + action + ' does not move the @ ' + action + '.';
};

const enterStageLeft: Tutorial = {
  id: 'enter-stage-left',
  title: 'Enter, stage left',
  blurb: 'The game loop: update and draw, moving with dt, reading keys, keeping things on screen, one-press actions.',
  topics: ['g.update', 'dt', 'g.down', 'g.pressed', 'clamping'],
  minutes: 10,
  scene: 'Rehearsal. An actor, @, waits in the wings for blocking: where to walk, where to stop, where to leave a prop.',
  steps: [
    {
      title: 'Walk on by itself',
      body: `
Games split each frame into two jobs. \`g.update(dt)\` changes the world: it runs a fixed 60 times a second, and \`dt\` is the time each step covers (1/60 of a second). \`g.draw()\` shows the world as it is now.

Keep positions as decimals and move them by *speed times dt*. Then a speed of 12 means 12 columns per second however fast the computer is. Drawing rounds down to a cell for you.

Fill in \`update\` so the @ walks right, and wraps back to column 0 when it walks off the right edge.`,
      goal: 'Make the @ walk to the right on its own.',
      starter: code(`
        let x = 2;
        const y = 15;

        // update runs 60 times a second; dt is the time since the last one (1/60 s)
        g.update = (dt) => {
          // move x here: x += speed * dt
        };

        g.draw = () => {
          g.clear();
          g.char(x, y, '@', g.color('yellow'));
        };
      `),
      solution: T2_S1,
      check: (p) => {
        const a = at(p, '@');
        p.step(60);
        const b = at(p, '@');
        if (!a || !b) return 'The @ is not on the stage.';
        return b.x !== a.x || 'The @ has not moved after a second.';
      },
    },
    {
      title: 'Take direction',
      body: `
Games ask about *actions*, not keys. \`g.down('left')\` is true while a key bound to left is held: the arrow keys or WASD. The others are \`'right'\`, \`'up'\`, \`'down'\`, \`'fire'\` (space) and \`'pause'\` (Esc).

Right and left are there. Add up and down. Notice the starter moves half as many rows as columns: a cell is about twice as tall as it is wide, so this keeps the speed looking even.

Click the stage to give it the keyboard, then walk the @ around. Click back in the code to type.`,
      goal: 'Arrow keys move the @ in all four directions.',
      starter: code(`
        let x = 30;
        let y = 15;
        const speed = 20;

        g.update = (dt) => {
          if (g.down('right')) x += speed * dt;
          if (g.down('left')) x -= speed * dt;
          // add up and down here: move (speed / 2) * dt rows
        };

        g.draw = () => {
          g.clear();
          g.char(x, y, '@', g.color('yellow'));
        };
      `),
      solution: T2_S2,
      check: (p) => {
        for (const [a, axis, s] of [['right', 'x', 1], ['left', 'x', -1], ['down', 'y', 1], ['up', 'y', -1]] as const) {
          const r = moves(p, a, axis, s);
          if (r !== true) return r;
        }
        return true;
      },
    },
    {
      title: 'Hit your mark',
      body: `
Hold left for a while: the @ walks right off the stage and is gone. Nothing stops it.

Clamp the position after moving: \`Math.max(0, Math.min(g.cols - 1, x))\` keeps \`x\` between the first and last column. Do the same for \`y\` with \`g.rows\`.

Clamping is the simplest kind of collision. Wickrun and Orbkeep use the same idea, against walls instead of the edges.`,
      goal: 'The @ can never leave the stage.',
      starter: T2_S2.replace("  if (g.down('up')) y -= (speed / 2) * dt;\n", "  if (g.down('up')) y -= (speed / 2) * dt;\n  // keep x and y on the stage here\n"),
      solution: T2_S3,
      check: (p) => {
        for (const a of ['left', 'up', 'right', 'down']) {
          p.hold(a, 300);
          if (!at(p, '@')) return 'Holding ' + a + ' walks the @ off the stage.';
        }
        return true;
      },
    },
    {
      title: 'Leave a mark',
      body: `
\`g.down\` is true every update while a key is held. \`g.pressed('fire')\` is true only once, in the update when the key goes down. Use pressed for things that should happen once per press: jump, shoot, open a door.

When space is pressed, push the @'s cell onto \`marks\`, and draw every mark as a \`*\`. The starter already draws them.

Then try swapping \`pressed\` for \`down\` and hold space while walking: the difference is the whole lesson.`,
      goal: 'Each press of space leaves one * where the @ stands.',
      starter: code(`
        let x = 30;
        let y = 15;
        const speed = 20;
        const marks = [];

        g.update = (dt) => {
          if (g.down('right')) x += speed * dt;
          if (g.down('left')) x -= speed * dt;
          if (g.down('down')) y += (speed / 2) * dt;
          if (g.down('up')) y -= (speed / 2) * dt;
          x = Math.max(0, Math.min(g.cols - 1, x));
          y = Math.max(0, Math.min(g.rows - 1, y));
          // when fire is pressed, add { x: Math.floor(x), y: Math.floor(y) } to marks
        };

        g.draw = () => {
          g.clear();
          for (const m of marks) g.char(m.x, m.y, '*', g.color('#c9a227'));
          g.char(x, y, '@', g.color('yellow'));
          g.text(1, g.rows - 1, 'marks: ' + marks.length, g.color('gray'));
        };
      `),
      solution: T2_S4,
      check: (p) => {
        // The @ stands on its newest mark, so step away before counting.
        p.tap('fire');
        p.hold('right', 20);
        p.tap('fire');
        p.hold('down', 20);
        if (p.count('*') < 2) return 'Two presses of space should leave two * marks.';
        p.hold('fire', 30);
        p.hold('left', 20);
        return p.count('*') === 3 || 'Holding space left ' + (p.count('*') - 2) + ' marks: use g.pressed so one press leaves one mark.';
      },
    },
  ],
  next: [
    { label: 'The crowd is restless between acts. Give them a game.', to: 'rally' },
    { label: 'The next scene is set in the dark. Light it.', to: 'lamplight' },
  ],
};

// ---------------------------------------------------------------- 3. Rally

const T3_S1 = code(`
  const ball = { x: 10, y: 5, vx: 18, vy: 9 };

  g.update = (dt) => {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    // bounce: flip the velocity when the ball reaches an edge
    if (ball.x < 0 || ball.x >= g.cols) ball.vx = -ball.vx;
    if (ball.y < 0 || ball.y >= g.rows) ball.vy = -ball.vy;
    ball.x = Math.max(0, Math.min(g.cols - 0.01, ball.x));
    ball.y = Math.max(0, Math.min(g.rows - 0.01, ball.y));
  };

  g.draw = () => {
    g.clear();
    g.char(ball.x, ball.y, 'O', g.color('white'));
  };
`);

const T3_S2 = code(`
  const ball = { x: 10, y: 5, vx: 18, vy: 9 };
  const paddle = { x: 28, w: 9 };
  const row = g.rows - 2;

  g.update = (dt) => {
    if (g.down('left')) paddle.x -= 40 * dt;
    if (g.down('right')) paddle.x += 40 * dt;
    paddle.x = Math.max(0, Math.min(g.cols - paddle.w, paddle.x));

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.x < 0 || ball.x >= g.cols) ball.vx = -ball.vx;
    if (ball.y < 0 || ball.y >= g.rows) ball.vy = -ball.vy;
    ball.x = Math.max(0, Math.min(g.cols - 0.01, ball.x));
    ball.y = Math.max(0, Math.min(g.rows - 0.01, ball.y));
  };

  g.draw = () => {
    g.clear();
    g.text(paddle.x, row, '='.repeat(paddle.w), g.color('#c9a227'));
    g.char(ball.x, ball.y, 'O', g.color('white'));
  };
`);

const T3_S3 = code(`
  const ball = { x: 10, y: 5, vx: 18, vy: 9 };
  const paddle = { x: 28, w: 9 };
  const row = g.rows - 2;
  let hits = 0;
  let misses = 0;

  g.update = (dt) => {
    if (g.down('left')) paddle.x -= 40 * dt;
    if (g.down('right')) paddle.x += 40 * dt;
    paddle.x = Math.max(0, Math.min(g.cols - paddle.w, paddle.x));

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.x < 0 || ball.x >= g.cols) ball.vx = -ball.vx;
    if (ball.y < 0) ball.vy = -ball.vy;
    ball.x = Math.max(0, Math.min(g.cols - 0.01, ball.x));
    ball.y = Math.max(0, ball.y);

    // falling onto the paddle's row, over the paddle: hit
    const over = ball.x >= paddle.x && ball.x < paddle.x + paddle.w;
    if (ball.vy > 0 && ball.y >= row && ball.y < row + 1 && over) {
      ball.vy = -ball.vy;
      ball.y = row - 0.01;
      hits++;
    }
    // past the bottom: miss, and serve again from the top
    if (ball.y >= g.rows) {
      misses++;
      ball.x = g.random.range(10, 50);
      ball.y = 2;
    }
  };

  g.draw = () => {
    g.clear();
    g.text(1, 0, 'hits ' + hits + '   misses ' + misses, g.color('gray'));
    g.text(paddle.x, row, '='.repeat(paddle.w), g.color('#c9a227'));
    g.char(ball.x, ball.y, 'O', g.color('white'));
  };
`);

const T3_S4 = code(`
  const ball = { x: 10, y: 5, vx: 18, vy: 9 };
  const paddle = { x: 28, w: 9 };
  const row = g.rows - 2;
  let hits = 0;
  let misses = 0;
  const sparks = new Debris();
  const fade = [g.color('white'), g.color('yellow'), g.color('#c9a227'), g.color('gray')];

  g.update = (dt) => {
    if (g.down('left')) paddle.x -= 40 * dt;
    if (g.down('right')) paddle.x += 40 * dt;
    paddle.x = Math.max(0, Math.min(g.cols - paddle.w, paddle.x));

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.x < 0 || ball.x >= g.cols) {
      ball.vx = -ball.vx;
      g.beep({ freq: 330, duration: 0.04 });
    }
    if (ball.y < 0) {
      ball.vy = -ball.vy;
      g.beep({ freq: 330, duration: 0.04 });
    }
    ball.x = Math.max(0, Math.min(g.cols - 0.01, ball.x));
    ball.y = Math.max(0, ball.y);

    const over = ball.x >= paddle.x && ball.x < paddle.x + paddle.w;
    if (ball.vy > 0 && ball.y >= row && ball.y < row + 1 && over) {
      ball.vy = -ball.vy * 1.05; // a little faster every hit
      ball.y = row - 0.01;
      hits++;
      g.beep({ freq: 520 + hits * 20, duration: 0.06 });
      sparks.burst(ball.x, ball.y, g.random, { count: 10, speed: 16 });
    }
    if (ball.y >= g.rows) {
      misses++;
      ball.x = g.random.range(10, 50);
      ball.y = 2;
      ball.vy = 9;
      g.beep({ freq: 120, duration: 0.25, wave: 'sawtooth' });
    }
    sparks.step(dt);
  };

  g.draw = () => {
    g.clear();
    g.text(1, 0, 'hits ' + hits + '   misses ' + misses, g.color('gray'));
    sparks.draw(g.buffer, fade);
    g.text(paddle.x, row, '='.repeat(paddle.w), g.color('#c9a227'));
    g.char(ball.x, ball.y, 'O', g.color('white'));
  };
`);

const rally: Tutorial = {
  id: 'rally',
  title: 'Rally',
  blurb: 'A complete small game: velocity and bouncing, a paddle, hits and misses, then sound and sparks for feel.',
  topics: ['velocity', 'collision', 'score', 'g.beep', 'Debris'],
  minutes: 10,
  scene: 'Between acts the crowd gets restless. The director points at the curtain: "Put a game on it. Something quick."',
  steps: [
    {
      title: 'A ball that bounces',
      body: `
A moving thing is a position plus a velocity. Each update adds \`velocity * dt\` to the position, so \`vx: 18\` crosses 18 columns a second.

Right now the ball flies off the stage. Make it bounce: when \`ball.x\` goes below 0 or reaches \`g.cols\`, flip the sign of \`vx\`. Do the same for \`y\`, \`vy\` and \`g.rows\`.

Then pull it back inside the edge, so it cannot get stuck flipping back and forth outside.`,
      goal: 'Keep the ball O bouncing around inside the stage.',
      starter: code(`
        const ball = { x: 10, y: 5, vx: 18, vy: 9 };

        g.update = (dt) => {
          ball.x += ball.vx * dt;
          ball.y += ball.vy * dt;
          // bounce off the four edges here
        };

        g.draw = () => {
          g.clear();
          g.char(ball.x, ball.y, 'O', g.color('white'));
        };
      `),
      solution: T3_S1,
      check: (p) => {
        p.step(600);
        return !!at(p, 'O') || 'After ten seconds the ball is off the stage.';
      },
    },
    {
      title: 'A paddle',
      body: `
The player needs something to do. Add a paddle on the second-last row: a run of \`=\` that left and right move.

The starter has the paddle's data, and \`'='.repeat(paddle.w)\` makes its glyphs. Draw it with \`g.text(paddle.x, row, ...)\`, move it with \`g.down\`, and clamp it so its whole width stays on the stage.`,
      goal: 'Add a paddle of = on the bottom that left and right move.',
      starter: T3_S1.replace('const ball = { x: 10, y: 5, vx: 18, vy: 9 };\n', 'const ball = { x: 10, y: 5, vx: 18, vy: 9 };\nconst paddle = { x: 28, w: 9 };\nconst row = g.rows - 2;\n')
        .replace("g.update = (dt) => {\n", "g.update = (dt) => {\n  // move and clamp the paddle here\n\n")
        .replace("g.char(ball.x", "// draw the paddle here\n  g.char(ball.x"),
      solution: T3_S2,
      check: (p) => {
        const a = at(p, '=');
        if (!a) return 'There is no paddle of = on the stage.';
        p.hold('right', 20);
        const b = at(p, '=');
        if (!b || b.x <= a.x) return 'Holding right does not move the paddle.';
        p.hold('left', 400);
        const c = at(p, '=');
        return (!!c && c.x === 0) || 'Hold left a while: the paddle should stop at the left edge.';
      },
    },
    {
      title: 'Hit or miss',
      body: `
Now make it a game. Take away the bounce off the bottom edge. Instead:

- if the ball is falling (\`vy > 0\`), reaches the paddle's row, and is over the paddle, bounce it up and count a **hit**;
- if it falls past the bottom, count a **miss** and serve it again from the top.

Show both counts on row 0 with \`g.text\`. The check plays without touching the keys, so it expects some misses.`,
      goal: 'The paddle returns the ball; a ball that falls past counts as a miss.',
      starter: T3_S2.replace('const row = g.rows - 2;\n', 'const row = g.rows - 2;\nlet hits = 0;\nlet misses = 0;\n')
        .replace('ball.y = Math.max(0, Math.min(g.rows - 0.01, ball.y));\n', 'ball.y = Math.max(0, Math.min(g.rows - 0.01, ball.y));\n  // hit: falling onto the paddle; miss: past the bottom\n')
        .replace('g.clear();\n', "g.clear();\n  // show 'hits ' + hits + '   misses ' + misses on row 0\n"),
      solution: T3_S3,
      check: (p) => {
        p.step(1500);
        const m = /misses\s+(\d+)/i.exec(p.screen());
        if (!m) return 'Show "misses" and a count on the stage.';
        if (Number(m[1]) < 1) return 'Twenty-five seconds with no one playing, and no misses: the ball still bounces off the bottom.';
        return !!at(p, 'O') || 'After a miss the ball should be served again.';
      },
    },
    {
      title: 'Make it feel good',
      body: `
The rules are done, but it feels flat. Game feel is mostly feedback: every event should be seen and heard.

- \`g.beep({ freq: 330, duration: 0.04 })\` on every wall bounce, a higher one on a hit, a low \`wave: 'sawtooth'\` buzz on a miss. Sound starts after your first key press or click on the stage.
- \`sparks.burst(x, y, g.random, { count: 10 })\` sprays glyphs on a hit; \`sparks.step(dt)\` and \`sparks.draw(g.buffer, fade)\` are already wired in.
- multiply \`vy\` by 1.05 on each hit so a long rally gets tense.

Play it with and without the juice. Same rules, a different game.`,
      goal: 'Play a sound when the ball bounces off a wall.',
      starter: T3_S3.replace('let misses = 0;\n', "let misses = 0;\nconst sparks = new Debris();\nconst fade = [g.color('white'), g.color('yellow'), g.color('#c9a227'), g.color('gray')];\n")
        .replace('    misses++;\n', '    misses++;\n    // a low buzz here\n')
        .replace('    hits++;\n', '    hits++;\n    // a beep and a burst of sparks here\n')
        .replace('  // past the bottom', '  sparks.step(dt);\n  // past the bottom')
        .replace("  g.text(paddle.x", '  sparks.draw(g.buffer, fade);\n  g.text(paddle.x'),
      solution: T3_S4,
      check: (p) => {
        p.step(600);
        return p.calls('beep') >= 2 || 'No sound yet: call g.beep(...) when the ball bounces off a wall.';
      },
    },
  ],
  next: [
    { label: 'The second act is set among the stars.', to: 'depth-of-field' },
    { label: 'It is nearly opening night. Put the show together.', to: 'curtain-call' },
  ],
};

// ---------------------------------------------------------------- 4. Depth of field

const STARS = code(`
  // 300 stars in a box in front of the camera: x and y from -1 to 1, z (distance) from 0 to 1
  const stars = [];
  for (let i = 0; i < 300; i++) {
    stars.push({ x: g.random.range(-1, 1), y: g.random.range(-1, 1), z: g.random.range(0.05, 1) });
  }
  const cx = g.cols / 2;
  const cy = g.rows / 2;
  const sx = g.cols * 0.5;
  const sy = g.cols * 0.25; // cells are twice as tall as wide
`);

const T4_S1 = `${STARS}
g.draw = () => {
  g.clear();
  for (const s of stars) {
    // perspective: divide by distance, so far things crowd toward the middle
    const px = cx + (s.x / s.z) * sx;
    const py = cy + (s.y / s.z) * sy;
    g.char(px, py, '.', g.color('white'));
  }
};
`;

const T4_S2 = `${STARS}let speed = 0.25;

g.update = (dt) => {
  if (g.down('up')) speed = Math.min(1.5, speed + dt);
  if (g.down('down')) speed = Math.max(0.02, speed - dt);
  for (const s of stars) {
    s.z -= speed * dt;
    if (s.z <= 0.02) {
      // flew past the camera: start again far away
      s.x = g.random.range(-1, 1);
      s.y = g.random.range(-1, 1);
      s.z = 1;
    }
  }
};

g.draw = () => {
  g.clear();
  for (const s of stars) {
    const px = cx + (s.x / s.z) * sx;
    const py = cy + (s.y / s.z) * sy;
    g.char(px, py, '.', g.color('white'));
  }
};
`;

const T4_S3 = T4_S2.replace(
  "    g.char(px, py, '.', g.color('white'));\n",
  "    const near = 1 - s.z; // 0 far away, 1 right in front\n    g.char(px, py, ramps.standard.at(0.3 + near * 0.7), g.hsl(0.6, 0.3 * s.z, 0.3 + near * 0.7));\n",
);

const T4_S4 = T4_S3.replace('let speed = 0.25;\n', "let speed = 0.25;\nconst moon = { x: 0.15, y: -0.1, z: 0.6, r: 0.25 };\n")
  .replace(
    "    g.char(px, py, ramps.standard.at(0.3 + near * 0.7), g.hsl(0.6, 0.3 * s.z, 0.3 + near * 0.7));\n  }\n",
    "    g.buffer.setDepth(px, py, s.z, ramps.standard.at(0.3 + near * 0.7), g.hsl(0.6, 0.3 * s.z, 0.3 + near * 0.7));\n  }\n  // the moon: a disc at depth moon.z. Stars nearer than it draw over it; farther ones hide.\n  const mx = Math.round(cx + (moon.x / moon.z) * sx);\n  const my = Math.round(cy + (moon.y / moon.z) * sy);\n  const r = (moon.r / moon.z) * sx;\n  // whole cells around the centre; rows count double because cells are tall\n  for (let y = Math.ceil(-r / 2); y <= r / 2; y++) {\n    for (let x = Math.ceil(-r); x <= r; x++) {\n      const d = Math.hypot(x, y * 2) / r;\n      if (d <= 1) g.buffer.setDepth(mx + x, my + y, moon.z, ramps.standard.at(1 - d * 0.6), g.color('#e8dcb5'));\n    }\n  }\n",
  );

const depthOfField: Tutorial = {
  id: 'depth-of-field',
  title: 'Depth of field',
  blurb: '3D on a text grid: perspective projection, flying through a starfield, brightness by distance and a depth buffer.',
  topics: ['projection', '3D', 'ramps', 'depth buffer'],
  minutes: 10,
  scene: 'The second act is set in deep space, and there is no money for a painted backdrop. You will build the sky out of arithmetic.',
  steps: [
    {
      title: 'Points in space',
      body: `
Each star has a position in 3D: \`x\` and \`y\` across, and \`z\`, its distance from the camera.

Perspective is one division. Far things crowd toward the middle of the view, so a star's screen position is the centre plus \`x / z\` (and \`y / z\`), scaled to the stage: \`cx + (s.x / s.z) * sx\`. The vertical scale \`sy\` is half of \`sx\` because cells are tall.

Draw each star as a \`.\` at its projected cell. Cells off the stage are simply skipped.`,
      goal: 'Project the stars onto the stage: at least 40 visible.',
      starter: `${STARS}
g.draw = () => {
  g.clear();
  for (const s of stars) {
    // work out px and py, then g.char(px, py, '.', g.color('white'))
  }
};
`,
      solution: T4_S1,
      check: (p) => p.count('.') >= 40 || 'Only ' + p.count('.') + ' stars on the stage. Project each with cx + (s.x / s.z) * sx.',
    },
    {
      title: 'Fly',
      body: `
To fly forward, every star gets nearer: subtract \`speed * dt\` from each \`z\` in update. The division does the rest, and stars stream out from the centre.

When a star's \`z\` gets close to 0 it has passed the camera. Send it back to \`z = 1\` at a new random \`x\` and \`y\`, so the sky never runs out.

\`speed\` and the up/down keys are in the starter.`,
      goal: 'Fly through the stars, forever.',
      starter: T4_S1.replace('g.draw = () => {', "let speed = 0.25;\n\ng.update = (dt) => {\n  if (g.down('up')) speed = Math.min(1.5, speed + dt);\n  if (g.down('down')) speed = Math.max(0.02, speed - dt);\n  // bring every star nearer, and recycle the ones that pass the camera\n};\n\ng.draw = () => {"),
      solution: T4_S2,
      check: (p) => {
        const a = p.screen();
        p.step(30);
        if (p.screen() === a) return 'The sky is standing still. Move each star nearer in update.';
        p.step(1200);
        return p.count('.') >= 40 || 'After twenty seconds the sky has emptied: recycle stars that pass the camera.';
      },
    },
    {
      title: 'Brightness by distance',
      body: `
Every star is the same dot, so there is no sense of depth. Near stars should be bigger and brighter.

A **glyph ramp** lists glyphs from least ink to most. \`ramps.standard\` is \`' .:-=+*#%@'\`, and \`ramps.standard.at(v)\` picks one for a brightness \`v\` from 0 to 1. Use \`1 - s.z\` as nearness and pick the glyph and the lightness from it.

This one trick, brightness to glyph, is how every shaded thing in Natyalipi is drawn: the lit cube, the torch cellar, Orbkeep's walls.`,
      goal: 'Near stars use bolder glyphs: at least 4 different glyphs in the sky.',
      starter: T4_S2,
      solution: T4_S3,
      check: (p) => {
        p.step(30);
        return p.glyphs().size >= 4 || 'All stars look alike. Pick the glyph with ramps.standard.at(...).';
      },
    },
    {
      title: 'Near covers far',
      body: `
Add a moon. It sits at a depth too: stars farther away should hide behind it, and stars nearer should pass in front.

The grid keeps a **depth buffer**, a distance for every cell. \`g.buffer.setDepth(x, y, z, glyph, color)\` only draws when \`z\` is nearer than what the cell holds, so the order you draw in stops mattering.

The moon's code is in the starter. Switch the stars from \`g.char\` to \`g.buffer.setDepth\` with their \`z\`, then do the same for the moon's disc.`,
      goal: 'Draw the stars and the moon with g.buffer.setDepth.',
      starter: T4_S4.replace(
        "    g.buffer.setDepth(px, py, s.z, ramps.standard.at(0.3 + near * 0.7), g.hsl(0.6, 0.3 * s.z, 0.3 + near * 0.7));\n",
        "    g.char(px, py, ramps.standard.at(0.3 + near * 0.7), g.hsl(0.6, 0.3 * s.z, 0.3 + near * 0.7));\n",
      ).replace(
        "if (d <= 1) g.buffer.setDepth(mx + x, my + y, moon.z, ramps.standard.at(1 - d * 0.6), g.color('#e8dcb5'));",
        "if (d <= 1) g.char(mx + x, my + y, ramps.standard.at(1 - d * 0.6), g.color('#e8dcb5'));",
      ),
      solution: T4_S4,
      check: (p) => {
        p.step(30);
        const before = p.calls('setDepth');
        p.step(1);
        const per = p.calls('setDepth') - before;
        if (per < 100) return 'Draw the stars and the moon with g.buffer.setDepth(x, y, z, glyph, color).';
        return p.count('@') + p.count('%') >= 4 || 'The moon is missing.';
      },
    },
  ],
  next: [
    { label: 'Down here on earth, the ghost scene needs lamps.', to: 'lamplight' },
    { label: 'It is nearly opening night. Put the show together.', to: 'curtain-call' },
  ],
};

// ---------------------------------------------------------------- 5. Lamplight

const ROOM = code(`
  // the room: an outer wall and twelve pillars
  const wall = (x, y) =>
    x <= 0 || y <= 0 || x >= g.cols - 1 || y >= g.rows - 1 ||
    (x % 16 === 8 && y % 10 >= 4 && y % 10 <= 6);
`);

const T5_S1 = `${ROOM}
g.draw = () => {
  g.clear();
  for (let y = 0; y < g.rows; y++) {
    for (let x = 0; x < g.cols; x++) {
      if (wall(x, y)) g.char(x, y, '#', g.color('#6b6158'));
      else g.char(x, y, '.', g.color('#3a3a46'));
    }
  }
};
`;

const T5_S2 = `${ROOM}const lm = new LightMap(g.cols, g.rows);
const lamp = { x: 16, y: 15, color: rgb(255, 190, 110), radius: 18 };
const floor = rgb(225, 215, 200);

g.draw = () => {
  lm.clear(rgb(6, 6, 12));
  lm.add(lamp);
  g.clear();
  for (let y = 0; y < g.rows; y++) {
    for (let x = 0; x < g.cols; x++) {
      if (wall(x, y)) g.char(x, y, '#', g.color('#6b6158'));
      // level is how much light reached this cell, 0 to 1
      else g.char(x, y, ramps.standard.at(lm.level(x, y)), lm.tint(floor, x, y));
    }
  }
};
`;

const T5_S3 = T5_S2.replace('  lm.add(lamp);\n', '  lm.add(lamp, wall); // walls block light\n');

const T5_S4 = `${ROOM}const lm = new LightMap(g.cols, g.rows);
const lamp = { x: 16, y: 15, color: rgb(255, 190, 110), radius: 18, flicker: 0.3 };
const floor = rgb(225, 215, 200);

g.update = (dt) => {
  const speed = 16 * dt;
  let nx = lamp.x;
  let ny = lamp.y;
  if (g.down('right')) nx += speed;
  if (g.down('left')) nx -= speed;
  if (g.down('down')) ny += speed / 2;
  if (g.down('up')) ny -= speed / 2;
  // walls stop you: only move where the new cell is free
  if (!wall(Math.floor(nx), Math.floor(lamp.y))) lamp.x = nx;
  if (!wall(Math.floor(lamp.x), Math.floor(ny))) lamp.y = ny;
};

g.draw = () => {
  lm.clear(rgb(6, 6, 12));
  lm.add(lamp, wall, g.time); // time makes the flame flicker
  g.clear();
  for (let y = 0; y < g.rows; y++) {
    for (let x = 0; x < g.cols; x++) {
      const lit = lm.level(x, y);
      if (wall(x, y)) g.char(x, y, '#', lit > 0.05 ? lm.tint(rgb(200, 190, 175), x, y) : g.color('#2a2a33'));
      else g.char(x, y, ramps.standard.at(Math.min(0.85, lit)), lm.tint(floor, x, y));
    }
  }
  g.char(lamp.x, lamp.y, '@', g.color('#fff6dd'));
};
`;

const lamplight: Tutorial = {
  id: 'lamplight',
  title: 'Lamplight',
  blurb: 'Lighting on a grid: a light map, glyphs from brightness, walls that cast shadows and a flickering lantern you carry.',
  topics: ['LightMap', 'shadows', 'ramps', 'tint'],
  minutes: 10,
  scene: 'Act three is a ghost story. The director wants the stage black, lit only by the lantern the actor carries.',
  steps: [
    {
      title: 'The room',
      body: `
A map does not have to be stored. Here \`wall(x, y)\` answers "is there a wall at this cell?" from arithmetic: the outer edge, plus pillars where \`x % 16 === 8\`.

Draw the room: loop over every row \`y\` and every column \`x\`, and draw \`#\` where \`wall(x, y)\` is true, and a dim \`.\` for floor everywhere else.

Two nested loops over the grid is the most common shape in a draw function. 64 by 32 is about two thousand cells; that is nothing for a computer.`,
      goal: 'Draw the walls and pillars as #, the floor as dots.',
      starter: `${ROOM}
g.draw = () => {
  g.clear();
  // loop over every cell: # for walls, a dim . for floor
};
`,
      solution: T5_S1,
      check: (p) => {
        if (p.glyph(0, 0) !== '#' || p.glyph(g2(p).cols - 1, 5) !== '#') return 'Draw the outer wall as #.';
        if (p.glyph(8, 5) !== '#' || p.glyph(40, 25) !== '#') return 'The pillars are missing.';
        return p.glyph(3, 3) === '.' || 'Draw the floor as dots.';
      },
    },
    {
      title: 'One light',
      body: `
A \`LightMap\` keeps how much light reaches every cell. Each frame: \`lm.clear(ambient)\` resets it to a dim ambient color, then \`lm.add(light)\` pours one light in. A light is \`{ x, y, color, radius }\`, already set up as \`lamp\`.

Then, per floor cell, \`lm.level(x, y)\` is its brightness from 0 to 1. Feed it to \`ramps.standard.at(...)\` for the glyph, and \`lm.tint(floor, x, y)\` colors the floor by the light.

Clear and add the light at the top of draw, and use them for the floor.`,
      goal: 'Light the floor: bright near the lamp, black far from it.',
      starter: `${ROOM}const lm = new LightMap(g.cols, g.rows);
const lamp = { x: 16, y: 15, color: rgb(255, 190, 110), radius: 18 };
const floor = rgb(225, 215, 200);

g.draw = () => {
  // clear the light map and add the lamp here
  g.clear();
  for (let y = 0; y < g.rows; y++) {
    for (let x = 0; x < g.cols; x++) {
      if (wall(x, y)) g.char(x, y, '#', g.color('#6b6158'));
      else g.char(x, y, '.', g.color('#3a3a46'));
    }
  }
};
`,
      solution: T5_S2,
      check: (p) => {
        if (p.glyph(60, 28) !== ' ') return 'The far corner should be dark: pick floor glyphs with ramps.standard.at(lm.level(x, y)).';
        if (p.glyph(18, 15) === ' ' || p.glyph(18, 15) === '.') return 'The floor next to the lamp should be bright.';
        return p.glyphs().size >= 5 || 'Pick floor glyphs from the ramp by light level.';
      },
    },
    {
      title: 'Shadows',
      body: `
Light passes straight through the pillars. Look just right of the pillar at column 24: it is lit as brightly as open floor.

\`lm.add(light, opaque)\` takes a second argument: a function that says which cells block light. You already have one. Pass \`wall\`.

Now each cell is lit only if a straight line from the lamp reaches it. The same test, \`reaches\`, is how Shadow caster's sentries decide whether they can see you.`,
      goal: 'Make the pillars cast shadows.',
      starter: T5_S2,
      solution: T5_S3,
      check: (p) => {
        if (p.glyph(16, 10) === ' ') return 'The open floor above the lamp went dark.';
        return p.glyph(26, 15) === ' ' || 'The floor behind the pillar at column 24 is still lit. Pass wall to lm.add.';
      },
    },
    {
      title: 'Carry the lantern',
      body: `
Last, hand the lamp to the actor. In update, move \`lamp.x\` and \`lamp.y\` with the arrow keys, but only into cells that are not walls. Checking x and y separately lets you slide along a wall instead of sticking to it.

Draw an \`@\` at the lamp, and give the lamp \`flicker: 0.3\` with \`lm.add(lamp, wall, g.time)\` so the flame breathes.

Walk behind a pillar and watch the shadows swing. That is the whole Torch cellar demo, give or take a few torches.`,
      goal: 'The arrow keys carry the lantern @, and the light goes with it.',
      starter: T5_S3.replace('const floor', "// move the lamp with the arrow keys in g.update, and draw '@' at it\nconst floor"),
      solution: T5_S4,
      check: (p) => {
        const a = at(p, '@');
        if (!a) return 'Draw an @ at the lamp.';
        p.hold('down', 30);
        const b = at(p, '@');
        if (!b || b.y <= a.y) return 'Holding down does not move the lantern.';
        return (p.glyph(b.x, b.y + 2) !== ' ' && p.glyph(b.x, b.y - 8) === ' ') || 'The light should move with the lantern.';
      },
    },
  ],
  next: [
    { label: 'It is nearly opening night. Put the show together.', to: 'curtain-call' },
    { label: 'Lighting is done; the crowd wants a game.', to: 'rally' },
  ],
};

/** The sketch behind a probe, for its size. */
function g2(p: Parameters<Check>[0]) {
  return p.g;
}

// ---------------------------------------------------------------- 6. Curtain call

const BOUQUETS = code(`
  // the audience throws bouquets (*); catch them in the basket
  const basket = { x: 28 };
  const row = g.rows - 3;
  let flowers = [];
  let caught = 0;

  function playUpdate(dt) {
    if (g.down('left')) basket.x -= 40 * dt;
    if (g.down('right')) basket.x += 40 * dt;
    basket.x = Math.max(0, Math.min(g.cols - 3, basket.x));
    if (g.random.next() < dt * 1.5) flowers.push({ x: g.random.range(1, g.cols - 2), y: 1 });
    for (const f of flowers) f.y += 10 * dt;
    const before = flowers.length;
    flowers = flowers.filter((f) => !(Math.floor(f.y) === row && f.x >= basket.x && f.x < basket.x + 3));
    if (flowers.length < before) {
      caught++;
      g.beep({ freq: 880, duration: 0.05 });
    }
    flowers = flowers.filter((f) => f.y < g.rows);
  }

  function playDraw() {
    for (const f of flowers) g.char(f.x, f.y, '*', g.color('#ff8fa3'));
    g.text(basket.x, row, '\\\\_/', g.color('#c9a227'));
    g.text(1, 0, 'bouquets ' + caught, g.color('gray'));
  }
`);

const T6_S1 = `${BOUQUETS}
let state = 'title';

g.update = (dt) => {
  if (state === 'title') {
    if (g.pressed('fire')) state = 'play';
  } else if (state === 'play') {
    playUpdate(dt);
  }
};

g.draw = () => {
  g.clear();
  if (state === 'title') {
    g.banner(14, 8, 'ENCORE', g.color('#f2cc8f'));
    g.text(24, 20, 'press space', g.color('white'));
  } else {
    playDraw();
  }
};
`;

const T6_S2 = `${BOUQUETS}
let state = 'title';
let timeLeft = 0;

function start() {
  state = 'play';
  timeLeft = 20;
  caught = 0;
  flowers = [];
}

g.update = (dt) => {
  if (state === 'title') {
    if (g.pressed('fire')) start();
  } else if (state === 'play') {
    playUpdate(dt);
    timeLeft -= dt;
    if (timeLeft <= 0) {
      state = 'over';
      g.jingle([523, 659, 784, 1047], { step: 0.1 });
    }
  } else if (state === 'over') {
    if (g.pressed('fire')) state = 'title';
  }
};

g.draw = () => {
  g.clear();
  if (state === 'title') {
    g.banner(14, 8, 'ENCORE', g.color('#f2cc8f'));
    g.text(24, 20, 'press space', g.color('white'));
  } else if (state === 'play') {
    playDraw();
    g.text(g.cols - 12, 0, 'time ' + Math.ceil(timeLeft), g.color('gray'));
  } else {
    g.banner(16, 8, 'THE END', g.color('#f2cc8f'));
    g.text(20, 18, caught + ' bouquets caught', g.color('white'));
    g.text(22, 20, 'space: once more', g.color('gray'));
  }
};
`;

const T6_S3 = T6_S2.replace("let state = 'title';\n", "let state = 'title';\nconst pause = new PauseMenu({ cols: g.cols, rows: g.rows, credits: g.credits });\n")
  .replace(
    "g.update = (dt) => {\n  if (state === 'title') {",
    "g.update = (dt) => {\n  if (pause.open) {\n    const action = pause.update(g);\n    if (action === 'restart') start();\n    if (action === 'title') state = 'title';\n    return; // the play stops while the menu is up\n  }\n  if (g.pressed('pause')) return pause.show();\n  if (state === 'title') {",
  )
  .replace("    g.text(22, 20, 'space: once more', g.color('gray'));\n  }\n};", "    g.text(22, 20, 'space: once more', g.color('gray'));\n  }\n  pause.draw(g.buffer);\n};");

const T6_S4 = T6_S3.replace("    g.text(24, 20, 'press space', g.color('white'));\n", "    g.text(24, 20, 'press space', g.color('white'));\n    g.text(24, 22, 'by the troupe', g.color('gray'));\n");

const curtainCall: Tutorial = {
  id: 'curtain-call',
  title: 'Curtain call',
  blurb: 'From toy to finished game: title and game-over screens, a timer, the shared pause menu, and how to publish it.',
  topics: ['game states', 'timers', 'PauseMenu', 'defineGame'],
  minutes: 10,
  scene: 'Opening night. A real show has a curtain that rises, an ending, and a way to hold everything when a phone rings.',
  steps: [
    {
      title: 'A title screen',
      body: `
The starter is a working toy: catch bouquets in the basket. But it starts the instant the page loads and never ends.

Games are a handful of **states**: title, play, game over. Keep the current one in a variable and let update and draw ask it what to do.

Add \`let state = 'title'\`. In the title state, draw a banner and "press space", and switch to \`'play'\` when \`g.pressed('fire')\`. In the play state, call the \`playUpdate(dt)\` and \`playDraw()\` that are already written.`,
      goal: 'Open on a title that says "press space"; space starts the play.',
      starter: `${BOUQUETS}
g.update = (dt) => {
  playUpdate(dt);
};

g.draw = () => {
  g.clear();
  playDraw();
};
`,
      solution: T6_S1,
      check: (p) => {
        p.step(5);
        if (!p.has('press space')) return 'Start on a title screen that says "press space".';
        if (at(p, '_')) return 'The basket is out already: draw only the title in the title state.';
        p.tap('fire');
        p.step(5);
        if (p.has('press space')) return 'Pressing space should start the play.';
        return !!at(p, '_') || 'After space, the basket should be on stage.';
      },
    },
    {
      title: 'An ending',
      body: `
Every round should end. Give the play 20 seconds: set \`timeLeft = 20\` when it starts, take \`dt\` off it each update, and when it runs out switch to an \`'over'\` state.

The over screen says THE END and the score; space goes back to the title. Put the round setup (timer, score, flowers) in a \`start()\` function so every round begins clean.

\`g.jingle([523, 659, 784, 1047], { step: 0.1 })\` plays a short tune: a nice way to mark the end.`,
      goal: 'After 20 seconds the round ends on THE END; space returns to the title.',
      starter: T6_S1,
      solution: T6_S2,
      check: (p) => {
        p.tap('fire');
        p.step(60 * 21);
        if (!p.has('caught')) return 'After 20 seconds the round should end on a screen with the score: "3 bouquets caught".';
        p.tap('fire');
        p.step(3);
        return p.has('press space') || 'Space on the end screen should go back to the title.';
      },
    },
    {
      title: 'Intermission',
      body: `
Every game on this site shares one pause menu: Resume, Restart, Sound, Credits, Main menu and Exit. Use it, and your game behaves like the rest.

- make one: \`const pause = new PauseMenu({ cols: g.cols, rows: g.rows, credits: g.credits })\`
- at the top of update: if \`pause.open\`, run \`pause.update(g)\`, act on what it returns (\`'restart'\`, \`'title'\`), and \`return\` so the game stands still
- open it with \`if (g.pressed('pause')) return pause.show()\`
- draw it last: \`pause.draw(g.buffer)\`

Click the stage and press Esc to try it.`,
      goal: 'Esc opens the pause menu, and the game stops behind it.',
      starter: T6_S2,
      solution: T6_S3,
      check: (p) => {
        p.tap('fire');
        p.step(30);
        p.tap('pause');
        p.step(2);
        if (!p.has('resume')) return 'Pressing Esc should open the pause menu.';
        const clock = () => /time\s+(\d+)/.exec(p.screen())?.[1];
        const a = clock();
        p.step(150);
        return clock() === a || 'The clock keeps running behind the menu: return early from update while it is open.';
      },
    },
    {
      title: 'Take it on tour',
      body: `
Sign your work: add a line under "press space" on the title that starts with \`by \`, and your name.

That is a complete game. To take it off this page, the code you wrote here is the body of a setup function, which is exactly what the engine runs:

\`\`\`ts
import { defineGame, PauseMenu, Debris } from 'natyalipi';

export default defineGame((g) => {
  // ...paste your code here...
});
\`\`\`

- **Put it on this site:** copy \`community/letterfall/\` to \`community/<your-id>/\`, paste into \`game.ts\`, fill in \`manifest.json\` (title, blurb, credits), and open a pull request. The [community guide](https://github.com/arnurb/Natyalipi/blob/main/community/README.md) has the steps.
- **Your own page:** \`npm install natyalipi\`, then \`sketch({ cols: 64, rows: 32 }, (g) => { ... })\` mounts it on a canvas.

The [engine docs](./docs.html) cover everything else: physics, particles, 3D, the editor, networking.`,
      goal: 'Put your name on the title screen, on a line starting "by ".',
      starter: T6_S3,
      solution: T6_S4,
      check: (p) => {
        p.step(5);
        return (p.has('by ') && !p.has('by your name')) || 'Add a line on the title, such as "by Ada", under "press space".';
      },
    },
  ],
  next: [
    { label: 'Paint your own levels and sprites in the editor.', to: './editor.html' },
    { label: 'Send your game to the community gallery.', to: './community.html#submit' },
    { label: 'Read how the engine is built.', to: './docs.html' },
  ],
};

export const TUTORIALS: readonly Tutorial[] = [lightsUp, enterStageLeft, rally, depthOfField, lamplight, curtainCall];

export function findTutorial(id: string | null | undefined): Tutorial | undefined {
  return TUTORIALS.find((t) => t.id === id);
}
