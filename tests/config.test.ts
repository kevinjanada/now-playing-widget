import { describe, expect, it } from 'vitest';
import { readConfig } from '../src/element/config';

function el(attrs: Record<string, string>) {
  const e = document.createElement('div');
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

describe('readConfig', () => {
  it('defaults', () => {
    expect(readConfig(el({ username: 'rj', 'api-key': 'K' }))).toEqual({
      username: 'rj',
      source: undefined,
      apiKey: 'K',
      endpoint: undefined,
      variant: 'pill',
      mobileVariant: 'pill',
      idle: 'last-played',
      position: 'bottom-right',
      breakpoint: 768,
      interval: 30000,
      artLookup: true,
    });
  });

  it('reads source and ignores junk', () => {
    expect(readConfig(el({ source: 'listenbrainz' })).source).toBe('listenbrainz');
    expect(readConfig(el({ source: 'lastfm' })).source).toBe('lastfm');
    expect(readConfig(el({ source: 'spotify' })).source).toBeUndefined();
  });

  it('art-lookup: on unless "off"', () => {
    expect(readConfig(el({})).artLookup).toBe(true);
    expect(readConfig(el({ 'art-lookup': 'off' })).artLookup).toBe(false);
    expect(readConfig(el({ 'art-lookup': 'musicbrainz' })).artLookup).toBe(true);
  });

  it('card → bar on mobile by default', () => {
    expect(readConfig(el({ variant: 'card' })).mobileVariant).toBe('bar');
  });

  it('line stays line on mobile by default', () => {
    expect(readConfig(el({ variant: 'line' })).mobileVariant).toBe('line');
  });

  it('explicit mobile-variant wins', () => {
    expect(readConfig(el({ variant: 'card', 'mobile-variant': 'line' })).mobileVariant).toBe('line');
  });

  it('junk values fall back', () => {
    expect(
      readConfig(el({ variant: 'huge', 'mobile-variant': 'card', breakpoint: 'abc', interval: '-5', position: 'top', idle: 'x' })),
    ).toMatchObject({ variant: 'pill', mobileVariant: 'pill', breakpoint: 768, interval: 30000, position: 'bottom-right', idle: 'last-played' });
  });

  it('parses numbers and endpoint', () => {
    expect(readConfig(el({ username: 'rj', endpoint: '/lfm', breakpoint: '600', interval: '60000' }))).toMatchObject({
      endpoint: '/lfm',
      apiKey: undefined,
      breakpoint: 600,
      interval: 60000,
    });
  });
});
