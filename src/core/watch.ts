import { getNowPlaying } from './fetch';
import { NowPlayingError, resolveSource, type Track, type WatchOptions } from './types';

export const MIN_INTERVAL = 10_000;
export const DEFAULT_INTERVAL = 30_000;
export const MAX_BACKOFF = 300_000;

const hasDocument = () => typeof document !== 'undefined';
const isHidden = () => hasDocument() && document.visibilityState === 'hidden';
const changeKey = (t: Track | null) =>
  t ? [t.nowPlaying, t.title, t.artist, t.album ?? '', t.playedAt?.getTime() ?? '', t.artUrl ?? ''].join('|') : 'null';

/**
 * Polls ListenBrainz (or Last.fm) and calls `onUpdate` whenever the track, its now-playing state
 * or its cover art changes. The first result is always delivered. Pauses while the page is hidden
 * and backs off on errors. Meant for one widget per page: every call polls on its own.
 * Returns a function that stops watching.
 */
export function watchNowPlaying(
  opts: WatchOptions,
  onUpdate: (track: Track | null) => void,
  onError?: (err: Error) => void,
): () => void {
  const fetchOpts: WatchOptions = {
    username: opts.username,
    source: resolveSource(opts),
    apiKey: opts.apiKey,
    endpoint: opts.endpoint,
    artLookup: opts.artLookup !== false,
  };
  const requested = Number.isFinite(opts.interval) ? opts.interval! : DEFAULT_INTERVAL;
  const interval = Math.max(MIN_INTERVAL, requested);

  let lastKey: string | undefined;
  let fatal = false;
  let stopped = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inFlight: AbortController | undefined;

  const schedule = () => {
    clearTimeout(timer);
    if (stopped || fatal || isHidden()) return;
    const delay = failures ? Math.min(interval * 2 ** failures, MAX_BACKOFF) : interval;
    timer = setTimeout(() => void poll(), delay);
  };

  const poll = async () => {
    if (inFlight || stopped || fatal) return;
    clearTimeout(timer);
    const ctrl = new AbortController();
    inFlight = ctrl;
    try {
      const track = await getNowPlaying({ ...fetchOpts, signal: ctrl.signal });
      if (stopped) return;
      const recovered = failures > 0;
      failures = 0;
      const key = changeKey(track);
      // A recovery counts as a change, so the widget can clear an error it is showing.
      if (key !== lastKey || recovered) {
        lastKey = key;
        onUpdate(track);
      }
    } catch (e) {
      if (stopped || ctrl.signal.aborted) return;
      const err = e instanceof Error ? e : new Error(String(e));
      if (err instanceof NowPlayingError && err.kind === 'config') fatal = true;
      else failures++;
      onError?.(err);
    } finally {
      if (inFlight === ctrl) inFlight = undefined;
    }
    schedule();
  };

  const onVisibility = () => {
    if (isHidden()) clearTimeout(timer);
    else void poll();
  };

  if (hasDocument()) document.addEventListener('visibilitychange', onVisibility);
  void poll();

  return () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    inFlight?.abort();
    if (hasDocument()) document.removeEventListener('visibilitychange', onVisibility);
  };
}
