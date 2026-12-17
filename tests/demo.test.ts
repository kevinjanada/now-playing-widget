// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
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
      'card:./fixtures/idle.json',
      'card:./fixtures/playing.json',
      'line:./fixtures/idle.json',
      'line:./fixtures/playing.json',
      'pill:./fixtures/idle.json',
      'pill:./fixtures/playing.json',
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

  it('sample-data widgets read the Last.fm-shaped fixtures explicitly', () => {
    for (const el of doc.querySelectorAll('now-playing[endpoint]')) expect(el.getAttribute('source')).toBe('lastfm');
  });

  it('has live-mode inputs with ListenBrainz as the default source', () => {
    expect(doc.querySelector('input#live-user')).not.toBeNull();
    expect(doc.querySelector('input#live-key')).not.toBeNull();
    const source = doc.querySelector('select#live-source')!;
    expect([...source.querySelectorAll('option')].map((o) => o.getAttribute('value'))).toEqual(['listenbrainz', 'lastfm']);
    expect(source.querySelector('option[selected]')?.getAttribute('value')).toBe('listenbrainz');
  });
});
