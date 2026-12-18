import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getNowPlaying } from '../src/core/fetch';
import playing from './fixtures/lb-playing-now.json';
import notFound from './fixtures/lb-404.json';

const opts = { username: 'rj' };
let fetchMock: ReturnType<typeof vi.fn>;

const mockJson = (status: number, body: unknown) =>
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
const mockText = (status: number, body: string) => fetchMock.mockResolvedValue(new Response(body, { status }));

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('getNowPlaying', () => {
  it('missing username or invalid endpoint → config error, no fetch', async () => {
    await expect(getNowPlaying({ username: '' })).rejects.toMatchObject({ kind: 'config' });
    await expect(getNowPlaying({ username: 'rj', endpoint: 'http://[bad' })).rejects.toMatchObject({ kind: 'config' });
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

  it('ListenBrainz error in HTTP 200 → listenbrainz error', async () => {
    mockJson(200, notFound);
    await expect(getNowPlaying(opts)).rejects.toMatchObject({ kind: 'listenbrainz', code: 404 });
  });

  it('ListenBrainz error in HTTP 401 → listenbrainz error', async () => {
    mockJson(401, { code: 401, error: 'You need to provide an Authorization header.' });
    await expect(getNowPlaying(opts)).rejects.toMatchObject({ kind: 'listenbrainz', code: 401 });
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
