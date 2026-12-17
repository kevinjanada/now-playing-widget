import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildRequestUrl, getNowPlaying } from '../src/core/fetch';
import playing from './fixtures/playing.json';
import error200 from './fixtures/error-200.json';

const opts = { username: 'rj', apiKey: 'K' };
let fetchMock: ReturnType<typeof vi.fn>;

const mockJson = (status: number, body: unknown) =>
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
const mockText = (status: number, body: string) => fetchMock.mockResolvedValue(new Response(body, { status }));

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('buildRequestUrl', () => {
  it('builds the Last.fm URL', () => {
    const u = new URL(buildRequestUrl({ username: 'rj', apiKey: 'K' }));
    expect(u.origin + u.pathname).toBe('https://ws.audioscrobbler.com/2.0/');
    expect(Object.fromEntries(u.searchParams)).toEqual({
      method: 'user.getrecenttracks',
      user: 'rj',
      limit: '1',
      format: 'json',
      api_key: 'K',
    });
  });

  it('endpoint replaces base and api key is optional', () => {
    const u = new URL(buildRequestUrl({ username: 'rj', endpoint: 'https://proxy.example/lfm' }));
    expect(u.origin + u.pathname).toBe('https://proxy.example/lfm');
    expect(u.searchParams.has('api_key')).toBe(false);
    expect(u.searchParams.get('user')).toBe('rj');
  });

  it('relative endpoint resolves against location', () => {
    expect(buildRequestUrl({ username: 'rj', endpoint: './fixtures/playing.json' })).toMatch(
      /^http.*\/fixtures\/playing\.json\?/,
    );
  });
});

describe('getNowPlaying', () => {
  it('missing username or credentials → config error, no fetch', async () => {
    await expect(getNowPlaying({ username: '', apiKey: 'K' })).rejects.toMatchObject({ kind: 'config' });
    await expect(getNowPlaying({ username: 'rj', source: 'lastfm' })).rejects.toMatchObject({ kind: 'config' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns parsed track', async () => {
    mockJson(200, playing);
    expect((await getNowPlaying(opts))!.nowPlaying).toBe(true);
  });

  it('passes the abort signal to fetch', async () => {
    mockJson(200, playing);
    const ctrl = new AbortController();
    await getNowPlaying({ ...opts, signal: ctrl.signal });
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ signal: ctrl.signal });
  });

  it('Last.fm error in HTTP 200 → lastfm error', async () => {
    mockJson(200, error200);
    await expect(getNowPlaying(opts)).rejects.toMatchObject({ kind: 'lastfm', code: 6 });
  });

  it('Last.fm error in HTTP 403 → lastfm error', async () => {
    mockJson(403, { error: 10, message: 'Invalid API key' });
    await expect(getNowPlaying(opts)).rejects.toMatchObject({ kind: 'lastfm', code: 10 });
  });

  it('HTML 503 → http error with status', async () => {
    mockText(503, '<html>down</html>');
    await expect(getNowPlaying(opts)).rejects.toMatchObject({ kind: 'http', code: 503 });
  });

  it('fetch rejects → network error', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(getNowPlaying(opts)).rejects.toMatchObject({ kind: 'network' });
  });

  it('abort propagates as AbortError, not wrapped', async () => {
    fetchMock.mockRejectedValue(new DOMException('aborted', 'AbortError'));
    await expect(getNowPlaying(opts)).rejects.toMatchObject({ name: 'AbortError' });
  });
});
