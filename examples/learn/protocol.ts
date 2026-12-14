/**
 * Messages between the tutorial page and its sandboxed stage frame. The page
 * sends code to run; the frame answers with what happened. Both sides check
 * the sender first (the page: its own frame; the frame: its parent) and then
 * accept only these shapes.
 */
export type ToFrame = { type: 'learn:run'; tutorial: string; step: number; code: string; runId: number };

export type FromFrame =
  | { type: 'learn:ready' }
  | { type: 'learn:error'; runId: number; message: string; line?: number }
  | { type: 'learn:check'; runId: number; ok: boolean; message: string };

const MAX_CODE = 64 * 1024;

export function readToFrame(data: unknown): ToFrame | null {
  if (typeof data !== 'object' || data === null) return null;
  const m = data as Record<string, unknown>;
  if (m.type !== 'learn:run') return null;
  if (typeof m.tutorial !== 'string' || typeof m.code !== 'string' || m.code.length > MAX_CODE) return null;
  if (!Number.isInteger(m.step) || !Number.isInteger(m.runId)) return null;
  return { type: 'learn:run', tutorial: m.tutorial, step: m.step as number, code: m.code, runId: m.runId as number };
}

export function readFromFrame(data: unknown): FromFrame | null {
  if (typeof data !== 'object' || data === null) return null;
  const m = data as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === 'string' ? v.slice(0, 300) : null);
  if (m.type === 'learn:ready') return { type: 'learn:ready' };
  if (!Number.isInteger(m.runId)) return null;
  const runId = m.runId as number;
  if (m.type === 'learn:error') {
    const message = text(m.message);
    if (message === null) return null;
    const line = Number.isInteger(m.line) && (m.line as number) > 0 ? (m.line as number) : undefined;
    return { type: 'learn:error', runId, message, line };
  }
  if (m.type === 'learn:check') {
    const message = text(m.message);
    if (message === null || typeof m.ok !== 'boolean') return null;
    return { type: 'learn:check', runId, ok: m.ok, message };
  }
  return null;
}
