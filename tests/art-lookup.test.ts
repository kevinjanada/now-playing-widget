import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCoverArtCache, lookupCoverArt } from '../src/core/art/lookup';
import { getNowPlaying } from '../src/core/fetch';
import playingNowEmpty from './fixtures/lb-playing-now-empty.json';

const RG = '9a9a9a9a-0000-4000-8000-000000000005';
const ITUNES_ART = 'https://is1-ssl.mzstatic.com/image/thumb/Music/v4/x/jacket.jpg/100x100bb.jpg';
const ITUNES_BIG = 'https://is1-ssl.mzstatic.com/image/thumb/Music/v4/x/jacket.jpg/250x250bb.jpg';
const CAA_ART = `https://coverartarchive.org/release-group/${RG}/front-250`;

const itunesHit = { results: [{ kind: 'song', trackName: 'Midnight City', collectionName: 'Hurry Up', artistName: 'M83', artworkUrl100: ITUNES_ART }] };
const mbHit = {
  recordings: [{ title: 'Midnight City', score: 100, 'artist-credit': [{ name: 'M83' }], releases: [{ title: 'x', status: 'Official', 'release-group': { id: RG, 'primary-type': 'Album' } }] }],
};
const none = { results: [], recordings: [] };

/** Each host answers with a JSON body, or fails with an HTTP status (number) or a network error ('down'). */
type Answer = unknown | number | 'down';
type Hosts = { itunes?: Answer; musicbrainz?: Answer; listenbrainz?: unknown; listens?: unknown };

let fetchMock: ReturnType<typeof vi.fn>;
let hosts: Hosts;
const reply = async (answer: Answer) => {
  if (answer === 'down') throw new TypeError('Failed to fetch');
  if (typeof answer === 'number') return { ok: false, status: answer, json: async () => ({}) };
  return { ok: true, status: 200, json: async () => answer };
};
const calls = (host: string) => fetchMock.mock.calls.filter(([u]) => new URL(u as string).host === host).length;

beforeEach(() => {
  clearCoverArtCache();
  hosts = { itunes: none, musicbrainz: none };
  fetchMock = vi.fn(async (url: string) => {
    const u = new URL(url);
    if (u.host === 'itunes.apple.com') return reply(hosts.itunes);
    if (u.host === 'musicbrainz.org') return reply(hosts.musicbrainz);
    if (u.host === 'coverartarchive.org') return reply({ images: [{ front: true }] });
    return reply(u.pathname.endsWith('/listens') ? hosts.listens : hosts.listenbrainz);
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('lookupCoverArt: iTunes first, then MusicBrainz', () => {
  it('iTunes has it → iTunes cover, MusicBrainz not asked', async () => {
    hosts.itunes = itunesHit;
    expect(await lookupCoverArt('M83', 'Midnight City')).toBe(ITUNES_BIG);
    expect(calls('musicbrainz.org')).toBe(0);
  });

  it('iTunes has no match → MusicBrainz cover', async () => {
    hosts.musicbrainz = mbHit;
    expect(await lookupCoverArt('M83', 'Midnight City')).toBe(CAA_ART);
    expect(calls('itunes.apple.com')).toBe(1);
  });

  it('iTunes fails → MusicBrainz cover, cached for good', async () => {
    vi.useFakeTimers();
    hosts.itunes = 503;
    hosts.musicbrainz = mbHit;
    expect(await lookupCoverArt('M83', 'Midnight City')).toBe(CAA_ART);
    vi.advanceTimersByTime(60_000);
    expect(await lookupCoverArt('M83', 'Midnight City')).toBe(CAA_ART);
    expect(calls('itunes.apple.com')).toBe(1);
  });

  it('caches hits and misses per track: one request per service per song, not per poll', async () => {
    hosts.itunes = itunesHit;
    await lookupCoverArt('M83', 'Midnight City');
    await lookupCoverArt('M83', 'Midnight City');
    await lookupCoverArt('Nobody', 'Nothing');
    await lookupCoverArt('Nobody', 'Nothing');
    expect(calls('itunes.apple.com')).toBe(2);
    expect(calls('musicbrainz.org')).toBe(1);
  });

  it('a service failed and nothing was found → undefined, retried only after 30 s', async () => {
    vi.useFakeTimers();
    hosts.musicbrainz = 503;
    expect(await lookupCoverArt('M83', 'Midnight City')).toBeUndefined();
    vi.advanceTimersByTime(29_000);
    await lookupCoverArt('M83', 'Midnight City');
    expect(calls('musicbrainz.org')).toBe(1);
    vi.advanceTimersByTime(2_000);
    hosts.itunes = 'down';
    hosts.musicbrainz = mbHit;
    expect(await lookupCoverArt('M83', 'Midnight City')).toBe(CAA_ART);
    expect(calls('musicbrainz.org')).toBe(2);
  });

  it('missing artist or title → undefined without a request', async () => {
    expect(await lookupCoverArt('', 'Midnight City')).toBeUndefined();
    expect(await lookupCoverArt('M83', '')).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('an abort is passed through, not cached as a miss', async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    fetchMock.mockRejectedValueOnce(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    await expect(lookupCoverArt('M83', 'Midnight City', '', ctrl.signal)).rejects.toMatchObject({ name: 'AbortError' });
    hosts.itunes = itunesHit;
    expect(await lookupCoverArt('M83', 'Midnight City')).toBe(ITUNES_BIG);
  });
});

describe('getNowPlaying (ListenBrainz) cover art', () => {
  const listen = (info: Record<string, unknown>) => ({
    payload: {
      count: 1,
      playing_now: true,
      user_id: 'rj',
      listens: [{ playing_now: true, user_name: 'rj', track_metadata: { track_name: 'Midnight City', artist_name: 'M83', additional_info: info } }],
    },
  });

  it('YouTube watch URL → its thumbnail, no lookup', async () => {
    hosts.listenbrainz = listen({ origin_url: 'https://music.youtube.com/watch?v=dX3k_QDnzHE' });
    const t = await getNowPlaying({ username: 'rj' });
    expect(t?.artUrl).toBe('https://i.ytimg.com/vi/dX3k_QDnzHE/mqdefault.jpg');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('playlist URL, no ids → lookup fills artUrl', async () => {
    hosts.listenbrainz = listen({ origin_url: 'https://music.youtube.com/playlist?list=PLX' });
    hosts.itunes = itunesHit;
    expect((await getNowPlaying({ username: 'rj' }))?.artUrl).toBe(ITUNES_BIG);
  });

  it('artLookup: false → no lookup, no art', async () => {
    hosts.listenbrainz = listen({});
    hosts.itunes = itunesHit;
    const t = await getNowPlaying({ username: 'rj', artLookup: false });
    expect(t?.artUrl).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('a failing lookup never fails the track', async () => {
    hosts.listenbrainz = listen({});
    hosts.itunes = 'down';
    hosts.musicbrainz = 'down';
    const t = await getNowPlaying({ username: 'rj' });
    expect(t).toMatchObject({ title: 'Midnight City', nowPlaying: true });
    expect(t?.artUrl).toBeUndefined();
  });

  it('nothing playing and no listens → one request each, no lookup', async () => {
    hosts.listenbrainz = playingNowEmpty;
    hosts.listens = { payload: { count: 0, listens: [] } };
    expect(await getNowPlaying({ username: 'rj' })).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
