/**
 * A small BASIC for emulated programmable calculators, in two dialects:
 *
 * - `pocket`: line-numbered BASIC of the early 1980s pocket computers
 *   (PB-100, FX-700P, FX-702P class): `10 PRINT CSR 3;"HI";`, `A$=KEY`,
 *   `IF A=1 THEN 50`, GOSUB, FOR/NEXT, INPUT, MID, RAN#, arrays that alias
 *   the 26 letter variables (A(1) is B).
 * - `casio`: the graphing calculators' BASIC (fx-7000G onward, fx-9860G
 *   class) with no line numbers: `1->A`, `A>3=>Goto 1`, Lbl/Goto,
 *   If/Then/Else/IfEnd, While/WhileEnd, Do/LpWhile, For/To/Step/Next,
 *   Isz/Dsz, Locate, Getkey, ClrText, List n[i], implicit multiplication.
 *   Sources use the ASCII spellings `->` and `=>` of the arrow keys.
 *
 * Programs are parsed once into a flat list of statements, then run a few
 * statements at a time by `PocketBasic`, so the machine's speed is a budget
 * of statements per second and a game feels as slow as it did.
 */

export type BasicDialect = 'pocket' | 'casio';

export type Expr =
  | { k: 'num'; v: number }
  | { k: 'str'; v: string }
  | { k: 'var'; name: string }
  | { k: 'arr'; name: string; index: Expr }
  | { k: 'list'; list: number; index: Expr }
  | { k: 'un'; op: string; a: Expr }
  | { k: 'bin'; op: string; a: Expr; b: Expr }
  | { k: 'fn'; name: string; args: Expr[] };

export type Target = { k: 'var'; name: string } | { k: 'arr'; name: string; index: Expr } | { k: 'list'; list: number; index: Expr } | { k: 'dim'; list: number };

export type PrintItem = { k: 'expr'; e: Expr } | { k: 'csr'; e: Expr } | { k: 'sep'; s: ';' | ',' };

export type Stmt = { line: number; src: number } & (
  | { k: 'let'; target: Target; e: Expr }
  | { k: 'print'; items: PrintItem[]; trailing: boolean }
  | { k: 'input'; prompt: string | undefined; target: Target }
  | { k: 'if'; cond: Expr; then: number | undefined }
  | { k: 'goto'; target: number | string }
  | { k: 'gosub'; target: number }
  | { k: 'return' }
  | { k: 'for'; name: string; from: Expr; to: Expr; step: Expr | undefined; next: number }
  | { k: 'next'; name: string | undefined; head: number }
  | { k: 'end' }
  | { k: 'wait'; e: Expr }
  | { k: 'beep'; e: Expr | undefined }
  | { k: 'cls' }
  | { k: 'locate'; x: Expr; y: Expr; e: Expr }
  | { k: 'disp'; e: Expr }
  | { k: 'cond'; cond: Expr }
  | { k: 'ifc'; cond: Expr; jump: number }
  | { k: 'else'; jump: number }
  | { k: 'ifend' }
  | { k: 'while'; cond: Expr; jump: number }
  | { k: 'whileend'; head: number }
  | { k: 'do' }
  | { k: 'lpwhile'; cond: Expr; head: number }
  | { k: 'isz'; name: string; dec: boolean }
  | { k: 'lbl'; name: string }
  | { k: 'rem' }
);

export interface BasicProgram {
  dialect: BasicDialect;
  stmts: Stmt[];
  /** Source lines as written, for the listing. */
  lines: string[];
  /** Pocket: line number to index of its first statement. */
  lineIndex: Map<number, number>;
  /** Casio: label to statement index. */
  labels: Map<string, number>;
  /** Program size in steps (bytes), counted the way the machines did: one per keyword. */
  steps: number;
}

/** A program error, with the machine's own code for it. */
export class BasicError extends Error {
  /** Pocket error number: 1 memory, 2 syntax, 3 math, 4 undefined line, 5 argument, 6 variable, 7 nesting. */
  readonly code: number;
  /** Line number (pocket) or source line (casio). */
  line = 0;
  constructor(code: number, message: string) {
    super(message);
    this.code = code;
  }
}

const CASIO_ERRORS: Record<number, string> = { 1: 'Mem ERROR', 2: 'Syntax ERROR', 3: 'Ma ERROR', 4: 'Go ERROR', 5: 'Argument ERROR', 6: 'Dimension ERROR', 7: 'Nesting ERROR' };

/** The message a machine shows for an error: "ERR2 P0-120" or "Syntax ERROR". */
export function errorText(dialect: BasicDialect, e: BasicError): string {
  return dialect === 'pocket' ? `ERR${e.code} P0-${e.line}` : CASIO_ERRORS[e.code] ?? 'ERROR';
}

// ---------------------------------------------------------------- tokens

type Tok = { t: 'num'; v: number } | { t: 'str'; v: string } | { t: 'kw'; v: string } | { t: 'id'; v: string } | { t: 'op'; v: string } | { t: 'eol' };

const POCKET_KW = ['PRINT', 'INPUT', 'IF', 'THEN', 'GOTO', 'GOSUB', 'RETURN', 'FOR', 'TO', 'STEP', 'NEXT', 'END', 'STOP', 'LET', 'REM', 'CSR', 'WAIT', 'BEEP', 'CLS', 'AND', 'OR', 'NOT', 'RAN#', 'INT', 'ABS', 'SGN', 'FRAC', 'SQR', 'LEN', 'MID$', 'MID', 'VAL', 'STR$', 'CHR$', 'ASC', 'KEY$', 'KEY', 'INKEY$', 'LOCATE'];
const CASIO_KW = ['ClrText', 'Locate', 'Getkey', 'Lbl', 'Goto', 'IfEnd', 'If', 'Then', 'Else', 'WhileEnd', 'While', 'Do', 'LpWhile', 'For', 'To', 'Step', 'Next', 'Isz', 'Dsz', 'Stop', 'Return', 'Ran#', 'Intg', 'Int', 'Abs', 'Frac', 'Sqrt', 'And', 'Or', 'Not', 'List', 'Dim', 'MOD', 'Beep'];
const OPS = ['->', '=>', '<>', '<=', '>=', '=', '<', '>', '+', '-', '*', '/', '^', '(', ')', ',', ';', ':', '[', ']', '{', '}'];

function tokenize(text: string, dialect: BasicDialect): Tok[] {
  const kws = [...(dialect === 'pocket' ? POCKET_KW : CASIO_KW)].sort((a, b) => b.length - a.length);
  const out: Tok[] = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    if (c === ' ' || c === '\t') {
      i++;
      continue;
    }
    if (c === '"') {
      const end = text.indexOf('"', i + 1);
      const stop = end < 0 ? text.length : end;
      out.push({ t: 'str', v: text.slice(i + 1, stop) });
      i = stop + 1;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)(E-?\d+)?/.exec(text.slice(i));
      if (!m) throw new BasicError(2, `bad number at ${text.slice(i)}`);
      out.push({ t: 'num', v: Number(m[0]) });
      i += m[0].length;
      continue;
    }
    if (dialect === 'casio' && c === "'") break; // comment to the end of the line
    const kw = kws.find((k) => text.startsWith(k, i));
    if (kw) {
      out.push({ t: 'kw', v: kw });
      i += kw.length;
      if (kw === 'REM') break;
      continue;
    }
    if (/[A-Z]/.test(c)) {
      const dollar = dialect === 'pocket' && text[i + 1] === '$';
      out.push({ t: 'id', v: dollar ? `${c}$` : c });
      i += dollar ? 2 : 1;
      continue;
    }
    const op = OPS.find((o) => text.startsWith(o, i));
    if (op) {
      out.push({ t: 'op', v: op });
      i += op.length;
      continue;
    }
    throw new BasicError(2, `unexpected '${c}'`);
  }
  out.push({ t: 'eol' });
  return out;
}

// ---------------------------------------------------------------- parser

class Parser {
  private i = 0;
  constructor(private readonly toks: Tok[], private readonly dialect: BasicDialect) {}

  peek(): Tok {
    return this.toks[this.i]!;
  }
  next(): Tok {
    return this.toks[this.i++]!;
  }
  isOp(v: string): boolean {
    const t = this.peek();
    return t.t === 'op' && t.v === v;
  }
  isKw(v: string): boolean {
    const t = this.peek();
    return t.t === 'kw' && t.v === v;
  }
  eat(v: string): boolean {
    const t = this.peek();
    if ((t.t === 'op' || t.t === 'kw') && t.v === v) {
      this.i++;
      return true;
    }
    return false;
  }
  expect(v: string): void {
    if (!this.eat(v)) throw new BasicError(2, `expected ${v}`);
  }
  atEnd(): boolean {
    return this.peek().t === 'eol';
  }
  /** End of a statement: ':' or the end of the line. */
  atStmtEnd(): boolean {
    return this.atEnd() || this.isOp(':');
  }

  expr(): Expr {
    return this.or();
  }
  private or(): Expr {
    let a = this.and();
    while (this.isKw('OR') || this.isKw('Or')) {
      this.next();
      a = { k: 'bin', op: 'or', a, b: this.and() };
    }
    return a;
  }
  private and(): Expr {
    let a = this.not();
    while (this.isKw('AND') || this.isKw('And')) {
      this.next();
      a = { k: 'bin', op: 'and', a, b: this.not() };
    }
    return a;
  }
  private not(): Expr {
    if (this.eat('NOT') || this.eat('Not')) return { k: 'un', op: 'not', a: this.not() };
    return this.compare();
  }
  private compare(): Expr {
    let a = this.sum();
    for (;;) {
      const t = this.peek();
      if (t.t === 'op' && ['=', '<>', '<', '>', '<=', '>='].includes(t.v)) {
        this.next();
        a = { k: 'bin', op: t.v, a, b: this.sum() };
      } else return a;
    }
  }
  private sum(): Expr {
    let a = this.product();
    for (;;) {
      if (this.isOp('+') || this.isOp('-')) {
        const op = (this.next() as { v: string }).v;
        a = { k: 'bin', op, a, b: this.product() };
      } else return a;
    }
  }
  private product(): Expr {
    let a = this.unary();
    for (;;) {
      if (this.isOp('*') || this.isOp('/')) {
        const op = (this.next() as { v: string }).v;
        a = { k: 'bin', op, a, b: this.unary() };
      } else if (this.dialect === 'casio' && this.startsPrimary()) {
        // Implicit multiplication, as typed on the graphing models: 3A, 2(X+1), 7Int(T/7).
        a = { k: 'bin', op: '*', a, b: this.power() };
      } else return a;
    }
  }
  private startsPrimary(): boolean {
    const t = this.peek();
    if (t.t === 'id' || t.t === 'num') return true;
    if (t.t === 'op') return t.v === '(';
    if (t.t === 'kw') return ['Ran#', 'Int', 'Intg', 'Abs', 'Frac', 'Sqrt', 'Getkey', 'List', 'MOD'].includes(t.v);
    return false;
  }
  private unary(): Expr {
    if (this.eat('-')) return { k: 'un', op: '-', a: this.unary() };
    if (this.eat('+')) return this.unary();
    return this.power();
  }
  private power(): Expr {
    const a = this.primary();
    if (this.eat('^')) return { k: 'bin', op: '^', a, b: this.unary() };
    return a;
  }
  private primary(): Expr {
    const t = this.next();
    if (t.t === 'num') return { k: 'num', v: t.v };
    if (t.t === 'str') return { k: 'str', v: t.v };
    if (t.t === 'id') {
      if (this.dialect === 'pocket' && this.isOp('(')) {
        this.next();
        const index = this.expr();
        this.expect(')');
        return { k: 'arr', name: t.v, index };
      }
      return { k: 'var', name: t.v };
    }
    if (t.t === 'op' && t.v === '(') {
      const e = this.expr();
      // Casio lets a closing bracket be left off at the end of a statement.
      if (!this.eat(')') && !(this.dialect === 'casio' && (this.atStmtEnd() || this.isOp('->') || this.isOp('=>') || this.isOp(',')))) throw new BasicError(2, 'expected )');
      return e;
    }
    if (t.t === 'kw') {
      switch (t.v) {
        case 'RAN#':
        case 'Ran#':
          return { k: 'fn', name: 'RAN', args: [] };
        case 'KEY':
        case 'KEY$':
        case 'INKEY$':
          return { k: 'fn', name: 'KEY', args: [] };
        case 'Getkey':
          return { k: 'fn', name: 'GETKEY', args: [] };
        case 'List': {
          const list = this.next();
          if (list.t !== 'num') throw new BasicError(2, 'List needs a number');
          this.expect('[');
          const index = this.expr();
          this.expect(']');
          return { k: 'list', list: list.v, index };
        }
        default: {
          const name = t.v.toUpperCase().replace('$', '');
          if (!['INT', 'INTG', 'ABS', 'SGN', 'FRAC', 'SQR', 'SQRT', 'LEN', 'MID', 'VAL', 'STR', 'CHR', 'ASC', 'MOD'].includes(name)) throw new BasicError(2, `unexpected ${t.v}`);
          // Pocket functions take a bare argument (INT A) or brackets; Casio's always have one open bracket.
          if (this.eat('(')) {
            const args = [this.expr()];
            while (this.eat(',')) args.push(this.expr());
            if (!this.eat(')') && !(this.dialect === 'casio' && (this.atStmtEnd() || this.isOp('->') || this.isOp('=>') || this.isOp(',')))) throw new BasicError(2, 'expected )');
            return { k: 'fn', name, args };
          }
          return { k: 'fn', name, args: [this.power()] };
        }
      }
    }
    throw new BasicError(2, 'expected a value');
  }

  target(): Target {
    const t = this.next();
    if (t.t === 'id') {
      if (this.dialect === 'pocket' && this.eat('(')) {
        const index = this.expr();
        this.expect(')');
        return { k: 'arr', name: t.v, index };
      }
      return { k: 'var', name: t.v };
    }
    if (t.t === 'kw' && t.v === 'List') {
      const list = this.next();
      if (list.t !== 'num') throw new BasicError(2, 'List needs a number');
      this.expect('[');
      const index = this.expr();
      this.expect(']');
      return { k: 'list', list: list.v, index };
    }
    if (t.t === 'kw' && t.v === 'Dim') {
      this.expect('List');
      const list = this.next();
      if (list.t !== 'num') throw new BasicError(2, 'List needs a number');
      return { k: 'dim', list: list.v };
    }
    throw new BasicError(2, 'expected a variable');
  }

  varName(): string {
    const t = this.next();
    if (t.t !== 'id') throw new BasicError(2, 'expected a variable');
    return t.v;
  }
}

type Draft = Stmt & { pending?: string };

/** Parse a whole program. Throws BasicError with the line set. */
export function parseBasic(source: string, dialect: BasicDialect): BasicProgram {
  const lines = source.replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, ''));
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  const stmts: Draft[] = [];
  const lineIndex = new Map<number, number>();
  const labels = new Map<string, number>();
  let steps = 0;
  let lastNo = 0;
  lines.forEach((text, src) => {
    if (!text.trim()) return;
    let body = text;
    let line = src + 1;
    if (dialect === 'pocket') {
      const m = /^\s*(\d+)\s?(.*)$/.exec(text);
      if (!m) throw Object.assign(new BasicError(2, 'line needs a number'), { line: lastNo });
      line = Number(m[1]);
      if (line <= lastNo) throw Object.assign(new BasicError(2, 'line numbers must go up'), { line });
      lastNo = line;
      body = m[2]!;
      lineIndex.set(line, stmts.length);
    }
    try {
      const toks = tokenize(body, dialect);
      steps += countSteps(toks, dialect);
      const p = new Parser(toks, dialect);
      while (!p.atEnd()) {
        if (p.eat(':')) continue;
        parseStmt(p, dialect, line, src, stmts, labels);
        if (!p.atEnd() && !p.isOp(':') && stmts[stmts.length - 1]?.k !== 'cond' && stmts[stmts.length - 1]?.k !== 'if') throw new BasicError(2, 'extra text after statement');
      }
    } catch (e) {
      if (e instanceof BasicError) e.line = line;
      throw e;
    }
  });
  linkBlocks(stmts, dialect, lineIndex);
  return { dialect, stmts, lines, lineIndex, labels, steps };
}

function countSteps(toks: Tok[], dialect: BasicDialect): number {
  // A keyword is one step on the pocket machines, two bytes on the graphing ones; anything else one per character.
  let n = dialect === 'pocket' ? 3 : 1; // line number (2) and end of line
  for (const t of toks) {
    if (t.t === 'kw') n += dialect === 'pocket' ? 1 : 2;
    else if (t.t === 'num') n += String(t.v).length;
    else if (t.t === 'str') n += t.v.length + 2;
    else if (t.t === 'id' || t.t === 'op') n += t.v.length;
  }
  return n;
}

function parseStmt(p: Parser, dialect: BasicDialect, line: number, src: number, out: Draft[], labels: Map<string, number>): void {
  const at = { line, src };
  const push = (s: Draft): void => {
    out.push({ ...s, ...at } as Draft);
  };
  const t = p.peek();
  if (t.t === 'kw') {
    switch (t.v) {
      case 'REM':
        p.next();
        while (!p.atEnd()) p.next();
        return push({ k: 'rem' } as Draft);
      case 'LET':
        p.next();
        return parseStmt(p, dialect, line, src, out, labels);
      case 'PRINT': {
        p.next();
        const items: PrintItem[] = [];
        let trailing = false;
        while (!p.atStmtEnd()) {
          trailing = false;
          if (p.eat('CSR')) items.push({ k: 'csr', e: p.expr() });
          else items.push({ k: 'expr', e: p.expr() });
          if (p.isOp(';') || p.isOp(',')) {
            const s = (p.next() as { v: ';' | ',' }).v;
            items.push({ k: 'sep', s });
            trailing = true;
          }
        }
        return push({ k: 'print', items, trailing } as Draft);
      }
      case 'INPUT': {
        p.next();
        let prompt: string | undefined;
        const s = p.peek();
        if (s.t === 'str') {
          p.next();
          prompt = s.v;
          if (!p.eat(',')) p.expect(';');
        }
        return push({ k: 'input', prompt, target: p.target() } as Draft);
      }
      case 'IF': {
        p.next();
        const cond = p.expr();
        if (p.eat('THEN')) {
          const n = p.peek();
          if (n.t === 'num') {
            p.next();
            return push({ k: 'if', cond, then: n.v } as Draft);
          }
          if (p.eat('GOTO')) {
            const g = p.next();
            if (g.t !== 'num') throw new BasicError(2, 'GOTO needs a line number');
            return push({ k: 'if', cond, then: g.v } as Draft);
          }
        } else p.expect(';');
        // The rest of the line runs only when the condition holds.
        return push({ k: 'if', cond, then: undefined } as Draft);
      }
      case 'GOTO':
      case 'GOSUB': {
        p.next();
        const n = p.next();
        if (n.t !== 'num') throw new BasicError(2, `${t.v} needs a line number`);
        return push({ k: t.v === 'GOTO' ? 'goto' : 'gosub', target: n.v } as Draft);
      }
      case 'RETURN':
      case 'Return':
        p.next();
        return push({ k: 'return' } as Draft);
      case 'END':
      case 'STOP':
      case 'Stop':
        p.next();
        return push({ k: 'end' } as Draft);
      case 'FOR': {
        p.next();
        const name = p.varName();
        p.expect('=');
        const from = p.expr();
        p.expect('TO');
        const to = p.expr();
        const step = p.eat('STEP') ? p.expr() : undefined;
        return push({ k: 'for', name, from, to, step, next: -1 } as Draft);
      }
      case 'NEXT':
      case 'Next': {
        p.next();
        const name = dialect === 'pocket' && p.peek().t === 'id' ? p.varName() : undefined;
        return push({ k: 'next', name, head: -1 } as Draft);
      }
      case 'WAIT':
        p.next();
        return push({ k: 'wait', e: p.expr() } as Draft);
      case 'BEEP':
      case 'Beep':
        p.next();
        return push({ k: 'beep', e: p.atStmtEnd() ? undefined : p.expr() } as Draft);
      case 'CLS':
      case 'ClrText':
        p.next();
        return push({ k: 'cls' } as Draft);
      case 'LOCATE':
      case 'Locate': {
        p.next();
        const x = p.expr();
        p.expect(',');
        const y = p.expr();
        p.expect(',');
        return push({ k: 'locate', x, y, e: p.expr() } as Draft);
      }
      case 'Lbl': {
        p.next();
        const n = p.next();
        const name = n.t === 'num' ? String(n.v) : n.t === 'id' ? n.v : '';
        if (!name) throw new BasicError(2, 'Lbl needs a name');
        labels.set(name, out.length);
        return push({ k: 'lbl', name } as Draft);
      }
      case 'Goto': {
        p.next();
        const n = p.next();
        const name = n.t === 'num' ? String(n.v) : n.t === 'id' ? n.v : '';
        if (!name) throw new BasicError(2, 'Goto needs a label');
        return push({ k: 'goto', target: name } as Draft);
      }
      case 'If':
        p.next();
        push({ k: 'ifc', cond: p.expr(), jump: -1 } as Draft);
        // "Then" may follow on the same line after ':' or on the next; it is only a marker.
        return;
      case 'Then':
        p.next();
        if (!p.atStmtEnd()) parseStmt(p, dialect, line, src, out, labels);
        return;
      case 'Else':
        p.next();
        push({ k: 'else', jump: -1 } as Draft);
        if (!p.atStmtEnd()) parseStmt(p, dialect, line, src, out, labels);
        return;
      case 'IfEnd':
        p.next();
        return push({ k: 'ifend' } as Draft);
      case 'While':
        p.next();
        return push({ k: 'while', cond: p.expr(), jump: -1 } as Draft);
      case 'WhileEnd':
        p.next();
        return push({ k: 'whileend', head: -1 } as Draft);
      case 'Do':
        p.next();
        return push({ k: 'do' } as Draft);
      case 'LpWhile':
        p.next();
        return push({ k: 'lpwhile', cond: p.expr(), head: -1 } as Draft);
      case 'For': {
        p.next();
        const from = p.expr();
        p.expect('->');
        const name = p.varName();
        p.expect('To');
        const to = p.expr();
        const step = p.eat('Step') ? p.expr() : undefined;
        return push({ k: 'for', name, from, to, step, next: -1 } as Draft);
      }
      case 'Isz':
      case 'Dsz':
        p.next();
        return push({ k: 'isz', name: p.varName(), dec: t.v === 'Dsz' } as Draft);
      default:
        break;
    }
  }
  if (dialect === 'pocket') {
    const target = p.target();
    p.expect('=');
    return push({ k: 'let', target, e: p.expr() } as Draft);
  }
  // Casio: an expression, then ->target, =>statement, or nothing (a string is shown on the next line).
  if (p.peek().t === 'kw' && (p.peek() as { v: string }).v === 'Dim') {
    p.next();
    throw new BasicError(2, 'Dim must follow ->');
  }
  const e = p.expr();
  if (p.eat('->')) return push({ k: 'let', target: p.target(), e } as Draft);
  if (p.eat('=>')) {
    push({ k: 'cond', cond: e } as Draft);
    return parseStmt(p, dialect, line, src, out, labels);
  }
  return push({ k: 'disp', e } as Draft);
}

/** Match blocks (If/Else/IfEnd, While, Do, For/Next) and check jump targets. */
function linkBlocks(stmts: Draft[], dialect: BasicDialect, lineIndex: Map<number, number>): void {
  const stack: { k: string; i: number; elseAt?: number }[] = [];
  const fail = (s: Stmt, msg: string): never => {
    throw Object.assign(new BasicError(dialect === 'casio' ? 7 : 4, msg), { line: s.line });
  };
  stmts.forEach((s, i) => {
    if (dialect === 'pocket') {
      if ((s.k === 'goto' || s.k === 'gosub') && !lineIndex.has(s.target as number)) fail(s, `no line ${s.target}`);
      if (s.k === 'if' && s.then !== undefined && !lineIndex.has(s.then)) fail(s, `no line ${s.then}`);
      return;
    }
    switch (s.k) {
      case 'ifc':
      case 'while':
      case 'do':
      case 'for':
        stack.push({ k: s.k, i });
        break;
      case 'else': {
        const top = stack[stack.length - 1];
        if (top?.k !== 'ifc') fail(s, 'Else without If');
        (stmts[top!.i] as { jump: number }).jump = i + 1;
        top!.elseAt = i;
        break;
      }
      case 'ifend': {
        const top = stack.pop();
        if (top?.k !== 'ifc') fail(s, 'IfEnd without If');
        if (top!.elseAt !== undefined) (stmts[top!.elseAt] as { jump: number }).jump = i + 1;
        else (stmts[top!.i] as { jump: number }).jump = i + 1;
        break;
      }
      case 'whileend': {
        const top = stack.pop();
        if (top?.k !== 'while') fail(s, 'WhileEnd without While');
        s.head = top!.i;
        (stmts[top!.i] as { jump: number }).jump = i + 1;
        break;
      }
      case 'lpwhile': {
        const top = stack.pop();
        if (top?.k !== 'do') fail(s, 'LpWhile without Do');
        s.head = top!.i;
        break;
      }
      case 'next': {
        const top = stack.pop();
        if (top?.k !== 'for') fail(s, 'Next without For');
        s.head = top!.i;
        (stmts[top!.i] as { next: number }).next = i + 1;
        break;
      }
      default:
        break;
    }
  });
  if (dialect === 'casio' && stack.length) fail(stmts[stack[stack.length - 1]!.i]!, 'block not closed');
}

// ---------------------------------------------------------------- machine

/** What a running program talks to: the display, the keys and the buzzer. */
export interface BasicHost {
  /** Write text at the cursor (pocket PRINT, Casio display). */
  lcd: BasicDisplay;
  /** The last key pressed since this was last asked, as the key's character ('' for none). Consumes it. */
  key(): string;
  /** Casio Getkey: the code of the key held now, or the last one pressed, or 0. */
  getkey(): number;
  beep(n: number): void;
}

/** The part of the LCD the interpreter needs. */
export interface BasicDisplay {
  readonly cols: number;
  readonly rows: number;
  clear(): void;
  /** Write at the cursor and move it on. */
  write(text: string): void;
  /** Move the cursor (0-based). */
  cursor(x: number, y: number): void;
  readonly cursorX: number;
  /** Write at a place without moving the output line (Casio Locate, 0-based). */
  put(x: number, y: number, text: string): void;
  /** Show a line of text output (Casio "..."), scrolling the screen up when it is full. */
  line(text: string): void;
}

export type BasicState = 'running' | 'exe' | 'input' | 'waiting' | 'ended' | 'error';

/** Numbers the way the machines print them: integers bare, others to ten significant digits. */
export function formatNumber(n: number): string {
  if (Number.isInteger(n) && Math.abs(n) < 1e10) return String(n);
  if (!Number.isFinite(n)) return 'ERR';
  const s = n.toPrecision(10);
  return s.includes('e') ? s.replace(/\.?0+e/, 'E') : s.replace(/\.?0+$/, '');
}

type Value = number | string;

/**
 * Runs a parsed program on a host, a budget of statements at a time.
 * Variables are A to Z (and A$ to Z$ on the pocket machines); arrays alias
 * them the way the pocket machines did, so A(2) is C.
 */
export class PocketBasic {
  readonly program: BasicProgram;
  readonly host: BasicHost;
  state: BasicState = 'running';
  /** Index of the next statement. */
  pc = 0;
  /** The statement last run, for highlighting the listing. */
  last = 0;
  error: BasicError | undefined;
  /** The line being typed at an INPUT prompt. */
  typing = '';
  /** Statements run so far. */
  count = 0;
  private readonly nums = new Map<string, number>();
  private readonly strs = new Map<string, string>();
  private readonly lists = new Map<number, number[]>();
  private gosubs: { ret: number; fors: number }[] = [];
  private fors: { name: string; head: number; to: number; step: number; body: number }[] = [];
  private fresh = true;
  private waitFor = 0;
  private waitTime = 0;
  private inputTarget: Target | undefined;
  private random: () => number;

  constructor(program: BasicProgram, host: BasicHost, random: () => number = Math.random) {
    this.program = program;
    this.host = host;
    this.random = random;
  }

  /** A numeric variable, for bots, tests and the debugger view. */
  num(name: string): number {
    return this.nums.get(name) ?? 0;
  }
  str(name: string): string {
    return this.strs.get(`${name.replace('$', '')}$`) ?? '';
  }
  list(n: number): readonly number[] {
    return this.lists.get(n) ?? [];
  }
  /** Source line number (pocket) or listing line (casio) of the statement last run. */
  get currentLine(): number {
    return this.program.stmts[this.last]?.line ?? 0;
  }

  /** Press EXE: carry on after a PRINT, or enter the INPUT line. */
  exe(): void {
    if (this.state === 'exe') {
      this.state = 'running';
      this.fresh = true;
    } else if (this.state === 'input' && this.inputTarget) {
      const t = this.inputTarget;
      const isStr = (t.k === 'var' || t.k === 'arr') && t.name.endsWith('$');
      if (!isStr && (this.typing.trim() === '' || Number.isNaN(Number(this.typing)))) {
        this.typing = '';
        this.drawInput();
        return;
      }
      this.assign(t, isStr ? this.typing : Number(this.typing));
      this.typing = '';
      this.inputTarget = undefined;
      this.state = 'running';
      this.fresh = true;
    }
  }

  /** Type a character at an INPUT prompt (or rub one out with '\b'). */
  type(ch: string): void {
    if (this.state !== 'input') return;
    if (ch === '\b') this.typing = this.typing.slice(0, -1);
    else if (this.typing.length < 12) this.typing += ch;
    this.drawInput();
  }

  /** Run for dt seconds at the given speed (statements per second). Returns statements run. */
  run(dt: number, speed: number): number {
    if (this.state === 'waiting') {
      this.waitTime -= dt;
      if (this.waitTime > 0) return 0;
      this.state = 'running';
      this.fresh = true;
    }
    if (this.state !== 'running') return 0;
    let budget = Math.max(1, Math.round(speed * dt + this.carry));
    this.carry = speed * dt + this.carry - budget;
    let ran = 0;
    try {
      while (budget-- > 0 && this.state === 'running') {
        this.step();
        ran++;
      }
    } catch (e) {
      if (!(e instanceof BasicError)) throw e;
      e.line = this.program.stmts[this.last]?.line ?? 0;
      this.error = e;
      this.state = 'error';
      this.host.lcd.clear();
      this.host.lcd.cursor(0, 0);
      this.host.lcd.write(errorText(this.program.dialect, e));
    }
    return ran;
  }
  private carry = 0;

  private step(): void {
    const prog = this.program;
    if (this.pc >= prog.stmts.length) {
      this.state = 'ended';
      return;
    }
    const s = prog.stmts[this.pc]!;
    this.last = this.pc;
    this.pc++;
    this.count++;
    switch (s.k) {
      case 'rem':
      case 'lbl':
      case 'do':
      case 'ifend':
        return;
      case 'let':
        return this.assign(s.target, this.eval(s.e));
      case 'print':
        return this.print(s.items, s.trailing);
      case 'input': {
        const lcd = this.host.lcd;
        if (this.fresh) {
          lcd.clear();
          lcd.cursor(0, 0);
        }
        this.inputPrompt = `${s.prompt ?? ''}?`;
        this.inputAt = lcd.cursorX;
        this.inputTarget = s.target;
        this.typing = '';
        this.state = 'input';
        this.drawInput();
        return;
      }
      case 'if': {
        const ok = truthy(this.eval(s.cond));
        if (ok && s.then !== undefined) this.jumpLine(s.then);
        else if (!ok) this.skipLine(s.line);
        return;
      }
      case 'goto':
        if (typeof s.target === 'number') return this.jumpLine(s.target);
        if (!prog.labels.has(s.target)) throw new BasicError(4, `no Lbl ${s.target}`);
        this.pc = prog.labels.get(s.target)!;
        return;
      case 'gosub':
        if (this.gosubs.length >= 10) throw new BasicError(7, 'too many GOSUBs');
        this.gosubs.push({ ret: this.pc, fors: this.fors.length });
        return this.jumpLine(s.target);
      case 'return': {
        const r = this.gosubs.pop();
        if (!r) {
          if (prog.dialect === 'casio') return void (this.state = 'ended');
          throw new BasicError(7, 'RETURN without GOSUB');
        }
        this.pc = r.ret;
        this.fors.length = Math.min(this.fors.length, r.fors);
        return;
      }
      case 'end':
        this.state = 'ended';
        return;
      case 'for': {
        const from = this.numberOf(s.from);
        const to = this.numberOf(s.to);
        const step = s.step ? this.numberOf(s.step) : 1;
        this.nums.set(s.name, from);
        if (prog.dialect === 'casio') {
          // Casio skips a loop that would not run at all.
          if ((step >= 0 && from > to) || (step < 0 && from < to)) return void (this.pc = s.next);
        }
        const existing = this.fors.findIndex((f) => f.name === s.name);
        if (existing >= 0) this.fors.length = existing;
        if (this.fors.length >= 8) throw new BasicError(7, 'too many FORs');
        this.fors.push({ name: s.name, head: this.last, to, step, body: this.pc });
        return;
      }
      case 'next': {
        let i = this.fors.length - 1;
        if (s.name !== undefined) while (i >= 0 && this.fors[i]!.name !== s.name) i--;
        if (i < 0) throw new BasicError(7, 'NEXT without FOR');
        const f = this.fors[i]!;
        this.fors.length = i + 1;
        const v = this.num(f.name) + f.step;
        this.nums.set(f.name, v);
        if ((f.step >= 0 && v <= f.to) || (f.step < 0 && v >= f.to)) this.pc = f.body;
        else this.fors.pop();
        return;
      }
      case 'wait':
        this.waitFor = Math.max(0, this.numberOf(s.e)) / 64;
        return;
      case 'beep':
        this.host.beep(s.e ? this.numberOf(s.e) : 0);
        return;
      case 'cls':
        this.host.lcd.clear();
        this.host.lcd.cursor(0, 0);
        this.fresh = true;
        return;
      case 'locate': {
        const x = Math.trunc(this.numberOf(s.x));
        const y = Math.trunc(this.numberOf(s.y));
        const lcd = this.host.lcd;
        if (x < 1 || x > lcd.cols || y < 1 || y > lcd.rows) throw new BasicError(5, 'Locate off screen');
        const v = this.eval(s.e);
        lcd.put(x - 1, y - 1, typeof v === 'number' ? formatNumber(v) : v);
        return;
      }
      case 'disp': {
        const v = this.eval(s.e);
        this.host.lcd.line(typeof v === 'number' ? formatNumber(v) : v);
        return;
      }
      case 'cond':
        if (!truthy(this.eval(s.cond))) this.pc++;
        return;
      case 'ifc':
        if (!truthy(this.eval(s.cond))) this.pc = s.jump;
        return;
      case 'else':
        this.pc = s.jump;
        return;
      case 'while':
        if (!truthy(this.eval(s.cond))) this.pc = s.jump;
        return;
      case 'whileend':
        this.pc = s.head;
        return;
      case 'lpwhile':
        if (truthy(this.eval(s.cond))) this.pc = s.head + 1;
        return;
      case 'isz': {
        const v = this.num(s.name) + (s.dec ? -1 : 1);
        this.nums.set(s.name, v);
        if (v === 0) this.pc++;
        return;
      }
    }
  }

  private inputPrompt = '?';
  private inputAt = 0;
  private drawInput(): void {
    const lcd = this.host.lcd;
    lcd.cursor(this.inputAt, 0);
    const room = Math.max(0, lcd.cols - this.inputAt);
    const text = `${this.inputPrompt}${this.typing}_`;
    lcd.write(text.slice(Math.max(0, text.length - room)).padEnd(room, ' '));
  }

  private print(items: PrintItem[], trailing: boolean): void {
    const lcd = this.host.lcd;
    if (this.fresh) {
      lcd.clear();
      lcd.cursor(0, 0);
    }
    for (const it of items) {
      if (it.k === 'csr') lcd.cursor(Math.max(0, Math.trunc(this.numberOf(it.e))), 0);
      else if (it.k === 'expr') {
        const v = this.eval(it.e);
        lcd.write(typeof v === 'number' ? formatNumber(v) : v);
      }
    }
    if (trailing) {
      this.fresh = false;
      return;
    }
    this.fresh = true;
    // Without a closing ';' the machine stops on the line: until EXE, or for the WAIT time.
    if (this.waitFor > 0) {
      this.state = 'waiting';
      this.waitTime = this.waitFor;
    } else this.state = 'exe';
  }

  private jumpLine(n: number): void {
    const at = this.program.lineIndex.get(n);
    if (at === undefined) throw new BasicError(4, `no line ${n}`);
    this.pc = at;
  }

  /** Skip the rest of a pocket line after a false IF. */
  private skipLine(line: number): void {
    const stmts = this.program.stmts;
    while (this.pc < stmts.length && stmts[this.pc]!.line === line) this.pc++;
  }

  private numberOf(e: Expr): number {
    const v = this.eval(e);
    if (typeof v !== 'number') throw new BasicError(2, 'expected a number');
    return v;
  }

  private alias(name: string, index: number): string {
    const isStr = name.endsWith('$');
    const code = name.charCodeAt(0) + Math.trunc(index);
    if (index < 0 || code > 90) throw new BasicError(6, 'array out of range');
    return String.fromCharCode(code) + (isStr ? '$' : '');
  }

  private listRef(list: number, index: number): { arr: number[]; i: number } {
    const arr = this.lists.get(list);
    const i = Math.trunc(index) - 1;
    if (!arr || i < 0 || i >= arr.length) throw new BasicError(6, `List ${list} has no element ${index}`);
    return { arr, i };
  }

  private assign(t: Target, v: Value): void {
    if (t.k === 'dim') {
      if (typeof v !== 'number' || v < 1 || v > 999) throw new BasicError(5, 'bad Dim');
      this.lists.set(t.list, new Array<number>(Math.trunc(v)).fill(0));
      return;
    }
    if (t.k === 'list') {
      if (typeof v !== 'number') throw new BasicError(2, 'lists hold numbers');
      const r = this.listRef(t.list, this.numberOf(t.index));
      r.arr[r.i] = v;
      return;
    }
    const name = t.k === 'arr' ? this.alias(t.name, this.numberOf(t.index)) : t.name;
    if (name.endsWith('$')) {
      if (typeof v !== 'string') throw new BasicError(2, 'string expected');
      this.strs.set(name, v);
    } else {
      if (typeof v !== 'number') throw new BasicError(2, 'number expected');
      this.nums.set(name, v);
    }
  }

  private eval(e: Expr): Value {
    switch (e.k) {
      case 'num':
      case 'str':
        return e.v;
      case 'var':
        return e.name.endsWith('$') ? (this.strs.get(e.name) ?? '') : this.num(e.name);
      case 'arr': {
        const name = this.alias(e.name, this.numberOf(e.index));
        return name.endsWith('$') ? (this.strs.get(name) ?? '') : this.num(name);
      }
      case 'list': {
        const r = this.listRef(e.list, this.numberOf(e.index));
        return r.arr[r.i]!;
      }
      case 'un': {
        const a = this.eval(e.a);
        if (typeof a !== 'number') throw new BasicError(2, 'expected a number');
        return e.op === '-' ? -a : a === 0 ? 1 : 0;
      }
      case 'bin': {
        const a = this.eval(e.a);
        const b = this.eval(e.b);
        if (['=', '<>', '<', '>', '<=', '>='].includes(e.op)) {
          if (typeof a !== typeof b) throw new BasicError(2, 'cannot compare text and number');
          const c = a < b ? -1 : a > b ? 1 : 0;
          const r = { '=': c === 0, '<>': c !== 0, '<': c < 0, '>': c > 0, '<=': c <= 0, '>=': c >= 0 }[e.op as '='];
          return r ? 1 : 0;
        }
        if (e.op === '+' && typeof a === 'string' && typeof b === 'string') return a + b;
        if (typeof a !== 'number' || typeof b !== 'number') throw new BasicError(2, 'expected numbers');
        switch (e.op) {
          case '+':
            return a + b;
          case '-':
            return a - b;
          case '*':
            return a * b;
          case '/':
            if (b === 0) throw new BasicError(3, 'divide by zero');
            return a / b;
          case '^':
            return a ** b;
          case 'and':
            return a !== 0 && b !== 0 ? 1 : 0;
          case 'or':
            return a !== 0 || b !== 0 ? 1 : 0;
        }
        throw new BasicError(2, `bad operator ${e.op}`);
      }
      case 'fn':
        return this.call(e.name, e.args);
    }
  }

  private call(name: string, args: Expr[]): Value {
    const n = (i: number) => this.numberOf(args[i]!);
    const s = (i: number) => {
      const v = this.eval(args[i]!);
      if (typeof v !== 'string') throw new BasicError(2, 'expected text');
      return v;
    };
    switch (name) {
      case 'RAN':
        return Math.floor(this.random() * 1e10) / 1e10;
      case 'KEY':
        return this.host.key();
      case 'GETKEY':
        return this.host.getkey();
      case 'INT':
        // Pocket INT rounds down; Casio Int cuts toward zero and Intg rounds down.
        return this.program.dialect === 'casio' ? Math.trunc(n(0)) : Math.floor(n(0));
      case 'INTG':
        return Math.floor(n(0));
      case 'ABS':
        return Math.abs(n(0));
      case 'SGN':
        return Math.sign(n(0));
      case 'FRAC': {
        const v = n(0);
        return v - Math.trunc(v);
      }
      case 'SQR':
      case 'SQRT': {
        const v = n(0);
        if (v < 0) throw new BasicError(3, 'square root of a negative');
        return Math.sqrt(v);
      }
      case 'MOD': {
        const b = n(1);
        if (b === 0) throw new BasicError(3, 'MOD by zero');
        const a = n(0);
        return a - b * Math.floor(a / b);
      }
      case 'LEN':
        return s(0).length;
      case 'MID': {
        const str = s(0);
        const at = Math.trunc(n(1));
        if (at < 1) throw new BasicError(5, 'MID starts at 1');
        return args.length > 2 ? str.substr(at - 1, Math.max(0, Math.trunc(n(2)))) : str.slice(at - 1);
      }
      case 'VAL': {
        const v = Number(s(0));
        if (Number.isNaN(v)) throw new BasicError(2, 'VAL of text');
        return v;
      }
      case 'STR':
        return formatNumber(n(0));
      case 'CHR':
        return String.fromCharCode(n(0));
      case 'ASC':
        return s(0).charCodeAt(0) || 0;
    }
    throw new BasicError(2, `unknown function ${name}`);
  }
}

function truthy(v: Value): boolean {
  return typeof v === 'number' ? v !== 0 : v !== '';
}
