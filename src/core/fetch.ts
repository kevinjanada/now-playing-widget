import { parseRecentTracks } from './parse';
import { NowPlayingError, type GetNowPlayingOptions, type NowPlayingOptions, type Track } from './types';

export const LASTFM_BASE = 'https://ws.audioscrobbler.com/2.0/';

/** Builds the `user.getrecenttracks` request URL. Throws NowPlayingError('config') on bad options. */
export function buildRequestUrl(opts: NowPlayingOptions): string {
  if (!opts.username) throw new NowPlayingError('config', 'now-playing: `username` is required');
  if (!opts.apiKey && !opts.endpoint) {
    throw new NowPlayingError('config', 'now-playing: `apiKey` is required unless `endpoint` is set');
  }
  let url: URL;
  try {
    url = new URL(opts.endpoint ?? LASTFM_BASE, globalThis.location?.href);
  } catch {
    throw new NowPlayingError('config', `now-playing: invalid endpoint "${opts.endpoint}"`);
  }
  url.searchParams.set('method', 'user.getrecenttracks');
  url.searchParams.set('user', opts.username);
  url.searchParams.set('limit', '1');
  url.searchParams.set('format', 'json');
  if (opts.apiKey) url.searchParams.set('api_key', opts.apiKey);
  return url.toString();
}

const isAbort = (e: unknown) => e instanceof Error && e.name === 'AbortError';

/** Fetches the user's current (or most recent) track. Resolves null if they have no scrobbles. */
export async function getNowPlaying(opts: GetNowPlayingOptions): Promise<Track | null> {
  const url = buildRequestUrl(opts);
  let res: Response;
  try {
    res = await fetch(url, { signal: opts.signal });
  } catch (e) {
    if (isAbort(e)) throw e;
    throw new NowPlayingError('network', e instanceof Error ? e.message : 'Network error');
  }
  let json: unknown;
  try {
    json = await res.json();
  } catch (e) {
    if (isAbort(e)) throw e;
    throw new NowPlayingError('http', `HTTP ${res.status}`, res.status);
  }
  const isLastfmError = typeof json === 'object' && json !== null && 'error' in json;
  if (!res.ok && !isLastfmError) throw new NowPlayingError('http', `HTTP ${res.status}`, res.status);
  return parseRecentTracks(json);
}
