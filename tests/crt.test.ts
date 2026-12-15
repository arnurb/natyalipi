import { describe, expect, it } from 'vitest';
import {
  CRT_AMOUNTS,
  CRT_PRESETS,
  CRT_PREFERENCE_KEY,
  crtCss,
  crtFromParam,
  crtToParam,
  headless,
  loadCrtPreference,
  normalizeCrt,
  platform,
  saveCrtPreference,
} from '../src';
import { crtButtonLabel } from '../examples/site/crt-toggle';
import { demos } from '../examples/sketches';

describe('CRT settings', () => {
  it('clamps amounts and falls back to green for unknown phosphors', () => {
    const s = normalizeCrt({ phosphor: 'plasma', curvature: 4, bloom: -1, scanlines: 'lots' });
    expect(s.phosphor).toBe('green');
    expect(s.curvature).toBe(1);
    expect(s.bloom).toBe(0);
    expect(s.scanlines).toBe(CRT_PRESETS.green.scanlines);
  });

  it('is off by default and round-trips through storage', () => {
    const store = new platform.MemoryStore();
    expect(loadCrtPreference(store)).toEqual({ on: false, settings: CRT_PRESETS.green });
    saveCrtPreference(store, { on: true, settings: { ...CRT_PRESETS.amber, bloom: 0.8 } });
    expect(JSON.parse(store.getItem(CRT_PREFERENCE_KEY)!).on).toBe(true);
    expect(loadCrtPreference(store)).toEqual({ on: true, settings: { ...CRT_PRESETS.amber, bloom: 0.8 } });
    store.setItem(CRT_PREFERENCE_KEY, '{not json');
    expect(loadCrtPreference(store).on).toBe(false);
  });

  it('round-trips through a URL parameter, and a bare phosphor means its preset', () => {
    const s = { ...CRT_PRESETS.color, mask: 0.7 };
    expect(crtFromParam(crtToParam(s))).toEqual(s);
    expect(crtFromParam('white')).toEqual(CRT_PRESETS.white);
    expect(crtFromParam('off')).toBeNull();
    expect(crtFromParam(null)).toBeNull();
  });

  it('builds CSS for the fallback with scanlines no finer than 3px', () => {
    for (const s of Object.values(CRT_PRESETS)) {
      const css = crtCss(s, 8);
      expect(css.overlayBackground).toContain('repeating-linear-gradient');
      expect(css.overlayBackground).toContain('3.00px');
      expect(css.canvasFilter.length).toBeGreaterThan(0);
    }
    expect(crtCss(CRT_PRESETS.green, 16.8).canvasFilter).toContain('grayscale(1)');
  });

  it('labels the site switch like a theme toggle', () => {
    expect(crtButtonLabel({ on: false, settings: CRT_PRESETS.amber })).toBe('[ crt: off ]');
    expect(crtButtonLabel({ on: true, settings: CRT_PRESETS.amber })).toBe('[ crt: amber ]');
  });

  it('every preset sets every amount', () => {
    for (const s of Object.values(CRT_PRESETS)) for (const k of CRT_AMOUNTS) expect(s[k]).toBeGreaterThanOrEqual(0);
    // Monochrome tubes had no shadow mask.
    expect(CRT_PRESETS.green.mask + CRT_PRESETS.amber.mask + CRT_PRESETS.white.mask).toBe(0);
  });

  it('never touches the cell buffer: a headless frame is the same with a saved CRT choice', () => {
    const demo = demos[0]!;
    const run = () => {
      const { g, loop } = headless({ cols: 80, rows: 45, seed: 42 }, demo.setup);
      loop.step(60);
      return g.buffer.hash();
    };
    const before = run();
    saveCrtPreference(platform.defaultStore(), { on: true, settings: CRT_PRESETS.amber });
    expect(run()).toBe(before);
  });
});
