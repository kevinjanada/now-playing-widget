import { describe, expect, it } from 'vitest';
import { parseRecentTracks } from '../src/core/parse';
import playing from './fixtures/playing.json';
import idle from './fixtures/idle.json';
import empty from './fixtures/empty.json';
import single from './fixtures/single-object.json';
import placeholder from './fixtures/placeholder-art.json';
import error200 from './fixtures/error-200.json';

describe('parseRecentTracks', () => {
  it('picks the now-playing item', () => {
    expect(parseRecentTracks(playing)).toEqual({
      title: 'Midnight City',
      artist: 'M83',
      album: "Hurry Up, We're Dreaming",
      artUrl: 'https://lastfm.freetls.fastly.net/i/u/300x300/abc.jpg',
      url: 'https://www.last.fm/music/M83/_/Midnight+City',
      nowPlaying: true,
      source: 'lastfm',
    });
  });

  it('idle track has playedAt from date.uts', () => {
    const t = parseRecentTracks(idle)!;
    expect(t.nowPlaying).toBe(false);
    expect(t.playedAt).toEqual(new Date(1797465600 * 1000));
  });

  it('empty → null', () => {
    expect(parseRecentTracks(empty)).toBeNull();
  });

  it('single object track is accepted', () => {
    expect(parseRecentTracks(single)!.title).toBe('Digital Love');
  });

  it('placeholder art and empty album → undefined', () => {
    const t = parseRecentTracks(placeholder)!;
    expect(t.artUrl).toBeUndefined();
    expect(t.album).toBeUndefined();
  });

  it('Last.fm error object → NowPlayingError lastfm with code', () => {
    expect(() => parseRecentTracks(error200)).toThrow(
      expect.objectContaining({ kind: 'lastfm', code: 6, message: 'User not found' }),
    );
  });

  it('malformed shape → NowPlayingError response', () => {
    for (const bad of [null, 'x', {}, { recenttracks: {} }]) {
      expect(() => parseRecentTracks(bad)).toThrow(expect.objectContaining({ kind: 'response' }));
    }
  });

  it('non-http art url is dropped', () => {
    const clone = structuredClone(idle);
    for (const img of clone.recenttracks.track[0].image) img['#text'] = 'javascript:alert(1)';
    expect(parseRecentTracks(clone)!.artUrl).toBeUndefined();
  });

  it('falls back to a non-extralarge image when extralarge is empty', () => {
    const clone = structuredClone(idle);
    clone.recenttracks.track[0].image[1]['#text'] = '';
    expect(parseRecentTracks(clone)!.artUrl).toBe('https://lastfm.freetls.fastly.net/i/u/34s/def.jpg');
  });
});
