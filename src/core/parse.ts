import { NowPlayingError, type Track } from './types';

const PLACEHOLDER_HASH = '2a96cbd8b46e442fc41c2b86b821562f';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

function isHttpUrl(u: string): boolean {
  try {
    const { protocol } = new URL(u);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

function pickArt(images: unknown): string | undefined {
  if (!Array.isArray(images)) return undefined;
  const usable = images
    .filter(isObj)
    .map((img) => ({ size: str(img.size), url: str(img['#text']) }))
    .filter(({ url }) => url && isHttpUrl(url) && !url.includes(PLACEHOLDER_HASH));
  const xl = usable.find((i) => i.size === 'extralarge');
  return (xl ?? usable[usable.length - 1])?.url;
}

function textOf(v: unknown): string {
  if (typeof v === 'string') return v;
  if (isObj(v)) return str(v['#text']) || str(v.name);
  return '';
}

/**
 * Parses a Last.fm `user.getrecenttracks` JSON response.
 * Returns the now-playing track if there is one, else the most recent; null if none.
 * Throws NowPlayingError ('lastfm' for API errors, 'response' for unexpected shapes).
 */
export function parseRecentTracks(json: unknown): Track | null {
  if (isObj(json) && json.error !== undefined) {
    throw new NowPlayingError('lastfm', str(json.message) || 'Last.fm error', Number(json.error));
  }
  const recent = isObj(json) ? json.recenttracks : undefined;
  if (!isObj(recent) || !('track' in recent)) {
    throw new NowPlayingError('response', 'Unexpected Last.fm response');
  }
  const raw = recent.track;
  const items = (Array.isArray(raw) ? raw : [raw]).filter(isObj);
  if (items.length === 0) return null;

  const playing = items.find((t) => isObj(t['@attr']) && t['@attr'].nowplaying === 'true');
  const t = playing ?? items[0];
  const nowPlaying = playing !== undefined;

  const track: Track = {
    title: str(t.name),
    artist: textOf(t.artist),
    url: str(t.url),
    nowPlaying,
    source: 'lastfm',
  };
  const album = textOf(t.album);
  if (album) track.album = album;
  const art = pickArt(t.image);
  if (art) track.artUrl = art;
  if (!nowPlaying && isObj(t.date)) {
    const uts = Number(t.date.uts);
    if (Number.isFinite(uts)) track.playedAt = new Date(uts * 1000);
  }
  return track;
}
