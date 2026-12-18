/** Cover art for tracks that ListenBrainz has no cover for (ListenBrainz "playing now"). */

const YT_HOSTS = new Set(['music.youtube.com', 'www.youtube.com', 'youtube.com', 'm.youtube.com']);
const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * YouTube's own thumbnail for a YouTube / YouTube Music watch URL (the exact art the player shows),
 * or undefined for anything else, including playlist pages.
 * mqdefault is 16:9 without letterbox bars, so a centred square crop shows the album art.
 */
export function youtubeThumbnail(pageUrl: string): string | undefined {
  let u: URL;
  try {
    u = new URL(pageUrl);
  } catch {
    return undefined;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return undefined;
  let id: string | null = null;
  if (YT_HOSTS.has(u.hostname) && u.pathname === '/watch') id = u.searchParams.get('v');
  else if (u.hostname === 'youtu.be') id = u.pathname.slice(1);
  return id && YT_ID.test(id) ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : undefined;
}

const MB_SEARCH = 'https://musicbrainz.org/ws/2/recording';
const CAA = 'https://coverartarchive.org/release-group/';
const MIN_SCORE = 90;
/** Release groups checked in the Cover Art Archive per song, best-ranked first. */
const MAX_COVER_CHECKS = 3;
const RETRY_AFTER_ERROR = 30_000;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const norm = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const quote = (s: string) => `"${s.replace(/["\\]/g, '\\$&')}"`;

type CacheEntry = { art: string | undefined; retryAt?: number };
const cache = new Map<string, CacheEntry>();

/** Forget cached lookups (tests). */
export function clearCoverArtCache(): void {
  cache.clear();
}

function artistCredit(rec: Obj): string {
  const credits = Array.isArray(rec['artist-credit']) ? rec['artist-credit'] : [];
  return credits.map((c) => (isObj(c) ? str(c.name) + str(c.joinphrase) : '')).join('');
}

/** Lower is better: release named like the album, then official non-compilation albums/singles. */
function releaseRank(rel: Obj, album: string): number {
  const rg = isObj(rel['release-group']) ? rel['release-group'] : {};
  const secondary = Array.isArray(rg['secondary-types']) ? rg['secondary-types'] : [];
  let rank = 0;
  if (!(album && norm(str(rel.title)) === norm(album))) rank += 8;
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
 * Exact title match, or a version of it ("Title -Album Ver.-", "Title (Remastered)")
 * on a release named like the album. Returns the releases that qualify.
 */
function matchingReleases(rec: Obj, title: string, album: string): Obj[] {
  const releases = Array.isArray(rec.releases) ? rec.releases.filter(isObj) : [];
  const recTitle = norm(str(rec.title));
  const want = norm(title);
  if (recTitle === want) return releases;
  if (album && want && recTitle.startsWith(want + ' ')) return releases.filter((r) => norm(str(r.title)) === norm(album));
  return [];
}

async function search(artist: string, title: string, album: string, signal?: AbortSignal): Promise<string | undefined> {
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
    releases.push(...matchingReleases(rec, title, album));
  }
  releases.sort((a, b) => releaseRank(a, album) - releaseRank(b, album));
  const groups = [...new Set(releases.map((r) => (isObj(r['release-group']) ? str(r['release-group'].id) : '')))].filter((id) =>
    UUID.test(id),
  );
  for (const rg of groups.slice(0, MAX_COVER_CHECKS)) {
    if (await hasFrontCover(rg, signal)) return `${CAA}${rg}/front-250`;
  }
  return undefined;
}

/**
 * Looks a track up in MusicBrainz (exact artist + title match, or a version of the title on a
 * release named like the album) and returns the front cover of the best-ranked release group
 * that has one in the Cover Art Archive, or undefined. Never throws, except to pass an abort through.
 * Results are cached per track; errors are retried after 30 s.
 */
export async function lookupCoverArt(artist: string, title: string, album = '', signal?: AbortSignal): Promise<string | undefined> {
  if (!artist || !title) return undefined;
  const key = `${norm(artist)}|${norm(title)}|${norm(album)}`;
  const hit = cache.get(key);
  if (hit && (hit.retryAt === undefined || Date.now() < hit.retryAt)) return hit.art;
  try {
    const art = await search(artist, title, album, signal);
    cache.set(key, { art });
    return art;
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') throw e;
    cache.set(key, { art: undefined, retryAt: Date.now() + RETRY_AFTER_ERROR });
    return undefined;
  }
}
