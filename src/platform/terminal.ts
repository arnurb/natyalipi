/**
 * Terminal host: the only place the engine touches Node's process, stdin and
 * stdout. It puts the terminal in raw mode on the alternate screen, turns on
 * the kitty keyboard protocol (true key releases where the terminal has it)
 * and SGR mouse reporting, and puts everything back on close, on Ctrl+C and
 * on a crash. Nothing here parses or draws; input/terminal-keys and
 * render/backends/ansi do that, so both stay plain TypeScript with tests.
 */

/** The bits of Node's process the terminal host needs, typed loosely so browser builds need no Node types. */
interface NodeStream {
  isTTY?: boolean;
  columns?: number;
  rows?: number;
  write(data: string): boolean;
  on(event: string, fn: (...args: never[]) => void): void;
  once(event: string, fn: () => void): void;
  off(event: string, fn: (...args: never[]) => void): void;
  setRawMode?(raw: boolean): void;
  resume?(): void;
  pause?(): void;
  setEncoding?(enc: string): void;
}
interface NodeProcess {
  stdin: NodeStream;
  stdout: NodeStream;
  env: Record<string, string | undefined>;
  on(event: string, fn: (...args: never[]) => void): void;
  off(event: string, fn: (...args: never[]) => void): void;
  exit(code?: number): never;
}

function nodeProcess(): NodeProcess | undefined {
  const p = (globalThis as unknown as { process?: NodeProcess }).process;
  return p && p.stdin && p.stdout ? p : undefined;
}

/** True when stdin and stdout are both an interactive terminal. */
export function isTerminal(): boolean {
  const p = nodeProcess();
  return !!p && !!p.stdin.isTTY && !!p.stdout.isTTY;
}

/** Colors the terminal can show: 24-bit, the xterm 256 palette, or the 16 basic ones. */
export type TerminalColors = 'truecolor' | '256' | '16';

/** Best guess at the terminal's colors from the environment (COLORTERM, TERM, TERM_PROGRAM). */
export function terminalColors(env: Record<string, string | undefined> = nodeProcess()?.env ?? {}): TerminalColors {
  const colorterm = (env.COLORTERM ?? '').toLowerCase();
  if (colorterm === 'truecolor' || colorterm === '24bit') return 'truecolor';
  const program = env.TERM_PROGRAM ?? '';
  // These all do 24-bit color even when COLORTERM was lost (over ssh, under tmux).
  if (/^(iTerm\.app|WezTerm|ghostty|vscode|Hyper|Tabby|rio)$/i.test(program) || env.WT_SESSION || env.KITTY_WINDOW_ID) return 'truecolor';
  const term = env.TERM ?? '';
  if (/kitty|ghostty|alacritty|foot|wezterm|direct/.test(term)) return 'truecolor';
  if (/256/.test(term) || program === 'Apple_Terminal') return '256';
  return '16';
}

export interface TerminalIO {
  /** Terminal size in character cells. */
  readonly cols: number;
  readonly rows: number;
  /** Colors from the environment, unless overridden. */
  readonly colors: TerminalColors;
  /** Write escape codes and text. Returns false when the terminal is behind (wait for drain). */
  write(data: string): boolean;
  /** Called with raw input, decoded as UTF-8. Returns a function that stops listening. */
  onData(fn: (data: string) => void): () => void;
  onResize(fn: () => void): () => void;
  /** Called once the terminal has caught up after write() returned false. */
  onDrain(fn: () => void): void;
  /** Put the terminal back the way it was. Safe to call twice. */
  close(): void;
}

const ESC = '\x1b';
const ENTER =
  `${ESC}[?1049h` + // alternate screen
  `${ESC}[?25l` + // hide cursor
  `${ESC}[?7l` + // no line wrap at the right edge
  `${ESC}[?1000h${ESC}[?1002h${ESC}[?1003h${ESC}[?1006h` + // mouse: buttons, drags, motion, SGR coordinates
  `${ESC}[?1004h` + // focus in and out, so held keys let go when the window loses focus
  `${ESC}[>15u` + // kitty keyboard: disambiguate, event types (releases), alternate keys, all keys as codes
  `${ESC}[?u` + // ask whether that took; kitty terminals answer CSI ? flags u
  `${ESC}[2J`;
const LEAVE =
  `${ESC}[<u` + // pop the keyboard flags we pushed
  `${ESC}[?1004l${ESC}[?1006l${ESC}[?1003l${ESC}[?1002l${ESC}[?1000l` +
  `${ESC}[0m${ESC}[?7h${ESC}[?25h${ESC}[?1049l`;

/**
 * Take over the process's terminal. Throws when stdin or stdout is not a TTY
 * (piped), since raw keys and redraws need a real terminal.
 */
export function openTerminal(options: { colors?: TerminalColors; mouse?: boolean } = {}): TerminalIO {
  const p = nodeProcess();
  if (!p || !p.stdin.isTTY || !p.stdout.isTTY) throw new Error('Natyalipi needs an interactive terminal (stdin and stdout must be a TTY).');
  const { stdin, stdout } = p;
  const listeners: [NodeStream | NodeProcess, string, (...args: never[]) => void][] = [];
  const on = (target: NodeStream | NodeProcess, event: string, fn: (...args: never[]) => void) => {
    target.on(event, fn);
    const entry: (typeof listeners)[number] = [target, event, fn];
    listeners.push(entry);
    return () => {
      const i = listeners.indexOf(entry);
      if (i >= 0) listeners.splice(i, 1);
      target.off(event, fn);
    };
  };
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    for (const [t, e, fn] of listeners) t.off(e, fn);
    stdout.write(LEAVE);
    stdin.setRawMode?.(false);
    stdin.pause?.();
  };
  const crash = (err: unknown) => {
    close();
    console.error(err);
    p.exit(1);
  };

  stdin.setRawMode?.(true);
  stdin.setEncoding?.('utf8');
  stdin.resume?.();
  stdout.write(options.mouse === false ? ENTER.replace(/\x1b\[\?100[0236]h/g, '') : ENTER);
  on(p, 'exit', close);
  on(p, 'uncaughtException', crash as (...args: never[]) => void);
  on(p, 'unhandledRejection', crash as (...args: never[]) => void);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    on(p, sig, () => {
      close();
      p.exit(130);
    });
  }

  return {
    get cols() {
      return stdout.columns ?? 80;
    },
    get rows() {
      return stdout.rows ?? 24;
    },
    colors: options.colors ?? terminalColors(p.env),
    write: (data) => (closed ? true : stdout.write(data)),
    onData: (fn) => on(stdin, 'data', fn as (...args: never[]) => void),
    onResize: (fn) => on(stdout, 'resize', fn),
    onDrain: (fn) => stdout.once('drain', fn),
    close,
  };
}

/** Leave the program, after close() has put the terminal back. */
export function exitProcess(code = 0): void {
  nodeProcess()?.exit(code);
}

/** Timers for hosts without display frames (the terminal). */
export function every(ms: number, fn: () => void): () => void {
  const id = setInterval(fn, ms);
  return () => clearInterval(id);
}

export function later(ms: number, fn: () => void): () => void {
  const id = setTimeout(fn, ms);
  return () => clearTimeout(id);
}
