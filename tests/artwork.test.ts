import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { youtubeThumbnail, lookupCoverArt, clearCoverArtCache } from '../src/core/artwork';
import { getNowPlaying } from '../src/core/fetch';
import playingNowEmpty from './fixtures/lb-playing-now-empty.json';

const RG = '9a9a9a9a-0000-4000-8000-000000000005';
const RG2 = '8b8b8b8b-0000-4000-8000-000000000006';

describe('youtubeThumbnail', () => {
  it('YouTube Music / YouTube watch URLs → 16:9 thumbnail of that video', () => {
    const want = 'https://i.ytimg.com/vi/dX3k_QDnzHE/mqdefault.jpg';
    expect(youtubeThumbnail('https://music.youtube.com/watch?v=dX3k_QDnzHE&list=RDAMVM')).toBe(want);
    expect(youtubeThumbnail('https://www.youtube.com/watch?v=dX3k_QDnzHE')).toBe(want);
    expect(youtubeThumbnail('https://m.youtube.com/watch?v=dX3k_QDnzHE')).toBe(want);
    expect(youtubeThumbnail('https://youtu.be/dX3k_QDnzHE?t=3')).toBe(want);
  });

  it('playlists, other sites and malformed ids → undefined', () => {
    for (const u of [
      'https://music.youtube.com/playlist?list=PLX-Ze-LcNAkY',
      'https://music.youtube.com/',
      'https://evil.example/watch?v=dX3k_QDnzHE',
      'https://music.youtube.com.evil.example/watch?v=dX3k_QDnzHE',
      'https://music.youtube.com/watch?v=../../x',
      'javascript:alert(1)',
      '',
    ]) {
      expect(youtubeThumbnail(u), u).toBeUndefined();
    }
  });
});

describe('lookupCoverArt (MusicBrainz → Cover Art Archive)', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  const recording = (title: string, artist: string, score: number, releases: unknown[]) => ({
    title,
    score,
    'artist-credit': [{ name: artist, joinphrase: '' }],
    releases,
  });
  const release = (title: string, rg: string, extra: Record<string, unknown> = {}) => ({
    title,
    status: 'Official',
    'release-group': { id: rg, 'primary-type': 'Album', ...extra },
  });
  let noCover: Set<string>;
  let caaStatus: number;
  const mb = (recordings: unknown[]) =>
    fetchMock.mockImplementation(async (url: string) => {
      const u = new URL(url);
      if (u.host === 'coverartarchive.org') {
        const rg = u.pathname.split('/')[2];
        if (caaStatus !== 200) return { ok: false, status: caaStatus, json: async () => ({}) };
        if (noCover.has(rg)) return { ok: false, status: 404, json: async () => ({}) };
        return { ok: true, status: 200, json: async () => ({ images: [{ front: true, thumbnails: { '250': 'x' } }] }) };
      }
      return { ok: true, status: 200, json: async () => ({ recordings }) };
    });
  const mbCalls = () => fetchMock.mock.calls.filter(([u]) => new URL(u as string).host === 'musicbrainz.org').length;

  beforeEach(() => {
    clearCoverArtCache();
    noCover = new Set();
    caaStatus = 200;
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('exact artist + title match → release-group front cover', async () => {
    mb([recording('Midnight City', 'M83', 100, [release("Hurry Up, We're Dreaming", RG)])]);
    expect(await lookupCoverArt('M83', 'Midnight City')).toBe(`https://coverartarchive.org/release-group/${RG}/front-250`);
    const url = new URL(fetchMock.mock.calls[0][0] as string);
    expect(url.origin + url.pathname).toBe('https://musicbrainz.org/ws/2/recording');
    expect(url.searchParams.get('fmt')).toBe('json');
    expect(url.searchParams.get('query')).toBe('recording:"Midnight City" AND artist:"M83"');
  });

  it('matching ignores case, accents and punctuation', async () => {
    mb([recording('some resolve', 'Royksopp', 95, [release('Profound Mysteries', RG)])]);
    expect(await lookupCoverArt('Röyksopp', 'Some Resolve!')).toContain(RG);
  });

  it('prefers the release named like the album, then official non-compilation albums', async () => {
    mb([
      recording('Dive', 'Olivia Dean', 100, [
        release('Summer Hits', RG2, { 'secondary-types': ['Compilation'] }),
        release('Messy', RG),
      ]),
    ]);
    expect(await lookupCoverArt('Olivia Dean', 'Dive')).toContain(RG);
    clearCoverArtCache();
    mb([recording('Dive', 'Olivia Dean', 100, [release('Messy', RG), release('Summer Hits', RG2)])]);
    expect(await lookupCoverArt('Olivia Dean', 'Dive', 'Summer Hits')).toContain(RG2);
  });

  it('no exact match, low score or no releases → undefined', async () => {
    mb([recording('Midnight City (Remix)', 'M83', 100, [release('x', RG)])]);
    expect(await lookupCoverArt('M83', 'Midnight City')).toBeUndefined();
    clearCoverArtCache();
    mb([recording('Midnight City', 'M83', 60, [release('x', RG)])]);
    expect(await lookupCoverArt('M83', 'Midnight City')).toBeUndefined();
    clearCoverArtCache();
    mb([recording('Midnight City', 'M83', 100, [])]);
    expect(await lookupCoverArt('M83', 'Midnight City')).toBeUndefined();
  });

  it('a non-UUID release-group id is never put in a URL', async () => {
    mb([recording('Midnight City', 'M83', 100, [release('x', '../evil')])]);
    expect(await lookupCoverArt('M83', 'Midnight City')).toBeUndefined();
  });

  it('quotes and backslashes in names are escaped in the query', async () => {
    mb([]);
    await lookupCoverArt('A "B" \\ C', 'T');
    expect(new URL(fetchMock.mock.calls[0][0] as string).searchParams.get('query')).toBe('recording:"T" AND artist:"A \\"B\\" \\\\ C"');
  });

  it('caches hits and misses per track: one request per song, not per poll', async () => {
    mb([recording('Midnight City', 'M83', 100, [release('x', RG)])]);
    await lookupCoverArt('M83', 'Midnight City');
    await lookupCoverArt('M83', 'Midnight City');
    mb([]);
    await lookupCoverArt('Nobody', 'Nothing');
    await lookupCoverArt('Nobody', 'Nothing');
    expect(mbCalls()).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(3); // + one Cover Art Archive check for the hit
  });

  it('skips release groups that have no front cover in the Cover Art Archive', async () => {
    noCover.add(RG);
    mb([recording('GOOD LUCK MY WAY', "L'Arc~en~Ciel", 100, [release('GOOD LUCK MY WAY', RG, { 'primary-type': 'Single' }), release('Best Of', RG2)])]);
    expect(await lookupCoverArt("L'Arc~en~Ciel", 'GOOD LUCK MY WAY')).toBe(`https://coverartarchive.org/release-group/${RG2}/front-250`);
    const probe = fetchMock.mock.calls.map(([u]) => u as string).find((u) => u.includes(RG2) && u.startsWith('https://coverartarchive.org'));
    expect(probe).toBe(`https://coverartarchive.org/release-group/${RG2}`);
  });

  it('no candidate has a cover → undefined, cached', async () => {
    noCover.add(RG);
    mb([recording('Midnight City', 'M83', 100, [release('x', RG)])]);
    expect(await lookupCoverArt('M83', 'Midnight City')).toBeUndefined();
    await lookupCoverArt('M83', 'Midnight City');
    expect(mbCalls()).toBe(1);
  });

  it('a version-suffixed title counts when its release is named like the album', async () => {
    const recs = [
      recording('GOOD LUCK MY WAY', "L'Arc~en~Ciel", 100, [release('GOOD LUCK MY WAY', RG, { 'primary-type': 'Single' })]),
      recording('GOOD LUCK MY WAY -BUTTERFLY Ver.-', "L'Arc~en~Ciel", 91, [release('BUTTERFLY', RG2)]),
    ];
    mb(recs);
    expect(await lookupCoverArt("L'Arc~en~Ciel", 'GOOD LUCK MY WAY', 'BUTTERFLY')).toContain(RG2);
    clearCoverArtCache();
    mb([recording('Midnight City (Remix)', 'M83', 100, [release('Remixes', RG2)])]);
    expect(await lookupCoverArt('M83', 'Midnight City', 'Hurry Up')).toBeUndefined();
  });

  it('Cover Art Archive errors → undefined, retried after 30 s like MusicBrainz errors', async () => {
    vi.useFakeTimers();
    try {
      caaStatus = 503;
      mb([recording('Midnight City', 'M83', 100, [release('x', RG)])]);
      expect(await lookupCoverArt('M83', 'Midnight City')).toBeUndefined();
      caaStatus = 200;
      expect(await lookupCoverArt('M83', 'Midnight City')).toBeUndefined();
      vi.advanceTimersByTime(31_000);
      expect(await lookupCoverArt('M83', 'Midnight City')).toContain(RG);
    } finally {
      vi.useRealTimers();
    }
  });

  it('MusicBrainz errors (503, network) → undefined, retried only after 30 s', async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockResolvedValue({ ok: false, status: 503, json: async () => ({}) });
      expect(await lookupCoverArt('M83', 'Midnight City')).toBeUndefined();
      await lookupCoverArt('M83', 'Midnight City');
      expect(fetchMock).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(29_000);
      await lookupCoverArt('M83', 'Midnight City');
      expect(fetchMock).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(2_000);
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
      expect(await lookupCoverArt('M83', 'Midnight City')).toBeUndefined();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('getNowPlaying (ListenBrainz) cover art', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  const listen = (info: Record<string, unknown>) => ({
    payload: {
      count: 1,
      playing_now: true,
      user_id: 'rj',
      listens: [{ playing_now: true, user_name: 'rj', track_metadata: { track_name: 'Midnight City', artist_name: 'M83', additional_info: info } }],
    },
  });
  const route = (byHost: Record<string, unknown>) =>
    fetchMock.mockImplementation(async (url: string) => {
      const u = new URL(url);
      if (u.host === 'coverartarchive.org') return { ok: true, status: 200, json: async () => ({ images: [{ front: true }] }) };
      const body = byHost[u.host + u.pathname] ?? byHost[u.host];
      return { ok: true, status: 200, json: async () => body };
    });
  const mbHit = {
    recordings: [
      { title: 'Midnight City', score: 100, 'artist-credit': [{ name: 'M83' }], releases: [{ title: 'x', status: 'Official', 'release-group': { id: RG, 'primary-type': 'Album' } }] },
    ],
  };

  beforeEach(() => {
    clearCoverArtCache();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('YouTube watch URL → its thumbnail, no MusicBrainz request', async () => {
    route({ 'api.listenbrainz.org': listen({ origin_url: 'https://music.youtube.com/watch?v=dX3k_QDnzHE' }) });
    const t = await getNowPlaying({ username: 'rj' });
    expect(t?.artUrl).toBe('https://i.ytimg.com/vi/dX3k_QDnzHE/mqdefault.jpg');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('playlist URL, no ids → MusicBrainz lookup fills artUrl', async () => {
    route({ 'api.listenbrainz.org': listen({ origin_url: 'https://music.youtube.com/playlist?list=PLX' }), 'musicbrainz.org': mbHit });
    const t = await getNowPlaying({ username: 'rj' });
    expect(t?.artUrl).toBe(`https://coverartarchive.org/release-group/${RG}/front-250`);
  });

  it('artLookup: false → no MusicBrainz request, no art', async () => {
    route({ 'api.listenbrainz.org': listen({}), 'musicbrainz.org': mbHit });
    const t = await getNowPlaying({ username: 'rj', artLookup: false });
    expect(t?.artUrl).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('a failing lookup never fails the track', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes('musicbrainz')) throw new TypeError('Failed to fetch');
      return { ok: true, status: 200, json: async () => listen({}) };
    });
    const t = await getNowPlaying({ username: 'rj' });
    expect(t).toMatchObject({ title: 'Midnight City', nowPlaying: true });
    expect(t?.artUrl).toBeUndefined();
  });

  it('Last.fm is untouched: no lookup', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ recenttracks: { track: [{ name: 'T', artist: { '#text': 'A' }, url: 'https://www.last.fm/x', image: [] }] } }),
    });
    await getNowPlaying({ username: 'rj', apiKey: 'K' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('nothing playing and no listens → still one request each, no lookup', async () => {
    route({ 'api.listenbrainz.org/1/user/rj/playing-now': playingNowEmpty, 'api.listenbrainz.org/1/user/rj/listens': { payload: { count: 0, listens: [] } } });
    expect(await getNowPlaying({ username: 'rj' })).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
