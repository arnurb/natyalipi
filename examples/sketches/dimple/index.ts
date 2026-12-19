import { defaultTheme, drawFrame, Menu, PauseMenu, rgb, type Sketch, type SketchSetup, type Song } from '../../../src';
import { C, drawHole, drawSky, fitHole, unproject, type View } from './draw';
import { HOLES } from './holes';
import { WINDING } from './winding';
import { aimAtCup, type GEvent, type GState, type HoleDef, MAX_STROKES, newHole, scoreName, shoot, type Shot, stepHole, TICK } from './rules';

/**
 * Dimple: 3D minigolf on floating ASCII greens. Aim with the arrows or the
 * mouse, hold Space (or the mouse button) to swing the power meter and let
 * go to putt. Orbit the camera with Q/E, tilt it with W/S. Ramps, sand,
 * water, posts and sweepers on two courses of six holes: Classic, and
 * Winding (rooms joined by twisty hallways and levels). The title screen
 * replays each hole's proven round; the pause menu can replay the solver's.
 */

/** The courses: the first six holes, and the winding ones. */
export const COURSES = {
  classic: { name: 'Classic', holes: HOLES },
  winding: { name: 'Winding', holes: WINDING },
} as const;
export type CourseId = keyof typeof COURSES;

export interface DimpleOptions {
  /** Which course (default classic). */
  course?: CourseId;
  /** Start straight into this hole (index), skipping the title. */
  hole?: number;
  /** Called with the state every step, for staging screenshots. */
  onState?: (s: GState, mode: string) => void;
}

export const dimple: SketchSetup = makeDimple();

export function makeDimple(options: DimpleOptions = {}): SketchSetup {
  return (g) => setup(g, options);
}

const bar = (...s: string[]) => s.join(' ');
export const SONG: Song = {
  bpm: 96,
  stems: [
    { name: 'bass', wave: 'triangle', volume: 0.5, level: 0.5, pattern: bar('C2 . . . G1 . . . A1 . . . E1 . . .', 'F1 . . . C2 . . . G1 . . . G1 . B1 .') },
    { name: 'keys', wave: 'square', volume: 0.12, level: 0.45, envelope: 'pluck', pattern: bar('E4 . G4 . C5 . . . B4 . G4 . E4 . . .', 'F4 . A4 . C5 . . . D5 . B4 . G4 . . .') },
  ],
};

/** The default camera: a three-quarter view from behind the tee, a little to the left. */
const YAW = -0.35;
const PITCH = 0.62;

/** Below this fitted scale a hole is too big to show whole: the camera follows the ball. */
const FOLLOW_BELOW = 3.6;
const FOLLOW_SCALE = 4.4;

type Mode = 'attract' | 'courses' | 'play' | 'howto' | 'done' | 'card' | 'holes' | 'replay';

export const HOW_TO_PLAY = [
  'Minigolf on floating greens. Sink the ball in each cup in',
  'as few strokes as you can; par is what a good round takes.',
  '',
  'Hold the putt key and the power meter swings up and down;',
  'let go to strike. The ball banks off walls, rolls back',
  'down ramps, drags in sand and sinks in water. Water, or',
  'rolling off the edge, costs a stroke and puts you back.',
  'Too fast over the cup and the ball lips out.',
  '',
  'Keys',
  '  Left / Right     aim (Shift: fine)',
  '  Space (hold)     swing the meter, let go to putt',
  '  Mouse            point to aim, hold the button to putt',
  '  Q / E            orbit the camera',
  '  W / S            tilt the camera',
  '  Z                zoom in on the ball',
  '  V (hold)         see the whole hole',
  '  R  restart hole     Esc  pause',
];

function setup(g: Sketch, options: DimpleOptions): void {
  let courseId: CourseId = options.course ?? 'classic';
  let holes: readonly HoleDef[] = COURSES[courseId].holes;
  g.input.bind('left', ['ArrowLeft', 'KeyA']);
  g.input.bind('right', ['ArrowRight', 'KeyD']);
  g.input.bind('fine', ['ShiftLeft', 'ShiftRight']);
  g.input.bind('putt', ['Space']);
  g.input.bind('orbitL', ['KeyQ']);
  g.input.bind('orbitR', ['KeyE']);
  g.input.bind('tiltUp', ['KeyW', 'ArrowUp']);
  g.input.bind('tiltDown', ['KeyS', 'ArrowDown']);
  g.input.bind('zoom', ['KeyZ']);
  g.input.bind('overview', ['KeyV']);
  g.input.bind('start', ['Enter']);
  g.input.bind('restart', ['KeyR']);
  g.input.bind('help', ['Slash']);
  g.input.bind('mute', ['KeyM']);
  g.input.bind('pause', ['Escape', 'KeyP']);

  const W = g.cols;
  const H = g.rows;
  const theme = { ...defaultTheme, accent: C.title, hoverBg: rgb(40, 80, 60), border: rgb(150, 210, 170), bg: rgb(16, 36, 30) };
  const pause = new PauseMenu({
    credits: g.credits,
    cols: W,
    rows: H,
    theme,
    restart: false,
    extra: [
      { label: 'Restart hole', action: 'restart', hint: 'R' },
      { label: 'How to play', action: 'howto', hint: '?' },
      { label: 'Holes', action: 'holes' },
      { label: 'Watch the solver', action: 'replay' },
      { label: 'Scorecard', action: 'card' },
    ],
  });
  /** Holes of this course, then a switch to the other course (action -1). */
  const makeHoleMenu = () => {
    const other = courseId === 'classic' ? 'winding' : 'classic';
    return new Menu<number>({
      x: 0,
      y: 0,
      w: 40,
      title: COURSES[courseId].name,
      theme,
      items: [
        ...holes.map((h, i) => ({ label: `${i + 1}  ${h.name}`, action: i, hint: () => `par ${h.par}` })),
        { label: `${COURSES[other].name} course`, action: -1 },
      ],
    }).centerOn(W / 2, H / 2);
  };
  let holeMenu = makeHoleMenu();
  const courseMenu = new Menu<CourseId>({
    x: 0,
    y: 0,
    w: 40,
    title: 'Course',
    theme,
    items: (Object.keys(COURSES) as CourseId[]).map((id) => ({
      label: COURSES[id].name,
      action: id,
      hint: () => `${COURSES[id].holes.length} holes, par ${COURSES[id].holes.reduce((a, h) => a + h.par, 0)}`,
    })),
  }).centerOn(W / 2, H / 2 + 4);

  let mode: Mode = options.hole !== undefined ? 'play' : 'attract';
  let hole = options.hole ?? 0;
  let s = newHole(holes[hole]!);
  let scores: (number | undefined)[] = holes.map(() => undefined);
  let aim = aimAtCup(s);
  let charging = false;
  let charge = 0;
  let power = 0;
  let modeTime = 0;
  let acc = 0;
  let afterHelp: Mode = 'play';
  let zoom = false;
  let yaw = YAW;
  let pitch = PITCH;
  const view: View = { yaw: YAW, pitch: PITCH, scale: 4, pivot: [0, 0, 0] };
  let lastCam: ReturnType<typeof drawHole> | undefined;
  let lastPointer = { x: NaN, y: NaN };
  let message = '';
  let messageTime = 0;
  // Title screen and "watch the solver": replay a hole's solution.
  let demoShots: Shot[] = [];
  let demoTimer = 0;
  /** Simulation ticks the ball has sat ready for the next demo shot. */
  let demoTicks = 0;
  let demoShot = 0;

  const snapView = () => {
    const fit = fitHole(s.course, yaw, pitch, W);
    Object.assign(view, { yaw, pitch, scale: fit.scale, pivot: fit.pivot });
  };

  const load = (i: number) => {
    hole = i;
    s = newHole(holes[i]!);
    aim = aimAtCup(s);
    charging = false;
    power = 0;
    acc = 0;
    modeTime = 0;
    message = '';
    yaw = YAW;
    snapView();
  };

  const switchCourse = (id: CourseId) => {
    courseId = id;
    holes = COURSES[id].holes;
    scores = holes.map(() => undefined);
    holeMenu = makeHoleMenu();
  };

  const startReplay = (i: number) => {
    load(i);
    demoShots = [...holes[i]!.solution];
    demoTimer = 0;
    demoTicks = 0;
    demoShot = 0;
  };

  const startDemo = () => {
    mode = 'attract';
    startReplay(0);
  };

  const play = (i: number) => {
    load(i);
    scores[i] = undefined;
    mode = 'play';
  };

  const say = (text: string) => {
    message = text;
    messageTime = 2.2;
  };

  const sounds = (ev: GEvent[]) => {
    if (mode === 'attract') return;
    for (const e of ev) {
      if (e === 'hit') g.beep({ freq: 880, to: 440, duration: 0.05, volume: 0.25, wave: 'square' });
      else if (e === 'wall') g.beep({ freq: 220, duration: 0.03, volume: 0.15, wave: 'square' });
      else if (e === 'post') g.beep({ freq: 330, duration: 0.04, volume: 0.18, wave: 'triangle' });
      else if (e === 'sweep') g.beep({ freq: 180, to: 260, duration: 0.08, volume: 0.2, wave: 'square' });
      else if (e === 'lip') {
        g.beep({ freq: 600, to: 300, duration: 0.12, volume: 0.15, wave: 'triangle' });
        say('Lipped out: too fast over the cup.');
      } else if (e === 'splash') {
        g.beep({ freq: 400, to: 80, duration: 0.4, volume: 0.2, wave: 'triangle' });
        say('Splash! One stroke penalty.');
      } else if (e === 'out') {
        g.beep({ freq: 300, to: 60, duration: 0.5, volume: 0.2, wave: 'triangle' });
        say('Off the edge! One stroke penalty.');
      } else if (e === 'land') g.beep({ freq: 160, duration: 0.04, volume: 0.15, wave: 'triangle' });
      else if (e === 'sink') g.jingle([523, 659, 784, 1047], { step: 0.07, wave: 'triangle', volume: 0.3 });
    }
  };

  /** Run the rules by real time. */
  const advance = (dt: number, beforeTick?: () => void) => {
    acc += dt;
    let ev: GEvent[] = [];
    while (acc >= TICK - 1e-9) {
      acc -= TICK;
      beforeTick?.();
      ev = ev.concat(stepHole(s));
    }
    return ev;
  };

  /**
   * Play the demo shots on simulation ticks, so a shot leaves exactly
   * `wait` seconds after the ball settles, as the solver timed it (the
   * sweepers depend on it). Holes without sweepers pause a moment to show
   * the aim. Returns true once the replay has ended.
   */
  const driveDemo = (dt: number): boolean => {
    const next = demoShots[0];
    if (s.phase === 'aim' && next) {
      const [deg, p, wait = 0] = next;
      const delay = s.course.spinners.length ? wait : Math.max(wait, 1.2);
      const target = (deg * Math.PI) / 180;
      let d = target - aim;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      aim += d * Math.min(1, dt * 5);
      power = delay > 0 ? p * Math.min(1, (demoTicks * TICK) / delay) : p;
    }
    const ev = advance(dt, () => {
      const shot = demoShots[0];
      if (s.phase !== 'aim' || !shot) return;
      const [deg, p, wait = 0] = shot;
      const delay = s.course.spinners.length ? wait : Math.max(wait, 1.2);
      if (demoTicks >= Math.round(delay / TICK)) {
        aim = (deg * Math.PI) / 180;
        shoot(s, aim, p);
        demoShots.shift();
        demoShot++;
        demoTicks = 0;
        power = 0;
      } else demoTicks++;
    });
    if (mode === 'replay') sounds(ev);
    if (s.phase === 'sunk' || s.phase === 'picked' || (s.phase === 'aim' && !demoShots.length)) {
      demoTimer += dt;
      return demoTimer > 2;
    }
    return false;
  };

  const camControls = (dt: number) => {
    if (g.down('orbitL')) yaw -= dt * 1.6;
    if (g.down('orbitR')) yaw += dt * 1.6;
    if (g.down('tiltUp')) pitch = Math.min(1.45, pitch + dt * 0.9);
    if (g.down('tiltDown')) pitch = Math.max(0.35, pitch - dt * 0.9);
    if (g.pressed('zoom')) zoom = !zoom;
  };
  /** The camera follows the ball on holes too big to show whole (V shows them whole). */
  const following = () => !zoom && !g.down('overview') && fitHole(s.course, view.yaw, view.pitch, W).scale < FOLLOW_BELOW;

  const easeView = (dt: number) => {
    const k = Math.min(1, dt * 6);
    view.yaw += (yaw - view.yaw) * k;
    view.pitch += (pitch - view.pitch) * k;
    const fit = fitHole(s.course, view.yaw, view.pitch, W);
    const b = s.ball;
    const follow = mode !== 'attract' && mode !== 'courses' && following();
    const scale = zoom ? Math.max(fit.scale, 7) : follow ? FOLLOW_SCALE : fit.scale;
    // Following, look a little past the ball so more of the course ahead is on screen.
    const ahead = follow ? 3 : 0;
    const pivot: [number, number, number] = zoom || follow ? [b.x - Math.sin(view.yaw) * ahead, b.y, b.z + Math.cos(view.yaw) * ahead] : fit.pivot;
    view.scale += (scale - view.scale) * k;
    for (let i = 0; i < 3; i++) view.pivot[i] = view.pivot[i]! + (pivot[i]! - view.pivot[i]!) * k;
  };

  const strike = () => {
    if (shoot(s, aim, power)) {
      g.beep({ freq: 880, to: 440, duration: 0.05, volume: 0.25, wave: 'square' });
      charging = false;
    }
  };

  const finishHole = () => {
    scores[hole] = s.strokes;
    mode = 'done';
    modeTime = 0;
  };

  startOrPlay();
  function startOrPlay() {
    if (mode === 'attract') startDemo();
    else load(hole);
  }
  g.music.play(SONG);

  g.update = (dt) => {
    modeTime += dt;
    messageTime -= dt;
    if (g.pressed('mute')) g.sound.muted = !g.sound.muted;
    if (pause.open) {
      const a = pause.update(g);
      if (a === 'restart') play(hole);
      else if (a === 'title') startDemo();
      else if (a === 'howto') {
        afterHelp = mode;
        mode = 'howto';
      } else if (a === 'holes') {
        mode = 'holes';
        holeMenu.index = hole;
      } else if (a === 'replay') {
        startReplay(hole);
        mode = 'replay';
      } else if (a === 'card') {
        afterHelp = mode;
        mode = 'card';
      }
      return;
    }

    if (mode === 'attract') {
      yaw += dt * 0.15;
      easeView(dt);
      if (g.pressed('start') || g.pressed('putt')) {
        mode = 'courses';
        courseMenu.index = courseId === 'classic' ? 0 : 1;
        return;
      }
      if (driveDemo(dt)) {
        // On through this course, then the other one.
        if (hole + 1 >= holes.length) switchCourse(courseId === 'classic' ? 'winding' : 'classic');
        startReplay((hole + 1) % holes.length);
        yaw = view.yaw;
      }
      options.onState?.(s, mode);
      return;
    }
    if (mode === 'courses') {
      yaw += dt * 0.15;
      easeView(dt);
      const pick = courseMenu.update(g);
      if (pick !== undefined) {
        switchCourse(pick);
        pitch = PITCH;
        play(0);
      } else if (g.pressed('pause')) mode = 'attract';
      return;
    }
    if (mode === 'holes') {
      const pick = holeMenu.update(g);
      if (pick === -1) {
        switchCourse(courseId === 'classic' ? 'winding' : 'classic');
        holeMenu.index = 0;
      } else if (pick !== undefined) play(pick);
      else if (g.pressed('pause')) mode = 'play';
      return;
    }
    if (mode === 'replay') {
      camControls(dt);
      easeView(dt);
      if (g.pressed('pause') || g.pressed('start') || g.pressed('restart') || driveDemo(dt)) play(hole);
      options.onState?.(s, mode);
      return;
    }
    if (mode === 'howto' || mode === 'card') {
      if (g.pressed('start') || g.pressed('pause') || g.pressed('help') || g.pointer.pressed) {
        if (mode === 'card' && afterHelp === 'card') startDemo();
        else mode = afterHelp === 'card' ? 'play' : afterHelp;
      }
      return;
    }
    if (g.pressed('pause')) return pause.show();
    if (g.pressed('help')) {
      afterHelp = mode;
      mode = 'howto';
      return;
    }
    camControls(dt);
    easeView(dt);

    if (mode === 'done') {
      advance(dt);
      if (modeTime > 0.6 && (g.pressed('start') || g.pressed('putt') || g.pointer.pressed)) {
        if (hole + 1 < holes.length) play(hole + 1);
        else {
          afterHelp = 'card';
          mode = 'card';
        }
      } else if (g.pressed('restart')) play(hole);
      options.onState?.(s, mode);
      return;
    }

    if (g.pressed('restart')) {
      play(hole);
      return;
    }

    // Aiming: keys turn the aim, the mouse points it at the green.
    if (s.phase === 'aim') {
      const turn = (g.down('fine') ? 0.25 : 1.2) * dt;
      if (g.down('left')) aim += turn;
      if (g.down('right')) aim -= turn;
      const px = g.pointer.x;
      const py = g.pointer.y;
      if (lastCam && Number.isFinite(px) && Number.isFinite(py) && (px !== lastPointer.x || py !== lastPointer.y)) {
        const p = unproject(lastCam, px + 0.5, py + 0.5, s.ball.y);
        if (Math.hypot(p.x - s.ball.x, p.z - s.ball.z) > 0.3) aim = Math.atan2(p.z - s.ball.z, p.x - s.ball.x);
        lastPointer = { x: px, y: py };
      }
      const holding = g.down('putt') || g.pointer.down;
      if (!charging && (g.pressed('putt') || g.pointer.pressed)) {
        charging = true;
        charge = 0;
      }
      if (charging) {
        charge += dt;
        const t = (charge / 1.2) % 2;
        power = t < 1 ? t : 2 - t;
        if (!holding) strike();
      }
    } else {
      charging = false;
    }

    const wasRolling = s.phase === 'roll' || s.phase === 'penalty';
    const ev = advance(dt);
    sounds(ev);
    if (s.phase === 'sunk') {
      finishHole();
      say(scoreName(s.strokes, s.def.par));
    } else if (s.phase === 'picked') {
      s.strokes = MAX_STROKES;
      finishHole();
      say(`Picked up after ${MAX_STROKES} strokes.`);
    } else if (wasRolling && s.phase === 'aim') {
      aim = aimAtCup(s);
      power = 0;
    }
    options.onState?.(s, mode);
  };

  // ---------------------------------------------------------------------------
  // Drawing

  const hud = (y: number) => g.rect(0, y, W, 1, ' ', C.hud, C.hudBg);
  const center = (y: number, text: string, fg = C.hud, bg = C.hudBg) => g.text(Math.floor((W - text.length) / 2), y, text, fg, bg);
  const total = () => scores.reduce<number>((a, v) => a + (v ?? 0), 0);
  const parPlayed = () => holes.reduce((a, h, i) => a + (scores[i] !== undefined ? h.par : 0), 0);
  const relPar = (n: number) => (n === 0 ? 'E' : n > 0 ? `+${n}` : `${n}`);

  const meter = (y: number) => {
    const n = 30;
    const k = Math.round(power * n);
    const label = 'power ';
    const x = 2;
    g.text(x, y, label, C.dim, C.hudBg);
    g.text(x + label.length, y, '[', C.dim, C.hudBg);
    for (let i = 0; i < n; i++) {
      const on = i < k;
      const hot = i >= n * 0.8;
      g.text(x + label.length + 1 + i, y, on ? (hot ? '#' : '=') : '.', on ? (hot ? C.bad : C.meter) : C.dim, C.hudBg);
    }
    g.text(x + label.length + 1 + n, y, ']', C.dim, C.hudBg);
  };

  g.draw = () => {
    g.clear(' ', C.star, C.sky);
    drawSky(g.buffer);
    const showAim = s.phase === 'aim' && (mode === 'play' || mode === 'attract' || mode === 'replay');
    lastCam = drawHole(g.buffer, s, view, g.time, showAim ? { angle: aim, length: 2.4 + power * 6 } : undefined);
    const def = holes[hole]!;

    if (mode === 'attract' || mode === 'courses') {
      const title = 'DIMPLE';
      const bw = title.length * 4 - 1;
      const band = rgb(16, 40, 32);
      for (let y = 1; y < 8; y++) g.rect(0, y, W, 1, ' ', C.hud, band);
      g.banner(Math.floor((W - bw) / 2), 2, title, C.title);
      center(7, 'minigolf on floating greens', C.dim, band);
      hud(0);
      g.text(1, 0, `replay: ${COURSES[courseId].name.toLowerCase()} hole ${hole + 1}, ${def.name}`, C.dim, C.hudBg);
      hud(H - 2);
      hud(H - 1);
      if (mode === 'attract' && Math.floor(g.time * 2) % 2 === 0) center(H - 2, 'press Enter to play', C.title);
      center(H - 1, '[arrows/mouse] aim   [Space] putt   [Q/E W/S] camera   [?] how to play', C.dim);
    } else {
      hud(0);
      g.text(1, 0, `DIMPLE  ${courseId === 'winding' ? 'winding ' : ''}hole ${hole + 1}/${holes.length}  ${def.name}  par ${def.par}`, C.title, C.hudBg);
      const right = `stroke ${s.strokes}   total ${relPar(total() - parPlayed())}`;
      g.text(W - 1 - right.length, 0, right, C.accent, C.hudBg);
      for (let y = H - 3; y < H; y++) hud(y);
      if (mode === 'done') {
        const name = scoreName(s.strokes, def.par);
        center(H - 3, `${name}  ${s.strokes} stroke${s.strokes === 1 ? '' : 's'} on a par ${def.par}`, s.strokes <= def.par ? C.good : C.title);
        center(H - 2, hole + 1 < holes.length ? 'Enter: next hole    R: replay this hole' : 'Enter: scorecard', C.title);
      } else {
        if (mode === 'replay') {
          const n = holes[hole]!.solution.length;
          g.text(2, H - 3, `Watching the solver: shot ${Math.min(n, demoShot + (s.phase === 'aim' ? 1 : 0))} of ${n}.  Esc: stop`, C.accent, C.hudBg);
        } else if (messageTime > 0) g.text(2, H - 3, message, s.phase === 'penalty' ? C.bad : C.title, C.hudBg);
        else g.text(2, H - 3, def.motto, C.dim, C.hudBg);
        if (s.phase === 'aim') meter(H - 2);
        else g.text(2, H - 2, s.phase === 'penalty' ? 'placing the ball back...' : 'rolling...', C.dim, C.hudBg);
        const zoomTag = zoom ? 'zoom on ' : '';
        if (zoomTag) g.text(W - 2 - zoomTag.length, H - 2, zoomTag, C.accent, C.hudBg);
      }
      const keys = '[<- ->] aim [Space] putt [Q/E W/S] camera [Z/V] zoom [?] help [Esc] pause';
      g.text(W - 1 - keys.length, H - 1, keys, C.dim, C.hudBg);
    }
    if (mode === 'holes') holeMenu.draw(g.buffer);
    if (mode === 'courses') courseMenu.draw(g.buffer);
    if (mode === 'howto') drawHowTo();
    if (mode === 'card') drawCard();
    pause.draw(g.buffer);
  };

  function box(w: number, h: number, title: string): { x: number; y: number } {
    const x = Math.floor((W - w) / 2);
    const y = Math.floor((H - h) / 2);
    drawFrame(g.buffer, x, y, w, h, { style: 'ascii', fg: theme.border, fill: theme.bg, title });
    return { x, y };
  }

  function drawHowTo(): void {
    const w = 64;
    const h = HOW_TO_PLAY.length + 6;
    const { x, y } = box(w, h, ' How to play ');
    HOW_TO_PLAY.forEach((l, i) => {
      const m = /^(\s+\S+(?: \S+)*?)(\s{2,})(.*)$/.exec(l);
      if (m && l.startsWith('  ')) {
        g.text(x + 3, y + 2 + i, m[1]!, C.title, theme.bg);
        g.text(x + 3 + m[1]!.length + m[2]!.length, y + 2 + i, m[3]!, C.hud, theme.bg);
      } else g.text(x + 3, y + 2 + i, l, l === 'Keys' ? C.accent : C.hud, theme.bg);
    });
    const msg = 'Enter: got it';
    g.text(x + Math.floor((w - msg.length) / 2), y + h - 2, msg, Math.floor(g.time * 2) % 2 ? C.title : C.dim, theme.bg);
  }

  function drawCard(): void {
    const w = 44;
    const h = holes.length + 9;
    const { x, y } = box(w, h, ' Scorecard ');
    g.text(x + 3, y + 2, 'hole  name          par  strokes', C.accent, theme.bg);
    holes.forEach((hd, i) => {
      const sc = scores[i];
      const line = `${String(i + 1).padStart(3)}   ${hd.name.padEnd(12)}  ${String(hd.par).padStart(3)}  ${sc === undefined ? '    -' : String(sc).padStart(5)}`;
      g.text(x + 3, y + 3 + i, line, sc === undefined ? C.dim : sc <= hd.par ? C.good : C.hud, theme.bg);
    });
    const played = scores.filter((v) => v !== undefined).length;
    const totalPar = holes.reduce((a, hd) => a + hd.par, 0);
    g.text(x + 3, y + 4 + holes.length, `total ${String(total()).padStart(25)}   (${relPar(total() - parPlayed())})`, C.title, theme.bg);
    g.text(x + 3, y + 5 + holes.length, `${played} of ${holes.length} holes played, course par ${totalPar}`, C.dim, theme.bg);
    const msg = 'Enter: close';
    g.text(x + Math.floor((w - msg.length) / 2), y + h - 2, msg, Math.floor(g.time * 2) % 2 ? C.title : C.dim, theme.bg);
  }
}
