import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { itunesCover } from '../src/core/art/itunes';

const art = (id: string) => `https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/${id}/jacket.jpg/100x100bb.jpg`;
const big = (id: string) => `https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/${id}/jacket.jpg/250x250bb.jpg`;
const song = (trackName: string, collectionName: string, artistName: string, artworkUrl100: string) => ({
  wrapperType: 'track',
  kind: 'song',
  trackName,
  collectionName,
  artistName,
  artworkUrl100,
});

/** What the iTunes Search API returned for "L'Arc~en~Ciel Niji" (trimmed). */
const NIJI = [
  song('Niji', 'Clicked Singles Best 13', "L'Arc-en-Ciel", art('best13')),
  song('Niji', 'HEART', "L'Arc-en-Ciel", art('heart')),
  song("Niji (25th L'Anniversary LIVE)", "25th L'Anniversary LIVE", "L'Arc-en-Ciel", art('live')),
  song('Niji (Remastered 2022)', 'HEART (Remastered 2022)', "L'Arc-en-Ciel", art('heart2022')),
];

describe('itunesCover (iTunes Search API)', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  const results = (list: unknown[]) => fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ resultCount: list.length, results: list }) });
  const cover = (artist: string, title: string, album = '') => itunesCover({ artist, title, album });

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('searches songs by "artist title"', async () => {
    results([]);
    await cover('M83', 'Midnight City');
    const url = new URL(fetchMock.mock.calls[0][0] as string);
    expect(url.origin + url.pathname).toBe('https://itunes.apple.com/search');
    expect(url.searchParams.get('term')).toBe('M83 Midnight City');
    expect(url.searchParams.get('media')).toBe('music');
    expect(url.searchParams.get('entity')).toBe('song');
    expect(url.searchParams.get('limit')).toBe('10');
  });

  it('romanized title on the played album → that album’s cover at 250 px, artist spelling aside', async () => {
    results(NIJI);
    expect(await cover("L'Arc~en~Ciel", 'Niji', 'HEART')).toBe(big('heart'));
  });

  it('album unknown or not found → first exact title in Apple’s order, never a live/remaster version', async () => {
    results(NIJI);
    expect(await cover("L'Arc~en~Ciel", 'Niji')).toBe(big('best13'));
    expect(await cover("L'Arc~en~Ciel", 'Niji', 'Some Other Album')).toBe(big('best13'));
  });

  it('a version of the title counts on a release named like the album', async () => {
    results(NIJI);
    expect(await cover("L'Arc~en~Ciel", 'Niji', 'HEART (Remastered 2022)')).toBe(big('heart2022'));
  });

  it('other artists, other titles and non-songs → undefined', async () => {
    results([
      song('Niji', 'HEART', 'Someone Else', art('a')),
      song('Nijiiro', 'HEART', "L'Arc-en-Ciel", art('b')),
      { ...song('Niji', 'HEART', "L'Arc-en-Ciel", art('c')), kind: 'music-video' },
    ]);
    expect(await cover("L'Arc~en~Ciel", 'Niji', 'HEART')).toBeUndefined();
  });

  it('skips results without an https artwork URL', async () => {
    results([song('Niji', 'HEART', "L'Arc-en-Ciel", 'http://insecure.example/100x100bb.jpg'), song('Niji', 'Best', "L'Arc-en-Ciel", art('best'))]);
    expect(await cover("L'Arc~en~Ciel", 'Niji', 'HEART')).toBe(big('best'));
    results([{ ...song('Niji', 'HEART', "L'Arc-en-Ciel", ''), artworkUrl100: undefined }]);
    expect(await cover("L'Arc~en~Ciel", 'Niji')).toBeUndefined();
  });

  it('unexpected JSON → undefined', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ nope: true }) });
    expect(await cover('M83', 'Midnight City')).toBeUndefined();
  });

  it('HTTP errors throw (so the lookup can retry)', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 403, json: async () => ({}) });
    await expect(cover('M83', 'Midnight City')).rejects.toThrow('iTunes HTTP 403');
  });
});
