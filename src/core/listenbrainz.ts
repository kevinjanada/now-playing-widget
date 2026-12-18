import { youtubeThumbnail } from './artwork';
import { NowPlayingError, type NowPlayingOptions, type Track } from './types';

export const LISTENBRAINZ_BASE = 'https://api.listenbrainz.org/1/';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isHttpUrl(u: string): boolean {
  try {
    const { protocol } = new URL(u);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

function coverArt(meta: Obj): string | undefined {
  const mapping = isObj(meta.mbid_mapping) ? meta.mbid_mapping : {};
  const caaRelease = str(mapping.caa_release_mbid);
  const caaId = mapping.caa_id;
  if (UUID.test(caaRelease) && typeof caaId === 'number' && Number.isSafeInteger(caaId)) {
    return `https://coverartarchive.org/release/${caaRelease}/${caaId}-250.jpg`;
  }
  const info = isObj(meta.additional_info) ? meta.additional_info : {};
  const release = str(info.release_mbid) || str(mapping.release_mbid);
  return UUID.test(release) ? `https://coverartarchive.org/release/${release}/front-250` : undefined;
}

/**
 * Where a click should go. Web Scrobbler reports the page the player was on, which on
 * YouTube Music is often a playlist or channel page: link those to a search for the song.
 */
function trackLink(origin: string, artist: string, title: string, user: string): string {
  if (!origin || !isHttpUrl(origin)) return `https://listenbrainz.org/user/${encodeURIComponent(user)}/`;
  if (new URL(origin).hostname === 'music.youtube.com' && !youtubeThumbnail(origin)) {
    return `https://music.youtube.com/search?q=${encodeURIComponent(`${artist} ${title}`.trim())}`;
  }
  return origin;
}

/** Builds the two ListenBrainz request URLs. Throws NowPlayingError('config') on bad options. */
export function buildListenBrainzUrls(opts: NowPlayingOptions): { playingNow: string; listens: string } {
  if (!opts.username) throw new NowPlayingError('config', 'now-playing: `username` is required');
  let base: URL;
  try {
    base = new URL(opts.endpoint ?? LISTENBRAINZ_BASE, globalThis.location?.href);
  } catch {
    throw new NowPlayingError('config', `now-playing: invalid endpoint "${opts.endpoint}"`);
  }
  if (!base.pathname.endsWith('/')) base.pathname += '/';
  const user = `user/${encodeURIComponent(opts.username)}/`;
  return {
    playingNow: new URL(`${user}playing-now`, base).toString(),
    listens: new URL(`${user}listens?count=1`, base).toString(),
  };
}

/**
 * Parses a ListenBrainz `playing-now` (nowPlaying = true) or `listens` (false) response.
 * Returns null when there is no listen. Throws NowPlayingError ('listenbrainz' or 'response').
 */
export function parseListenBrainz(json: unknown, nowPlaying: boolean): Track | null {
  if (isObj(json) && typeof json.error === 'string') {
    throw new NowPlayingError('listenbrainz', json.error, typeof json.code === 'number' ? json.code : undefined);
  }
  const payload = isObj(json) ? json.payload : undefined;
  if (!isObj(payload) || !Array.isArray(payload.listens)) {
    throw new NowPlayingError('response', 'Unexpected ListenBrainz response');
  }
  const listen = payload.listens.find(isObj);
  if (!listen || !isObj(listen.track_metadata)) return null;
  const meta = listen.track_metadata;
  const info = isObj(meta.additional_info) ? meta.additional_info : {};
  const user = str(listen.user_name) || str(payload.user_id);
  const origin = str(info.origin_url);

  const title = str(meta.track_name);
  const artist = str(meta.artist_name);
  const track: Track = {
    title,
    artist,
    url: trackLink(origin, artist, title, user),
    nowPlaying,
    source: 'listenbrainz',
  };
  const album = str(meta.release_name);
  if (album) track.album = album;
  const art = (origin && youtubeThumbnail(origin)) || coverArt(meta);
  if (art) track.artUrl = art;
  if (!nowPlaying && typeof listen.listened_at === 'number') track.playedAt = new Date(listen.listened_at * 1000);
  return track;
}
