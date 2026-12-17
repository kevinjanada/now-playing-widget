import { getNowPlaying } from './fetch';
import { NowPlayingError, resolveSource, type Track, type WatchOptions } from './types';

export const MIN_INTERVAL = 10_000;
export const DEFAULT_INTERVAL = 30_000;
export const MAX_BACKOFF = 300_000;

type Subscriber = {
  interval: number;
  onUpdate: (track: Track | null) => void;
  onError?: (err: Error) => void;
};

const hasDocument = () => typeof document !== 'undefined';
const isHidden = () => hasDocument() && document.visibilityState === 'hidden';
const changeKey = (t: Track | null) =>
  t ? [t.nowPlaying, t.title, t.artist, t.album ?? '', t.playedAt?.getTime() ?? ''].join('|') : 'null';

const pollers = new Map<string, Poller>();

class Poller {
  private readonly subs = new Set<Subscriber>();
  private result: { track: Track | null; key: string } | undefined;
  private fatal: Error | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private inFlight: AbortController | undefined;
  private failures = 0;
  private disposed = false;

  constructor(
    private readonly id: string,
    private readonly opts: WatchOptions,
  ) {}

  add(sub: Subscriber): void {
    this.subs.add(sub);
    if (this.subs.size === 1) {
      if (hasDocument()) document.addEventListener('visibilitychange', this.onVisibility);
      void this.poll();
      return;
    }
    const { result, fatal } = this;
    if (result || fatal) {
      queueMicrotask(() => {
        if (!this.subs.has(sub)) return;
        if (fatal) sub.onError?.(fatal);
        else sub.onUpdate(result!.track);
      });
    }
  }

  remove(sub: Subscriber): void {
    this.subs.delete(sub);
    if (this.subs.size > 0) return;
    this.disposed = true;
    clearTimeout(this.timer);
    this.inFlight?.abort();
    if (hasDocument()) document.removeEventListener('visibilitychange', this.onVisibility);
    pollers.delete(this.id);
  }

  private get interval(): number {
    let min = Infinity;
    for (const s of this.subs) min = Math.min(min, s.interval);
    return Math.max(MIN_INTERVAL, Number.isFinite(min) ? min : DEFAULT_INTERVAL);
  }

  private readonly onVisibility = () => {
    if (isHidden()) clearTimeout(this.timer);
    else void this.poll();
  };

  private schedule(): void {
    clearTimeout(this.timer);
    if (this.disposed || this.fatal || isHidden()) return;
    const delay = this.failures ? Math.min(this.interval * 2 ** this.failures, MAX_BACKOFF) : this.interval;
    this.timer = setTimeout(() => void this.poll(), delay);
  }

  private async poll(): Promise<void> {
    if (this.inFlight || this.disposed || this.fatal) return;
    clearTimeout(this.timer);
    const ctrl = new AbortController();
    this.inFlight = ctrl;
    try {
      const track = await getNowPlaying({ ...this.opts, signal: ctrl.signal });
      if (this.disposed) return;
      const recovered = this.failures > 0;
      this.failures = 0;
      const key = changeKey(track);
      // A recovery counts as a change, so subscribers can clear an error they are showing.
      if (!this.result || this.result.key !== key || recovered) {
        this.result = { track, key };
        for (const s of [...this.subs]) s.onUpdate(track);
      }
    } catch (e) {
      if (this.disposed || ctrl.signal.aborted) return;
      const err = e instanceof Error ? e : new Error(String(e));
      if (err instanceof NowPlayingError && err.kind === 'config') this.fatal = err;
      else this.failures++;
      for (const s of [...this.subs]) s.onError?.(err);
    } finally {
      if (this.inFlight === ctrl) this.inFlight = undefined;
    }
    this.schedule();
  }
}

/**
 * Polls Last.fm and calls `onUpdate` whenever the track (or its now-playing state) changes.
 * The first result is always delivered. Pauses while the page is hidden, backs off on errors,
 * and shares one poller between watchers of the same user. Returns a function that stops watching.
 */
export function watchNowPlaying(
  opts: WatchOptions,
  onUpdate: (track: Track | null) => void,
  onError?: (err: Error) => void,
): () => void {
  const source = resolveSource(opts);
  const artLookup = opts.artLookup !== false;
  const id = [source, opts.endpoint ?? '', opts.username, opts.apiKey ?? '', artLookup].join('|');
  let poller = pollers.get(id);
  if (!poller) {
    poller = new Poller(id, { username: opts.username, source, apiKey: opts.apiKey, endpoint: opts.endpoint, artLookup });
    pollers.set(id, poller);
  }
  const sub: Subscriber = { interval: opts.interval ?? DEFAULT_INTERVAL, onUpdate, onError };
  const p = poller;
  p.add(sub);
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    p.remove(sub);
  };
}
