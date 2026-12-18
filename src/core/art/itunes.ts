import { isObj, sameName, str, type Obj } from '../util';
import { titleMatch } from './match';
import type { ArtStrategy } from './types';

const ITUNES_SEARCH = 'https://itunes.apple.com/search';
/** Apple serves any size by rewriting the "100x100bb" part of the artwork URL. */
const ART_SIZE = /\/\d+x\d+bb\.(jpg|png)$/;

/** Lower is better: exact title on the played album, a version of it on that album, then an exact title anywhere. */
function songRank(song: Obj, title: string, album: string): number | undefined {
  const match = titleMatch(str(song.trackName), title, str(song.collectionName), album);
  if (!match) return undefined;
  const onAlbum = album !== '' && sameName(str(song.collectionName), album);
  if (onAlbum) return match === 'exact' ? 0 : 1;
  return 2;
}

/**
 * iTunes Search API: songs by "artist title", same artist, title matched by `titleMatch`,
 * best-ranked first (ties keep Apple's order). Apple uses the same romanized titles as
 * YouTube Music ("Niji", not "虹"), which MusicBrainz searches miss.
 */
export const itunesCover: ArtStrategy = async ({ artist, title, album }, signal) => {
  const url = new URL(ITUNES_SEARCH);
  url.searchParams.set('term', `${artist} ${title}`);
  url.searchParams.set('media', 'music');
  url.searchParams.set('entity', 'song');
  url.searchParams.set('limit', '10');
  const res = await fetch(url.toString(), { signal });
  if (!res.ok) throw new Error(`iTunes HTTP ${res.status}`);
  const json: unknown = await res.json();
  const results = isObj(json) && Array.isArray(json.results) ? json.results.filter(isObj) : [];

  let best: { art: string; rank: number } | undefined;
  for (const song of results) {
    const art = str(song.artworkUrl100);
    if (song.kind !== 'song' || !art.startsWith('https://') || !sameName(str(song.artistName), artist)) continue;
    const rank = songRank(song, title, album);
    if (rank !== undefined && (!best || rank < best.rank)) best = { art, rank };
  }
  return best?.art.replace(ART_SIZE, '/250x250bb.$1');
};
