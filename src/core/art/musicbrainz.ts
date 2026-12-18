import { isObj, norm, sameName, str, UUID, type Obj } from '../util';
import { titleMatch } from './match';
import type { ArtStrategy } from './types';

const MB_SEARCH = 'https://musicbrainz.org/ws/2/recording';
const CAA = 'https://coverartarchive.org/release-group/';
const MIN_SCORE = 90;
/** Release groups checked in the Cover Art Archive per song, best-ranked first. */
const MAX_COVER_CHECKS = 3;

const quote = (s: string) => `"${s.replace(/["\\]/g, '\\$&')}"`;

function artistCredit(rec: Obj): string {
  const credits = Array.isArray(rec['artist-credit']) ? rec['artist-credit'] : [];
  return credits.map((c) => (isObj(c) ? str(c.name) + str(c.joinphrase) : '')).join('');
}

/** Lower is better: release named like the album, then official non-compilation albums/singles. */
function releaseRank(rel: Obj, album: string): number {
  const rg = isObj(rel['release-group']) ? rel['release-group'] : {};
  const secondary = Array.isArray(rg['secondary-types']) ? rg['secondary-types'] : [];
  let rank = 0;
  if (!(album && sameName(str(rel.title), album))) rank += 8;
  if (secondary.length) rank += 4;
  if (str(rel.status) !== 'Official') rank += 2;
  if (!['Album', 'Single', 'EP'].includes(str(rg['primary-type']))) rank += 1;
  return rank;
}

/** True if the Cover Art Archive has a front cover for the release group; throws on server/network errors. */
async function hasFrontCover(rg: string, signal?: AbortSignal): Promise<boolean> {
  const res = await fetch(CAA + rg, { signal });
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`Cover Art Archive HTTP ${res.status}`);
  const json: unknown = await res.json();
  return isObj(json) && Array.isArray(json.images) && json.images.some((i) => isObj(i) && i.front === true);
}

/**
 * MusicBrainz recording search (score ≥ 90, same artist, title matched by `titleMatch`), then the
 * front cover of the best-ranked release group that has one in the Cover Art Archive.
 */
export const musicBrainzCover: ArtStrategy = async ({ artist, title, album }, signal) => {
  const url = new URL(MB_SEARCH);
  url.searchParams.set('query', `recording:${quote(title)} AND artist:${quote(artist)}`);
  url.searchParams.set('fmt', 'json');
  url.searchParams.set('limit', '10');
  const res = await fetch(url.toString(), { signal });
  if (!res.ok) throw new Error(`MusicBrainz HTTP ${res.status}`);
  const json: unknown = await res.json();
  const recordings = isObj(json) && Array.isArray(json.recordings) ? json.recordings.filter(isObj) : [];

  const releases: Obj[] = [];
  for (const rec of recordings) {
    const score = typeof rec.score === 'number' ? rec.score : 0;
    if (score < MIN_SCORE || norm(artistCredit(rec)) !== norm(artist)) continue;
    const recReleases = Array.isArray(rec.releases) ? rec.releases.filter(isObj) : [];
    releases.push(...recReleases.filter((rel) => titleMatch(str(rec.title), title, str(rel.title), album)));
  }
  releases.sort((a, b) => releaseRank(a, album) - releaseRank(b, album));

  const groups = [...new Set(releases.map((r) => (isObj(r['release-group']) ? str(r['release-group'].id) : '')))];
  for (const rg of groups.filter((id) => UUID.test(id)).slice(0, MAX_COVER_CHECKS)) {
    if (await hasFrontCover(rg, signal)) return `${CAA}${rg}/front-250`;
  }
  return undefined;
};
