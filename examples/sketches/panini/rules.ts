import {
  type Code, type Token, code, codeLabel, covers, expand, isJoint, isVowel, longOf, mannerGap, matras, place, roman, savarna, shortOf,
} from './sounds';

/**
 * The machine: rules in the shape Pāṇini gave them, run over words.
 *
 * A rule names its sounds by case ending (1.1.49, 1.1.66, 1.1.67): the sound
 * replaced is in the genitive ("in place of"), what it must stand before in
 * the locative, what it must follow in the ablative, and the replacement in
 * the nominative. iK-aḥ yaṆ aC-i: in place of iK, yaṆ, before aC.
 */
export interface Rule {
  /** Only after one of these (ablative). */
  after?: Code;
  /** In place of these (genitive). */
  target?: Code;
  /** Only at the end of a word (padānta). */
  end?: boolean;
  /** Only before one of these (locative). */
  before?: Code;
  /** Put these (nominative). */
  put?: Code;
  /** One sound replaces both the target and the sound after it (6.1.84). Needs `before`. */
  fuse?: boolean;
}

/**
 * How the rules run.
 * open: any rule, as often as it applies; where two want the same place the lower one wins (1.4.2 as tradition reads it).
 * tape: each rule once, top to bottom; a rule never sees what a later one did (8.2.1).
 */
export type Mode = 'open' | 'tape';

export interface Step {
  /** Index of the rule that acted. */
  rule: number;
  /** The word after it acted. */
  tokens: Token[];
  /** Rules that wanted the same place and lost. */
  beaten: number[];
}

export interface Derivation {
  input: Token[];
  steps: Step[];
  output: string;
  /** The rules never settled. */
  jammed: boolean;
}

export const isComplete = (r: Rule): boolean => !!r.target && !!r.put && (!r.fuse || !!r.before);

function neighbour(t: readonly Token[], i: number, dir: 1 | -1): number {
  let j = i + dir;
  while (j >= 0 && j < t.length && isJoint(t[j]!)) j += dir;
  return j >= 0 && j < t.length ? j : -1;
}

const contextFits = (c: Code, target: Token, s: Token): boolean => (c.kind === 'name' ? c.name === 'savarṇa' && savarna(target, s) : covers(c, s));

const GUNA: Record<string, Token[]> = { a: ['a'], i: ['e'], u: ['o'], ṛ: ['a', 'r'], ḷ: ['a', 'l'], e: ['e'], ai: ['e'], o: ['o'], au: ['o'] };
const VRDDHI: Record<string, Token[]> = { a: ['ā'], i: ['ai'], u: ['au'], ṛ: ['ā', 'r'], ḷ: ['ā', 'l'], e: ['ai'], ai: ['ai'], o: ['au'], au: ['au'] };
const DIPHTHONG: Record<string, Token[]> = { e: ['a', 'y'], o: ['a', 'v'], ai: ['ā', 'y'], au: ['ā', 'v'] };

/**
 * What replaces `x` (or `x` and `y` fused). Among several candidates the one
 * nearest in the mouth is taken (1.1.50); if none shares the sound's place,
 * lists of equal length are matched in order (1.3.10). Undefined: no fit, so
 * the rule does not act.
 */
export function replacement(rule: Rule, x: Token, y?: Token): Token[] | undefined {
  const put = rule.put!;
  // A fused pair with a in it takes its colour from the other vowel: a + i makes e.
  const model = y !== undefined && shortOf(y) !== 'a' ? y : x;
  if (put.kind === 'name') {
    if (put.name === 'guṇa') return GUNA[shortOf(model)];
    if (put.name === 'vṛddhi') return VRDDHI[shortOf(model)];
    if (put.name === 'ay av āy āv') return DIPHTHONG[x];
    if (put.name === 'dīrgha') {
      const l = longOf(x);
      return l ? [l] : undefined;
    }
    return undefined;
  }
  const options = expand(put);
  if (options.length === 1) return options;
  if (options.includes(model)) return [model];
  const near = options.filter((o) => place(o) === place(model)).sort((a, b) => mannerGap(model, a) - mannerGap(model, b));
  if (near.length) return [near[0]!];
  const from = expand(rule.target!);
  const at = from.indexOf(shortOf(x));
  return from.length === options.length && at >= 0 ? [options[at]!] : undefined;
}

/** Try one rule on the sound at `i`. Returns the new word and where to read on, or undefined if the rule does not act. */
export function applyAt(rule: Rule, t: readonly Token[], i: number): { tokens: Token[]; next: number } | undefined {
  const x = t[i]!;
  if (!isComplete(rule) || isJoint(x) || !covers(rule.target!, x)) return undefined;
  if (rule.end && i + 1 < t.length && t[i + 1] !== '+') return undefined;
  const n = neighbour(t, i, 1);
  if (rule.before && (n < 0 || !contextFits(rule.before, x, t[n]!))) return undefined;
  const p = neighbour(t, i, -1);
  if (rule.after && (p < 0 || !contextFits(rule.after, x, t[p]!))) return undefined;
  const out = replacement(rule, x, rule.fuse ? t[n]! : undefined);
  if (!out) return undefined;
  if (!rule.fuse && out.length === 1 && out[0] === x) return undefined;
  return { tokens: [...t.slice(0, i), ...out, ...t.slice(rule.fuse ? n + 1 : i + 1)], next: i + out.length };
}

const MAX_STEPS = 24;

export function derive(input: readonly Token[], rules: readonly Rule[], mode: Mode): Derivation {
  let t = [...input];
  const steps: Step[] = [];
  let jammed = false;
  if (mode === 'tape') {
    rules.forEach((rule, r) => {
      for (let i = 0; i < t.length; ) {
        const hit = applyAt(rule, t, i);
        if (!hit) {
          i++;
          continue;
        }
        t = hit.tokens;
        i = hit.next;
        steps.push({ rule: r, tokens: t, beaten: [] });
      }
    });
  } else {
    for (;;) {
      let acted = false;
      for (let i = 0; i < t.length && !acted; i++) {
        const able = rules.flatMap((r, k) => (applyAt(r, t, i) ? [k] : []));
        const win = able.pop();
        if (win === undefined) continue;
        t = applyAt(rules[win]!, t, i)!.tokens;
        steps.push({ rule: win, tokens: t, beaten: able });
        acted = true;
      }
      if (!acted) break;
      if (steps.length >= MAX_STEPS) {
        jammed = true;
        break;
      }
    }
  }
  return { input: [...input], steps, output: roman(t), jammed };
}

// ---------------------------------------------------------------- length

const CODE_FIELDS = ['after', 'target', 'put', 'before'] as const;
export type CodeField = (typeof CODE_FIELDS)[number];

/** A part said in the rule just above carries down unsaid (anuvṛtti), so it weighs nothing. */
export function isCarried(rules: readonly Rule[], i: number, field: CodeField): boolean {
  const here = rules[i]?.[field];
  const above = rules[i - 1]?.[field];
  return !!here && !!above && codeLabel(here) === codeLabel(above);
}

/** Length of one rule in mātrās. Word end and fusion are section headings in the grammar, so they are free. */
export function ruleWeight(rules: readonly Rule[], i: number): number {
  let n = 0;
  for (const f of CODE_FIELDS) {
    const c = rules[i]![f];
    if (c && !isCarried(rules, i, f)) n += matras(codeLabel(c));
  }
  return n;
}

export const weight = (rules: readonly Rule[]): number => rules.reduce((n, _, i) => n + ruleWeight(rules, i), 0);

// ---------------------------------------------------------------- printing

/** Case endings: gen(itive) for the target, loc(ative) before, abl(ative) after, nom(inative) for the replacement. */
function decline(c: Code, kase: 'gen' | 'loc' | 'abl' | 'nom'): string {
  const s = codeLabel(c);
  if (c.kind === 'name') {
    if (c.name === 'ay av āy āv') return 'ay-av-āy-āv-aḥ';
    return s + { gen: '-sya', loc: '-e', abl: '-āt', nom: '-ḥ' }[kase];
  }
  if (kase === 'nom') return s;
  if (c.kind === 'varga') return s + { gen: '-oḥ', loc: '-au', abl: '-oḥ' }[kase];
  if (c.kind === 'one' && isVowel(c.sound)) return `${s}-kāra${{ gen: '-sya', loc: '-e', abl: '-āt' }[kase]}`;
  return s + { gen: '-aḥ', loc: '-i', abl: '-aḥ' }[kase];
}

/** The rule as a sūtra, before its sounds are run together. Carried parts are in brackets. */
export function sutra(rules: readonly Rule[], i: number): string {
  const r = rules[i]!;
  const part = (f: CodeField, kase: 'gen' | 'loc' | 'abl' | 'nom') => {
    const c = r[f];
    if (!c) return [];
    const s = decline(c, kase);
    return [isCarried(rules, i, f) ? `(${s})` : s];
  };
  return [...part('after', 'abl'), ...part('target', 'gen'), ...part('put', 'nom'), ...(r.end ? ['(ante)'] : []), ...part('before', 'loc'), ...(r.fuse ? ['(ekaḥ)'] : [])].join(' ');
}

/** The rule in English. */
export function english(r: Rule): string {
  const s = (c?: Code) => (c ? codeLabel(c) : '...');
  return [
    r.after ? `after ${s(r.after)}, ` : '',
    `in place of ${s(r.target)}`,
    r.end ? ' at a word end' : '',
    r.before ? (r.before.kind === 'name' ? ` before a like sound` : ` before ${s(r.before)}`) : '',
    `, put ${s(r.put)}`,
    r.fuse ? ' for both' : '',
  ].join('');
}

/** Shorthand for writing rules down: rule('iK', 'yaṆ', { before: 'aC' }). */
export function rule(target: string, put: string, o: { before?: string; after?: string; end?: boolean; fuse?: boolean } = {}): Rule {
  return {
    ...(o.after ? { after: code(o.after) } : {}),
    target: code(target),
    ...(o.end ? { end: true } : {}),
    ...(o.before ? { before: code(o.before) } : {}),
    put: code(put),
    ...(o.fuse ? { fuse: true } : {}),
  };
}
