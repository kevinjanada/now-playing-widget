import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseListenBrainz, buildListenBrainzUrls } from '../src/core/listenbrainz';
import { getNowPlaying } from '../src/core/fetch';
import playingNow from './fixtures/lb-playing-now.json';
import playingNowEmpty from './fixtures/lb-playing-now-empty.json';
import listens from './fixtures/lb-listens.json';
import listensEmpty from './fixtures/lb-listens-empty.json';
import unmapped from './fixtures/lb-listens-unmapped.json';
import notFound from './fixtures/lb-404.json';

describe('parseListenBrainz', () => {
  it('playing-now listen → nowPlaying track linking to its origin, YouTube thumbnail first', () => {
    expect(parseListenBrainz(playingNow, true)).toEqual({
      title: 'Midnight City',
      artist: 'M83',
      album: "Hurry Up, We're Dreaming",
      artUrl: 'https://i.ytimg.com/vi/dX3k_QDnzHE/mqdefault.jpg',
      url: 'https://music.youtube.com/watch?v=dX3k_QDnzHE',
      nowPlaying: true,
      source: 'listenbrainz',
    });
  });

  it('recent listen → idle track with playedAt and mapped cover art', () => {
    expect(parseListenBrainz(listens, false)).toEqual({
      title: 'Digital Love',
      artist: 'Daft Punk',
      album: 'Discovery',
      artUrl: 'https://coverartarchive.org/release/c0ffee00-0000-4000-8000-000000000003/12345678901-250.jpg',
      url: 'https://listenbrainz.org/user/rj/',
      nowPlaying: false,
      playedAt: new Date(1797465600 * 1000),
      source: 'listenbrainz',
    });
  });

  it('empty payload → null', () => {
    expect(parseListenBrainz(playingNowEmpty, true)).toBeNull();
    expect(parseListenBrainz(listensEmpty, false)).toBeNull();
  });

  it('unmapped listen with empty release → no album; art from release_mbid', () => {
    const t = parseListenBrainz(unmapped, false)!;
    expect(t.album).toBeUndefined();
    expect(t.artUrl).toBe('https://coverartarchive.org/release/a1b2c3d4-0000-4000-8000-000000000001/front-250');
  });

  it('no release id at all → no art', () => {
    const clone = structuredClone(unmapped) as { payload: { listens: Array<{ track_metadata: { additional_info: Record<string, unknown> } }> } };
    delete clone.payload.listens[0].track_metadata.additional_info.release_mbid;
    expect(parseListenBrainz(clone, false)!.artUrl).toBeUndefined();
  });

  it('a non-UUID release id is never put in a URL', () => {
    const clone = structuredClone(unmapped) as { payload: { listens: Array<{ track_metadata: { additional_info: Record<string, unknown> } }> } };
    clone.payload.listens[0].track_metadata.additional_info.release_mbid = '../../evil';
    expect(parseListenBrainz(clone, false)!.artUrl).toBeUndefined();
  });

  it('non-http origin_url falls back to the ListenBrainz profile', () => {
    const clone = structuredClone(playingNow) as { payload: { listens: Array<{ track_metadata: { additional_info: Record<string, unknown> } }> } };
    clone.payload.listens[0].track_metadata.additional_info.origin_url = 'javascript:alert(1)';
    expect(parseListenBrainz(clone, true)!.url).toBe('https://listenbrainz.org/user/rj/');
  });

  describe('link', () => {
    type Clone = { payload: { listens: Array<{ track_metadata: Record<string, unknown> & { additional_info: Record<string, unknown> } }> } };
    const withOrigin = (origin: string, meta: Record<string, string> = {}): Clone => {
      const clone = structuredClone(playingNow) as Clone;
      Object.assign(clone.payload.listens[0].track_metadata, meta);
      clone.payload.listens[0].track_metadata.additional_info.origin_url = origin;
      return clone;
    };

    it('a YouTube Music playlist page → YouTube Music search for the song', () => {
      const t = parseListenBrainz(withOrigin('https://music.youtube.com/playlist?list=OLAK5uy_x'), true)!;
      expect(t.url).toBe('https://music.youtube.com/search?q=M83%20Midnight%20City');
    });

    it('a YouTube Music channel page → search, with the query URL-encoded', () => {
      const t = parseListenBrainz(
        withOrigin('https://music.youtube.com/@LArc-en-Ciel', { artist_name: "L'Arc~en~Ciel", track_name: 'New World & more' }),
        true,
      )!;
      expect(t.url).toBe("https://music.youtube.com/search?q=L'Arc~en~Ciel%20New%20World%20%26%20more");
    });

    it('a watch link stays a direct link to the song', () => {
      const t = parseListenBrainz(withOrigin('https://music.youtube.com/watch?v=dX3k_QDnzHE&list=OLAK5uy_x'), true)!;
      expect(t.url).toBe('https://music.youtube.com/watch?v=dX3k_QDnzHE&list=OLAK5uy_x');
    });

    it('a page on another player is kept as is', () => {
      const t = parseListenBrainz(withOrigin('https://open.spotify.com/album/abc'), true)!;
      expect(t.url).toBe('https://open.spotify.com/album/abc');
    });
  });

  it('ListenBrainz error object → NowPlayingError listenbrainz with code', () => {
    expect(() => parseListenBrainz(notFound, false)).toThrow(
      expect.objectContaining({ kind: 'listenbrainz', code: 404, message: 'Cannot find user: rj' }),
    );
  });

  it('malformed shape → NowPlayingError response', () => {
    for (const bad of [null, 'x', {}, { payload: {} }]) {
      expect(() => parseListenBrainz(bad, false)).toThrow(expect.objectContaining({ kind: 'response' }));
    }
  });
});

describe('buildListenBrainzUrls', () => {
  it('uses the public API and encodes the username', () => {
    expect(buildListenBrainzUrls({ username: 'a b/c', source: 'listenbrainz' })).toEqual({
      playingNow: 'https://api.listenbrainz.org/1/user/a%20b%2Fc/playing-now',
      listens: 'https://api.listenbrainz.org/1/user/a%20b%2Fc/listens?count=1',
    });
  });

  it('endpoint replaces the base, with or without a trailing slash', () => {
    expect(buildListenBrainzUrls({ username: 'rj', source: 'listenbrainz', endpoint: 'https://proxy.example/lb' }).listens).toBe(
      'https://proxy.example/lb/user/rj/listens?count=1',
    );
  });

  it('needs only a username (no key)', () => {
    expect(() => buildListenBrainzUrls({ username: '', source: 'listenbrainz' })).toThrow(expect.objectContaining({ kind: 'config' }));
  });
});

describe('getNowPlaying with ListenBrainz', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  const respond = (byUrl: Record<string, [number, unknown]>) =>
    fetchMock.mockImplementation(async (url: string) => {
      const key = Object.keys(byUrl).find((k) => url.includes(k))!;
      const [status, body] = byUrl[key];
      return { ok: status < 400, status, json: async () => body };
    });

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('is the default when no api key is given', async () => {
    respond({ 'playing-now': [200, playingNow] });
    const t = await getNowPlaying({ username: 'rj' });
    expect(t).toMatchObject({ title: 'Midnight City', nowPlaying: true, source: 'listenbrainz' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to the latest listen when nothing is playing', async () => {
    respond({ 'playing-now': [200, playingNowEmpty], listens: [200, listens] });
    const t = await getNowPlaying({ username: 'rj', source: 'listenbrainz' });
    expect(t).toMatchObject({ title: 'Digital Love', nowPlaying: false });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('no listens at all → null', async () => {
    respond({ 'playing-now': [200, playingNowEmpty], listens: [200, listensEmpty] });
    expect(await getNowPlaying({ username: 'rj' })).toBeNull();
  });

  it('unknown user → listenbrainz error 404', async () => {
    respond({ 'playing-now': [404, notFound] });
    await expect(getNowPlaying({ username: 'rj' })).rejects.toMatchObject({ kind: 'listenbrainz', code: 404 });
  });

  it('rate limited (429 HTML) → http error', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 429, json: async () => { throw new SyntaxError('bad json'); } });
    await expect(getNowPlaying({ username: 'rj' })).rejects.toMatchObject({ kind: 'http', code: 429 });
  });

  it('an api key without a source still means Last.fm', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ recenttracks: { track: [] } }) });
    await getNowPlaying({ username: 'rj', apiKey: 'K' });
    expect(String(fetchMock.mock.calls[0][0])).toContain('ws.audioscrobbler.com');
  });
});
