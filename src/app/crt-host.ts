import { createLayerCanvas, createLayerElement, wrapCanvas } from '../platform/display';
import { prefersReducedMotion, watchPreference, watchReducedMotion } from '../platform/display';
import { defaultStore } from '../platform/storage';
import { CRT_PREFERENCE_KEY, CrtDisplay, type CrtSettings, crtCss, loadCrtPreference } from '../render/crt';
import type { Canvas2DRenderer } from '../render/backends/canvas2d';

/** How a sketch draws its CRT look: WebGL2 when it can ('auto'), or CSS only (cheap, for many thumbnails on a page). */
export type CrtMode = 'auto' | 'css';

/**
 * The CRT look on one sketch's canvas. Off until set() gets settings; then it
 * stacks a WebGL2 canvas (or, failing that, CSS) over the renderer's canvas.
 * The renderer's canvas stays underneath and keeps taking mouse and touch.
 */
export class CrtHost {
  private settings: CrtSettings | null = null;
  private gl: CrtDisplay | null = null;
  private overlay: HTMLElement | null = null;
  private reduced = prefersReducedMotion();
  private readonly stops: (() => void)[] = [];
  /** What is drawing the look now. */
  using: 'off' | 'webgl' | 'css' = 'off';

  constructor(
    private readonly renderer: Canvas2DRenderer,
    private readonly rows: number,
    private readonly mode: CrtMode = 'auto',
  ) {
    this.stops.push(
      watchReducedMotion((r) => {
        this.reduced = r;
        this.gl?.setReducedMotion(r);
      }),
    );
  }

  /** Follow the site-wide saved preference (localStorage), now and whenever it changes, in this tab or another. */
  followSaved(): void {
    const apply = () => {
      const p = loadCrtPreference(defaultStore());
      this.set(p.on ? p.settings : null);
    };
    apply();
    this.stops.push(watchPreference(CRT_PREFERENCE_KEY, apply));
  }

  /** Keep the current look, but follow the saved preference from its next change on (for a look pinned by a link). */
  followSavedLater(): void {
    this.stops.push(
      watchPreference(CRT_PREFERENCE_KEY, () => {
        const p = loadCrtPreference(defaultStore());
        this.set(p.on ? p.settings : null);
      }),
    );
  }

  get current(): CrtSettings | null {
    return this.settings;
  }

  /** Turn the look on with these settings, or off with null. */
  set(settings: CrtSettings | null): void {
    this.settings = settings;
    const canvas = this.renderer.canvas;
    if (!settings) return this.teardown();
    if (this.mode === 'auto' && !this.gl) {
      this.clearCss();
      const out = createLayerCanvas(wrapCanvas(canvas));
      this.gl = CrtDisplay.create(canvas, out, settings, { rows: this.rows, reducedMotion: this.reduced });
      if (!this.gl) out.remove();
    }
    if (this.gl) {
      this.gl.set(settings);
      // The 2D canvas still takes pointer events; it is only hidden from view.
      canvas.style.opacity = '0';
      this.using = 'webgl';
      this.gl.render(0, true);
      return;
    }
    this.applyCss(settings);
  }

  /** Call after each present of the renderer. */
  afterPresent(timeSec: number): void {
    const gl = this.gl;
    if (!gl || !this.settings) return;
    if (!gl.ok) {
      // The GPU dropped the context: show the same look in CSS from now on.
      this.dropGl();
      this.applyCss(this.settings);
      return;
    }
    gl.render(timeSec, this.renderer.lastDirtyCount > 0);
  }

  dispose(): void {
    this.teardown();
    for (const s of this.stops) s();
    this.stops.length = 0;
  }

  private applyCss(s: CrtSettings): void {
    const canvas = this.renderer.canvas;
    const box = wrapCanvas(canvas);
    const css = crtCss(s, this.renderer.cellHeight);
    canvas.style.opacity = '';
    canvas.style.filter = css.canvasFilter;
    box.style.borderRadius = css.radius;
    box.style.overflow = 'hidden';
    this.overlay ??= createLayerElement(box);
    this.overlay.style.background = css.overlayBackground;
    this.overlay.style.boxShadow = css.overlayShadow;
    this.overlay.style.borderRadius = css.radius;
    this.using = 'css';
  }

  private clearCss(): void {
    const canvas = this.renderer.canvas;
    canvas.style.filter = '';
    const box = canvas.parentElement;
    if (box?.dataset.natyalipiScreen === '1') {
      box.style.borderRadius = '';
      box.style.overflow = '';
    }
    this.overlay?.remove();
    this.overlay = null;
  }

  private dropGl(): void {
    if (!this.gl) return;
    this.gl.output.remove();
    this.gl.dispose();
    this.gl = null;
    this.renderer.canvas.style.opacity = '';
  }

  private teardown(): void {
    this.dropGl();
    this.clearCss();
    this.using = 'off';
  }
}
