import { describe, expect, it } from 'vitest';
import { renderSheet, renderTrigger, statusLabel } from '../src/element/render';
import { STYLES } from '../src/element/styles';
import type { Track } from '../src/core/types';

const now = new Date('2026-12-17T12:00:00Z');
const playing: Track = {
  title: 'Midnight City',
  artist: 'M83',
  album: "Hurry Up, We're Dreaming",
  artUrl: 'https://img.example/abc.jpg',
  url: 'https://www.last.fm/music/M83/_/Midnight+City',
  nowPlaying: true,
  source: 'lastfm',
};
const idle: Track = { ...playing, nowPlaying: false, playedAt: new Date(now.getTime() - 2 * 3_600_000) };

function dom(html: string) {
  const d = document.createElement('div');
  d.innerHTML = html;
  return d;
}
const text = (d: Element | null) => (d?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('statusLabel', () => {
  it('now playing / last played', () => {
    expect(statusLabel(playing, now)).toBe('Now playing');
    expect(statusLabel(idle, now)).toBe('Last played · 2h ago');
  });
});

describe('renderTrigger', () => {
  it('escapes track text', () => {
    const d = dom(renderTrigger('pill', { ...playing, title: '<img src=x onerror=alert(1)>', artist: 'A & "B"' }, now, 'desktop'));
    expect(d.querySelector('img[onerror]')).toBeNull();
    expect(d.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(d.textContent).toContain('A & "B"');
  });

  it('escapes attribute values in aria-label', () => {
    const d = dom(renderTrigger('pill', { ...playing, title: '"><b id=x>' }, now, 'desktop'));
    expect(d.querySelector('#x')).toBeNull();
  });

  it('unsafe track url does not become a link', () => {
    const d = dom(renderTrigger('pill', { ...playing, url: 'javascript:alert(1)' }, now, 'desktop'));
    expect(d.querySelector('a')).toBeNull();
    expect(d.querySelector('[part~=container]')).not.toBeNull();
  });

  it('pill playing has equalizer, title, artist parts', () => {
    const d = dom(renderTrigger('pill', playing, now, 'desktop'));
    expect(d.querySelector('[part~=equalizer]')).not.toBeNull();
    expect(text(d.querySelector('[part~=title]'))).toBe('Midnight City');
    expect(text(d.querySelector('[part~=artist]'))).toBe('M83');
    expect(d.querySelector('[part~=art] img')!.getAttribute('src')).toBe('https://img.example/abc.jpg');
  });

  it('pill idle: no equalizer, "Last played", "· 2h ago"', () => {
    const d = dom(renderTrigger('pill', idle, now, 'desktop'));
    expect(d.querySelector('[part~=equalizer]')).toBeNull();
    expect(text(d)).toBe('Last played Midnight City · 2h ago');
    expect(d.querySelector('[part~=container]')!.classList.contains('idle')).toBe(true);
  });

  it('card shows status label and "artist · album"', () => {
    const p = dom(renderTrigger('card', playing, now, 'desktop'));
    expect(text(p.querySelector('[part~=status]'))).toBe('Now playing');
    expect(text(p.querySelector('.meta'))).toBe("M83 · Hurry Up, We're Dreaming");
    const i = dom(renderTrigger('card', idle, now, 'desktop'));
    expect(text(i.querySelector('[part~=status]'))).toBe('Last played · 2h ago');
  });

  it('card without album shows just the artist', () => {
    const d = dom(renderTrigger('card', { ...playing, album: undefined }, now, 'desktop'));
    expect(text(d.querySelector('.meta'))).toBe('M83');
  });

  it('line playing: "Listening to Midnight City — M83"', () => {
    expect(text(dom(renderTrigger('line', playing, now, 'desktop')))).toBe('Listening to Midnight City — M83');
  });

  it('line idle: "Last played Midnight City — M83 · 2h ago"', () => {
    expect(text(dom(renderTrigger('line', idle, now, 'desktop')))).toBe('Last played Midnight City — M83 · 2h ago');
  });

  it('missing art renders placeholder tile with ♪', () => {
    const art = dom(renderTrigger('pill', { ...playing, artUrl: undefined }, now, 'desktop')).querySelector('[part~=art]')!;
    expect(art.classList.contains('placeholder')).toBe(true);
    expect(text(art)).toBe('♪');
  });

  it('desktop trigger is a link to the track, new tab', () => {
    const a = dom(renderTrigger('card', playing, now, 'desktop')).querySelector('a[part~=container]')!;
    expect(a.getAttribute('href')).toBe(playing.url);
    expect(a.getAttribute('target')).toBe('_blank');
    expect(a.getAttribute('rel')).toContain('noopener');
    expect(a.getAttribute('aria-label')).toBe('Now playing: Midnight City by M83 (opens in a new tab)');
  });
});

describe('renderSheet', () => {
  it('credits the source the data came from', () => {
    expect(text(dom(renderSheet(playing, now)).querySelector('a.via'))).toBe('via Last.fm');
    expect(text(dom(renderSheet({ ...playing, source: 'listenbrainz' }, now)).querySelector('a.via'))).toBe('via ListenBrainz');
  });
});

describe('STYLES', () => {
  it('truncates long text, respects reduced motion and dark mode', () => {
    expect(STYLES).toMatch(/text-overflow:\s*ellipsis/);
    expect(STYLES).toMatch(/prefers-reduced-motion/);
    expect(STYLES).toMatch(/prefers-color-scheme:\s*dark/);
  });

  it('uses every documented CSS variable', () => {
    for (const v of ['--np-bg', '--np-bg-alt', '--np-fg', '--np-muted', '--np-accent', '--np-border', '--np-border-width', '--np-radius', '--np-shadow', '--np-font', '--np-font-display', '--np-z', '--np-inset']) {
      expect(STYLES, v).toContain(`var(${v}`);
    }
  });
});
