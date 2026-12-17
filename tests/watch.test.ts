import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchNowPlaying } from '../src/core/watch';
import type { Track, WatchOptions } from '../src/core/types';
import playing from './fixtures/playing.json';
import idle from './fixtures/idle.json';
import empty from './fixtures/empty.json';

const opts = { username: 'rj', apiKey: 'K' };
let fetchMock: ReturnType<typeof vi.fn>;
let body: unknown;
const stops: Array<() => void> = [];

const ok = () => Promise.resolve({ ok: true, status: 200, json: async () => body });
const fail = () => Promise.reject(new TypeError('Failed to fetch'));

function watch(o: Partial<WatchOptions> = {}, onUpdate = vi.fn(), onError = vi.fn()) {
  const stop = watchNowPlaying({ ...opts, ...o }, onUpdate, onError);
  stops.push(stop);
  return { stop, onUpdate, onError };
}
const flush = () => vi.advanceTimersByTimeAsync(0);
function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  vi.useFakeTimers();
  body = playing;
  fetchMock = vi.fn(ok);
  vi.stubGlobal('fetch', fetchMock);
  setHidden(false);
});
afterEach(() => {
  stops.splice(0).forEach((s) => s());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('watchNowPlaying', () => {
  it('fetches immediately, then every interval', async () => {
    watch({ interval: 30_000 });
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('clamps interval to 10s', async () => {
    watch({ interval: 1000 });
    await flush();
    await vi.advanceTimersByTimeAsync(9_999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('invalid interval falls back to the default', async () => {
    watch({ interval: Number.NaN });
    await flush();
    await vi.advanceTimersByTimeAsync(29_999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('only calls onUpdate on change', async () => {
    const { onUpdate } = watch();
    await flush();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect((onUpdate.mock.calls[0][0] as Track).title).toBe('Midnight City');
    body = idle;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(onUpdate).toHaveBeenCalledTimes(2);
    expect((onUpdate.mock.calls[1][0] as Track).nowPlaying).toBe(false);
  });

  it('delivers the track again on recovery after an error, even if unchanged', async () => {
    const { onUpdate } = watch();
    await flush();
    fetchMock.mockImplementationOnce(fail);
    await vi.advanceTimersByTimeAsync(30_000); // fails
    await vi.advanceTimersByTimeAsync(60_000); // backoff → succeeds, same track
    expect(onUpdate).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(30_000); // same again → no call
    expect(onUpdate).toHaveBeenCalledTimes(2);
  });

  it('delivers initial null for empty history', async () => {
    body = empty;
    const { onUpdate } = watch();
    await flush();
    expect(onUpdate).toHaveBeenCalledWith(null);
  });

  it('pauses while hidden and fetches on visible', async () => {
    watch();
    await flush();
    setHidden(true);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    setHidden(false);
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('never has two requests in flight', async () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    watch();
    await flush();
    setHidden(true);
    setHidden(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('backs off on errors and resets on success', async () => {
    fetchMock.mockImplementationOnce(fail).mockImplementationOnce(fail);
    watch();
    await flush(); // fail #1 → next in 60s
    await vi.advanceTimersByTimeAsync(59_999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1); // fail #2 → next in 120s
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(119_999);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1); // success → next in 30s
    expect(fetchMock).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('backoff caps at 300s', async () => {
    fetchMock.mockImplementation(fail);
    watch();
    await flush();
    // delays: 60, 120, 240, 300, 300 …
    await vi.advanceTimersByTimeAsync(60_000 + 120_000 + 240_000 + 300_000);
    expect(fetchMock).toHaveBeenCalledTimes(5);
    await vi.advanceTimersByTimeAsync(299_999);
    expect(fetchMock).toHaveBeenCalledTimes(5);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it('keeps last track on error and calls onError', async () => {
    const { onUpdate, onError } = watch();
    await flush();
    fetchMock.mockImplementation(fail);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ kind: 'network' }));
  });

  it('two subscribers same user share one poller', async () => {
    const a = watch().onUpdate;
    const b = watch().onUpdate;
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('different users get separate pollers', async () => {
    watch();
    watch({ username: 'other' });
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('same username on different sources gets separate pollers', async () => {
    watch({ source: 'lastfm' });
    watch({ source: 'listenbrainz' });
    await flush();
    const hosts = fetchMock.mock.calls.map(([u]) => new URL(u as string).host);
    expect(hosts).toEqual(expect.arrayContaining(['ws.audioscrobbler.com', 'api.listenbrainz.org']));
  });

  it('artLookup on and off get separate pollers', async () => {
    watch({ artLookup: false });
    watch({ artLookup: true });
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('late subscriber gets cached result without a new fetch', async () => {
    watch();
    await flush();
    const late = watch().onUpdate;
    await flush();
    expect(late).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('stopping one of two subscribers keeps polling for the other', async () => {
    const first = watch();
    const second = watch();
    await flush();
    first.stop();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(first.onUpdate).toHaveBeenCalledTimes(1);
    expect(second.onUpdate).toHaveBeenCalledTimes(1);
  });

  it('stop() of last subscriber stops polling and aborts silently', async () => {
    let signal: AbortSignal | undefined;
    fetchMock.mockImplementation((_u: string, init: RequestInit) => {
      signal = init.signal ?? undefined;
      return new Promise((_r, reject) =>
        signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))),
      );
    });
    const { stop, onError } = watch();
    await flush();
    stop();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(signal!.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it('config error is reported once and does not poll', async () => {
    const onUpdate = vi.fn();
    const onError = vi.fn();
    stops.push(watchNowPlaying({ username: 'rj', source: 'lastfm' }, onUpdate, onError));
    await vi.advanceTimersByTimeAsync(120_000);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ kind: 'config' }));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
