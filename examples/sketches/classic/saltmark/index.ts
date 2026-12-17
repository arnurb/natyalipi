import { FICTION_KEYS, FictionScreen, FictionWorld, PauseMenu, platform, type SketchSetup } from '../../../../src';
import { saltmarkStory } from './story';

const SAVE_KEY = 'natyalipi.saltmark.save';

/**
 * Fresnel (id saltmark) in the fiction kit's interpreter screen. Until a key is pressed it
 * plays its own walkthrough, typing one command at a time (the landing tile and
 * attract mode); the first key starts a fresh game for the player.
 */
export const saltmark: SketchSetup = (g) => {
  g.input.bind('pause', ['Escape']);
  for (const k of FICTION_KEYS) g.input.bind(k, [k]);
  const pause = new PauseMenu({ credits: g.credits, cols: g.cols, rows: g.rows });
  const store = platform.defaultStore();

  let screen = fresh();
  let demo = true;
  let demoStep = 0;
  let demoTyped = 0;
  let demoWait = 1.5;

  function fresh(): FictionScreen {
    const s = new FictionScreen(new FictionWorld(saltmarkStory), g.cols, g.rows);
    s.world.saved = store.getItem(SAVE_KEY) ?? undefined;
    return s;
  }

  g.update = (dt) => {
    if (pause.open) {
      const a = pause.update(g);
      if (a === 'restart' || a === 'title') {
        screen = fresh();
        demo = a === 'title';
        demoStep = 0;
      }
      return;
    }
    if (g.pressed('pause')) return pause.show();
    if (demo) {
      if (g.input.anyPressed()) {
        demo = false;
        screen = fresh();
        return;
      }
      runDemo(dt);
      return;
    }
    screen.update(g.input, dt);
    // Keep a SAVE between visits.
    const saved = screen.world.saved;
    if (saved && saved !== store.getItem(SAVE_KEY)) store.setItem(SAVE_KEY, saved);
  };

  /** Type the walkthrough a letter at a time, like someone at the keyboard. */
  function runDemo(dt: number): void {
    const steps = saltmarkStory.walkthrough ?? [];
    demoWait -= dt;
    if (demoWait > 0) return;
    if (screen.waitingMore) {
      screen.more();
      demoWait = 1.2;
      return;
    }
    if (demoStep >= steps.length) {
      screen = fresh();
      demoStep = 0;
      demoWait = 2;
      return;
    }
    const cmd = steps[demoStep]!;
    if (demoTyped < cmd.length) {
      demoTyped++;
      screen.input = cmd.slice(0, demoTyped);
      demoWait = 0.07;
      return;
    }
    screen.input = '';
    screen.submit(cmd);
    demoStep++;
    demoTyped = 0;
    demoWait = 1.4;
  }

  g.draw = () => {
    screen.draw(g.buffer);
    if (demo) {
      const msg = ' demo: press any key to play ';
      g.text(g.cols - msg.length - 1, g.rows - 1, msg, screen.colors.bg, screen.colors.more);
    }
    pause.draw(g.buffer);
  };
};
