// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseListenBrainz } from '../src/core/listenbrainz';
import { parseHTML } from './html';

const html = readFileSync(new URL('../demo/index.html', import.meta.url), 'utf8');
const doc = parseHTML(html);

const ALLOWED: Record<string, string[]> = {
  variant: ['pill', 'card', 'line'],
  'mobile-variant': ['bar', 'pill', 'line'],
  idle: ['last-played', 'hide'],
  position: ['bottom-right', 'bottom-left', 'inline'],
};

describe('demo page', () => {
  it('loads the CDN bundle as a module', () => {
    const s = doc.querySelector('script[src="./now-playing-widget.js"]');
    expect(s?.getAttribute('type')).toBe('module');
  });

  it('shows every variant × state inline from fixtures', () => {
    const inline = [...doc.querySelectorAll('now-playing[position="inline"]')];
    expect(inline).toHaveLength(6);
    const combos = inline.map((e) => `${e.getAttribute('variant')}:${e.getAttribute('endpoint')}`).sort();
    expect(combos).toEqual([
      'card:./fixtures/idle/',
      'card:./fixtures/playing/',
      'line:./fixtures/idle/',
      'line:./fixtures/playing/',
      'pill:./fixtures/idle/',
      'pill:./fixtures/playing/',
    ]);
  });

  it('has one floating instance driven by controls with valid values', () => {
    expect(doc.querySelector('now-playing#floating')).not.toBeNull();
    for (const [attr, allowed] of Object.entries(ALLOWED)) {
      const select = doc.querySelector(`select[data-attr="${attr}"]`);
      expect(select, attr).not.toBeNull();
      const values = [...select!.querySelectorAll('option')].map((o) => o.getAttribute('value'));
      expect(values.length).toBeGreaterThan(0);
      for (const v of values) expect(allowed, `${attr}=${v}`).toContain(v);
    }
  });

  it('declares kevinjanada.com/now-playing-widget/ as its canonical address', () => {
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://kevinjanada.com/now-playing-widget/');
  });

  it('sample-data endpoints hold ListenBrainz-shaped files for user "demo"', () => {
    const endpoints = new Set(
      [...doc.querySelectorAll('now-playing[endpoint]'), ...doc.querySelectorAll('select#sample option')].map(
        (e) => e.getAttribute('endpoint') ?? e.getAttribute('value')!,
      ),
    );
    expect([...endpoints].sort()).toEqual(['./fixtures/idle/', './fixtures/playing/']);
    for (const el of doc.querySelectorAll('now-playing[endpoint]')) expect(el.getAttribute('username')).toBe('demo');
    const read = (dir: string, name: string) =>
      JSON.parse(readFileSync(new URL(`../demo/fixtures/${dir}/user/demo/${name}`, import.meta.url), 'utf8'));
    expect(parseListenBrainz(read('playing', 'playing-now'), true)).toMatchObject({ title: 'Midnight City', artUrl: expect.any(String) });
    expect(parseListenBrainz(read('idle', 'playing-now'), true)).toBeNull();
    expect(parseListenBrainz(read('idle', 'listens'), false)).toMatchObject({ title: 'Digital Love', artUrl: expect.any(String) });
  });

  it('has a username-only live mode (ListenBrainz, no source or key)', () => {
    expect(doc.querySelector('input#live-user')).not.toBeNull();
    expect(doc.querySelector('input#live-key')).toBeNull();
    expect(doc.querySelector('select#live-source')).toBeNull();
    expect(doc.querySelector('now-playing[source], now-playing[api-key]')).toBeNull();
  });
});
