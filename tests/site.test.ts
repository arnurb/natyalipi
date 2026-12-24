import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { bar, dailyChart, duration, itemTable, parseAuthHash } from '../examples/admin/view';
import { hasBackend, readConfig } from '../examples/site/config';
import { Likes, likeLabel } from '../examples/site/likes';
import { authHeaders } from '../examples/site/supabase';

const cfg = { supabaseUrl: 'https://x.supabase.co', supabaseKey: 'anon' };

function store() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

function fakeFetch(handler: (name: string, body: Record<string, unknown>) => unknown, status = 200) {
  return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const name = String(url).split('/rpc/')[1]!;
    const out = handler(name, JSON.parse(String(init?.body ?? '{}')));
    return new Response(JSON.stringify(out), { status });
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

describe('site config', () => {
  it('is off when nothing is set', () => {
    const c = readConfig({});
    expect(c).toEqual({ goatcounter: undefined, supabaseUrl: undefined, supabaseKey: undefined });
    expect(hasBackend(c)).toBe(false);
  });

  it('trims values and the trailing slash', () => {
    const c = readConfig({ VITE_GOATCOUNTER: ' forge ', VITE_SUPABASE_URL: 'https://x.supabase.co/', VITE_SUPABASE_ANON_KEY: 'k' });
    expect(c).toEqual({ goatcounter: 'forge', supabaseUrl: 'https://x.supabase.co', supabaseKey: 'k' });
    expect(hasBackend(c)).toBe(true);
  });
});

describe('likes', () => {
  it('does nothing without a backend', async () => {
    const f = fakeFetch(() => []);
    const likes = new Likes({}, store(), f);
    expect(likes.enabled).toBe(false);
    await likes.load();
    await likes.toggle('pong');
    expect(f).not.toHaveBeenCalled();
  });

  it('loads counts and stores nothing until the first like', async () => {
    const s = store();
    const likes = new Likes(cfg, s, fakeFetch(() => [{ item: 'pong', likes: 4 }]));
    expect(likes.count('pong')).toBeUndefined();
    await likes.load();
    expect(likes.count('pong')).toBe(4);
    expect(likes.count('orbkeep')).toBe(0);
    expect(s.m.size).toBe(0);
  });

  it('likes and unlikes with one visitor id, using the server count', async () => {
    const s = store();
    const calls: Record<string, unknown>[] = [];
    const f = fakeFetch((name, body) => {
      calls.push(body);
      return name === 'set_like' ? (body.p_liked ? 7 : 6) : [];
    });
    const likes = new Likes(cfg, s, f, () => 'id-1');
    let changes = 0;
    likes.onChange(() => changes++);
    await likes.toggle('pong');
    expect(likes.isLiked('pong')).toBe(true);
    expect(likes.count('pong')).toBe(7);
    await likes.toggle('pong');
    expect(likes.isLiked('pong')).toBe(false);
    expect(calls).toEqual([
      { p_item: 'pong', p_visitor: 'id-1', p_liked: true },
      { p_item: 'pong', p_visitor: 'id-1', p_liked: false },
    ]);
    expect(s.getItem('asciiforge.visitor')).toBe('id-1');
    expect(JSON.parse(s.getItem('asciiforge.liked')!)).toEqual([]);
    expect(changes).toBe(4);
    // Liked state survives a reload.
    await likes.toggle('wickrun');
    expect(new Likes(cfg, s, f).isLiked('wickrun')).toBe(true);
  });

  it('rolls back when saving fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const likes = new Likes(cfg, store(), fakeFetch(() => ({ message: 'boom' }), 500), () => 'id');
    await likes.toggle('pong');
    expect(likes.isLiked('pong')).toBe(false);
    expect(likes.count('pong')).toBe(0);
  });

  it('labels the button', () => {
    expect(likeLabel(undefined, false)).toBe('[ ♡ like ]');
    expect(likeLabel(0, false)).toBe('[ ♡ like ]');
    expect(likeLabel(12, true)).toBe('[ ♥ 12 ]');
  });
});

describe('supabase headers', () => {
  it('never sends a publishable key as a bearer token', () => {
    expect(authHeaders('sb_publishable_abc')).toEqual({ apikey: 'sb_publishable_abc', 'content-type': 'application/json' });
    expect(authHeaders('sb_publishable_abc', 'user-jwt').authorization).toBe('Bearer user-jwt');
  });
  it('keeps legacy anon JWT keys working', () => {
    expect(authHeaders('eyJhbGciOi.x.y').authorization).toBe('Bearer eyJhbGciOi.x.y');
  });
});

describe('admin view', () => {
  it('reads the magic-link redirect', () => {
    expect(parseAuthHash('', 0)).toBeNull();
    expect(parseAuthHash('#access_token=abc&expires_in=60&type=magiclink', 1000)).toEqual({ token: 'abc', expiresAt: 61_000 });
    expect(parseAuthHash('#error=access_denied&error_description=Email+link+is+invalid')).toEqual({ error: 'Email link is invalid' });
  });

  it('draws bars, durations and the daily chart', () => {
    expect(bar(0, 10, 10)).toBe('');
    expect(bar(1, 100, 10)).toBe('#');
    expect(bar(10, 10, 10)).toBe('##########');
    expect(duration(null)).toBe('-');
    expect(duration(42)).toBe('42s');
    expect(duration(125)).toBe('2m 05s');
    expect(duration(3720)).toBe('1h 02m');
    const lines = dailyChart([{ day: '2026-12-05', plays: 4, likes: 1 }, { day: '2026-12-06', plays: 2, likes: 0 }], 3, new Date('2026-12-06T12:00:00Z'), 4);
    expect(lines).toEqual(['12-04         0', '12-05 ####    4  +1 ♥', '12-06 ##      2']);
  });

  it('lays out the per-game table', () => {
    const rows = itemTable([{ item: 'glyph-raid', likes: 3, plays: 8, new_likes: 2, avg_seconds: 95 }]);
    expect(rows[2]).toContain('Glyph raid');
    expect(rows[2]).toContain('+2');
    expect(rows[2]).toContain('1m 35s');
  });
});

describe('supabase schema', () => {
  const sql = readFileSync(resolve(__dirname, '../supabase/schema.sql'), 'utf8');
  it('locks the tables and keeps admin stats away from anon', () => {
    for (const t of ['likes', 'events', 'admins']) expect(sql).toMatch(new RegExp(`alter table public\\.${t}\\s+enable row level security`));
    expect(sql).toMatch(/revoke all on function public\.admin_stats\(integer\) from public, anon/);
    expect(sql).not.toMatch(/create policy/i);
    expect(sql).not.toMatch(/@[a-z0-9-]+\.[a-z]{2,}'\)/i);
  });

  it('rate-limits every public write and hides the throttle from visitors', () => {
    const body = (fn: string) => sql.slice(sql.indexOf(`function public.${fn}(`), sql.indexOf('$$;', sql.indexOf(`function public.${fn}(`)));
    for (const fn of ['set_like', 'log_event']) {
      expect(body(fn)).toMatch(/perform throttle_hit\('[a-z]+', \d+,/);
      expect(body(fn)).toMatch(/perform throttle_hit\('[a-z]+-all', \d+, interval '[^']+', true\)/);
    }
    expect(sql).toMatch(/alter table public\.throttle\s+enable row level security/);
    expect(sql).toMatch(/revoke all on function public\.throttle_hit\(text, integer, interval, boolean\) from public, anon, authenticated/);
    expect(sql).toMatch(/revoke all on function public\.caller_key\(\) from public, anon, authenticated/);
    // The first x-forwarded-for entry is client-controlled, so never key on it.
    expect(body('caller_key')).toContain('cf-connecting-ip');
    expect(body('caller_key')).toContain('array_length(xff, 1)');
  });
});

describe('repo guardrails', () => {
  const read = (f: string) => readFileSync(resolve(__dirname, '..', f), 'utf8');
  const workflows = readdirSync(resolve(__dirname, '../.github/workflows')).map((f) => `.github/workflows/${f}`);
  it('never runs fork code with secrets or write tokens', () => {
    for (const f of workflows) {
      const y = read(f);
      expect(y, f).not.toMatch(/pull_request_target|workflow_run/);
      expect(y, f).toMatch(/^permissions:\n {2}contents: read$/m);
      expect(y, f).toContain('persist-credentials: false');
    }
  });
  it('deploys Pages only from main', () => {
    const y = read('.github/workflows/pages.yml');
    expect(y).toMatch(/on:\n {2}push:\n {4}branches: \[main\]\n {2}workflow_dispatch:\n\n/);
    expect(y).toContain("if: github.ref == 'refs/heads/main'");
  });
  it('publishes to npm only from version tags, with the token in one place', () => {
    const y = read('.github/workflows/release.yml');
    expect(y).toMatch(/^on:\n {2}push:\n {4}tags: \['\[0-9\]\*', 'v\[0-9\]\*'\]\n\n/m);
    expect(y).not.toMatch(/pull_request|branches|workflow_dispatch/);
    expect(y).toContain('Tag matches package.json version');
    expect(y).toContain('npm publish --provenance');
    expect(y).toContain('id-token: write');
    for (const f of workflows) {
      expect(read(f), f).not.toMatch(/PYPI_[A-Z_]*TOKEN/);
      if (!f.endsWith('/release.yml')) expect(read(f), f).not.toMatch(/NPM_TOKEN|NODE_AUTH_TOKEN|npm publish/);
    }
  });
  it('publishes the RL package to PyPI only from rl-v tags, with matching versions', () => {
    const y = read('.github/workflows/release-rl.yml');
    expect(y).toMatch(/^on:\n {2}push:\n {4}tags: \['rl-v\[0-9\]\*'\]\n\n/m);
    expect(y).not.toMatch(/pull_request|branches|workflow_dispatch/);
    expect(y).toContain('environment:\n      name: pypi');
    expect(y).toMatch(/pypa\/gh-action-pypi-publish@[0-9a-f]{40}/);
    const version = read('rl/pyproject.toml').match(/^version = "(.+)"$/m)![1];
    expect(read('rl/natyalipi_rl/__init__.py')).toContain(`__version__ = "${version}"`);
  });
  it('ships only the built engine and the natyalipi command in the npm package', () => {
    const pkg = JSON.parse(read('package.json'));
    expect(pkg.private).toBeUndefined();
    expect(pkg.files).toEqual(['lib', 'dist-terminal', 'LICENSE', 'README.md']);
    expect(pkg.bin).toEqual({ natyalipi: 'dist-terminal/natyalipi.mjs' });
    expect(pkg.exports['.']).toEqual({ types: './lib/index.d.ts', import: './lib/index.js' });
    expect(pkg.repository.url).toBe('git+https://github.com/arnurb/natyalipi.git');
    expect(pkg.scripts.prepack).toMatch(/lib:build.*terminal:build/);
    expect(pkg.scripts['terminal:build']).toContain('#!/usr/bin/env node');
  });
  it('tells outside contributors how PRs and security reports work', () => {
    expect(read('CONTRIBUTING.md')).toMatch(/Unsolicited pull requests are closed/);
    expect(read('CONTRIBUTING.md')).toMatch(/community\/README\.md/);
    expect(read('SECURITY.md')).toMatch(/Report a vulnerability/);
  });
});
