import { lookupCoverArt } from './artwork';
import { buildListenBrainzUrls, parseListenBrainz } from './listenbrainz';
import { NowPlayingError, type GetNowPlayingOptions, type Track } from './types';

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
