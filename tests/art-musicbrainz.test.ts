import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { musicBrainzCover } from '../src/core/art/musicbrainz';

const RG = '9a9a9a9a-0000-4000-8000-000000000005';
const RG2 = '8b8b8b8b-0000-4000-8000-000000000006';

describe('musicBrainzCover (MusicBrainz → Cover Art Archive)', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let noCover: Set<string>;
  let caaStatus: number;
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
  const mb = (recordings: unknown[]) =>
    fetchMock.mockImplementation(async (url: string) => {
      const u = new URL(url);
      if (u.host === 'coverartarchive.org') {
        const rg = u.pathname.split('/')[2];
        if (caaStatus !== 200) return { ok: false, status: caaStatus, json: async () => ({}) };
        if (noCover.has(rg)) return { ok: false, status: 404, json: async () => ({}) };
        return { ok: true, status: 200, json: async () => ({ images: [{ front: true }] }) };
      }
      return { ok: true, status: 200, json: async () => ({ recordings }) };
    });
  const cover = (artist: string, title: string, album = '') => musicBrainzCover({ artist, title, album });

  beforeEach(() => {
    noCover = new Set();
    caaStatus = 200;
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('exact artist + title match → release-group front cover', async () => {
    mb([recording('Midnight City', 'M83', 100, [release("Hurry Up, We're Dreaming", RG)])]);
    expect(await cover('M83', 'Midnight City')).toBe(`https://coverartarchive.org/release-group/${RG}/front-250`);
    const url = new URL(fetchMock.mock.calls[0][0] as string);
    expect(url.origin + url.pathname).toBe('https://musicbrainz.org/ws/2/recording');
    expect(url.searchParams.get('fmt')).toBe('json');
    expect(url.searchParams.get('query')).toBe('recording:"Midnight City" AND artist:"M83"');
  });

  it('matching ignores case, accents and punctuation', async () => {
    mb([recording('some resolve', 'Royksopp', 95, [release('Profound Mysteries', RG)])]);
    expect(await cover('Röyksopp', 'Some Resolve!')).toContain(RG);
  });

  it('prefers the release named like the album, then official non-compilation albums', async () => {
    mb([recording('Dive', 'Olivia Dean', 100, [release('Summer Hits', RG2, { 'secondary-types': ['Compilation'] }), release('Messy', RG)])]);
    expect(await cover('Olivia Dean', 'Dive')).toContain(RG);
    mb([recording('Dive', 'Olivia Dean', 100, [release('Messy', RG), release('Summer Hits', RG2)])]);
    expect(await cover('Olivia Dean', 'Dive', 'Summer Hits')).toContain(RG2);
  });

  it('no exact match, low score or no releases → undefined', async () => {
    mb([recording('Midnight City (Remix)', 'M83', 100, [release('x', RG)])]);
    expect(await cover('M83', 'Midnight City')).toBeUndefined();
    mb([recording('Midnight City', 'M83', 60, [release('x', RG)])]);
    expect(await cover('M83', 'Midnight City')).toBeUndefined();
    mb([recording('Midnight City', 'M83', 100, [])]);
    expect(await cover('M83', 'Midnight City')).toBeUndefined();
  });

  it('a version-suffixed title counts when its release is named like the album', async () => {
    mb([
      recording('GOOD LUCK MY WAY', "L'Arc~en~Ciel", 100, [release('GOOD LUCK MY WAY', RG, { 'primary-type': 'Single' })]),
      recording('GOOD LUCK MY WAY -BUTTERFLY Ver.-', "L'Arc~en~Ciel", 91, [release('BUTTERFLY', RG2)]),
    ]);
    expect(await cover("L'Arc~en~Ciel", 'GOOD LUCK MY WAY', 'BUTTERFLY')).toContain(RG2);
    mb([recording('Midnight City (Remix)', 'M83', 100, [release('Remixes', RG2)])]);
    expect(await cover('M83', 'Midnight City', 'Hurry Up')).toBeUndefined();
  });

  it('skips release groups that have no front cover in the Cover Art Archive', async () => {
    noCover.add(RG);
    mb([recording('GOOD LUCK MY WAY', "L'Arc~en~Ciel", 100, [release('GOOD LUCK MY WAY', RG, { 'primary-type': 'Single' }), release('Best Of', RG2)])]);
    expect(await cover("L'Arc~en~Ciel", 'GOOD LUCK MY WAY')).toBe(`https://coverartarchive.org/release-group/${RG2}/front-250`);
    const probe = fetchMock.mock.calls.map(([u]) => u as string).find((u) => u.startsWith('https://coverartarchive.org') && u.includes(RG2));
    expect(probe).toBe(`https://coverartarchive.org/release-group/${RG2}`);
  });

  it('no candidate has a cover → undefined', async () => {
    noCover.add(RG);
    mb([recording('Midnight City', 'M83', 100, [release('x', RG)])]);
    expect(await cover('M83', 'Midnight City')).toBeUndefined();
  });

  it('a non-UUID release-group id is never put in a URL', async () => {
    mb([recording('Midnight City', 'M83', 100, [release('x', '../evil')])]);
    expect(await cover('M83', 'Midnight City')).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('quotes and backslashes in names are escaped in the query', async () => {
    mb([]);
    await cover('A "B" \\ C', 'T');
    expect(new URL(fetchMock.mock.calls[0][0] as string).searchParams.get('query')).toBe('recording:"T" AND artist:"A \\"B\\" \\\\ C"');
  });

  it('MusicBrainz or Cover Art Archive errors throw (so the lookup can retry)', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 503, json: async () => ({}) });
    await expect(cover('M83', 'Midnight City')).rejects.toThrow('MusicBrainz HTTP 503');
    caaStatus = 503;
    mb([recording('Midnight City', 'M83', 100, [release('x', RG)])]);
    await expect(cover('M83', 'Midnight City')).rejects.toThrow('Cover Art Archive HTTP 503');
  });
});
