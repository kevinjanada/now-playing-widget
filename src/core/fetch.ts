import { lookupCoverArt } from './artwork';
import { buildListenBrainzUrls, parseListenBrainz } from './listenbrainz';
import { parseRecentTracks } from './parse';
import {
  NowPlayingError,
  resolveSource,
  type GetNowPlayingOptions,
  type NowPlayingOptions,
  type Track,
} from './types';

export const LASTFM_BASE = 'https://ws.audioscrobbler.com/2.0/';

/** Builds the Last.fm `user.getrecenttracks` request URL. Throws NowPlayingError('config') on bad options. */
export function buildRequestUrl(opts: NowPlayingOptions): string {
  if (!opts.username) throw new NowPlayingError('config', 'now-playing: `username` is required');
  if (!opts.apiKey && !opts.endpoint) {
    throw new NowPlayingError('config', 'now-playing: Last.fm needs `apiKey` unless `endpoint` is set');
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
const hasErrorField = (json: unknown) => typeof json === 'object' && json !== null && 'error' in json;

/** GETs JSON. Service error bodies are returned for the parser; other failures throw NowPlayingError. */
async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { signal });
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
  if (!res.ok && !hasErrorField(json)) throw new NowPlayingError('http', `HTTP ${res.status}`, res.status);
  return json;
}

/** Fetches the user's current (or most recent) track. Resolves null if they have no listens. */
export async function getNowPlaying(opts: GetNowPlayingOptions): Promise<Track | null> {
  if (resolveSource(opts) === 'lastfm') {
    return parseRecentTracks(await getJson(buildRequestUrl(opts), opts.signal));
  }
  const urls = buildListenBrainzUrls(opts);
  const track =
    parseListenBrainz(await getJson(urls.playingNow, opts.signal), true) ??
    parseListenBrainz(await getJson(urls.listens, opts.signal), false);
  if (track && !track.artUrl && opts.artLookup !== false) {
    const art = await lookupCoverArt(track.artist, track.title, track.album, opts.signal);
    if (art) track.artUrl = art;
  }
  return track;
}
