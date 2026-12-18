import { isAbort, norm } from '../util';
import { itunesCover } from './itunes';
import { musicBrainzCover } from './musicbrainz';
import type { ArtStrategy } from './types';

/**
 * Tried in order; the first cover found wins. iTunes first: one request, and it matches
 * YouTube Music's romanized titles. MusicBrainz + Cover Art Archive (open data) as the fallback.
 */
const STRATEGIES: readonly ArtStrategy[] = [itunesCover, musicBrainzCover];
const RETRY_AFTER_ERROR = 30_000;

type CacheEntry = { art: string | undefined; retryAt?: number };
const cache = new Map<string, CacheEntry>();

/** Forget cached lookups (tests). */
export function clearCoverArtCache(): void {
  cache.clear();
}

/**
 * Finds a cover for a track that has none, trying each strategy in turn. Resolves the image URL
 * or undefined; never throws, except to pass an abort through. Results are cached per track;
 * when nothing was found and a service failed, the lookup is retried after 30 s.
 */
export async function lookupCoverArt(artist: string, title: string, album = '', signal?: AbortSignal): Promise<string | undefined> {
  if (!artist || !title) return undefined;
  const key = `${norm(artist)}|${norm(title)}|${norm(album)}`;
  const hit = cache.get(key);
  if (hit && (hit.retryAt === undefined || Date.now() < hit.retryAt)) return hit.art;

  let failed = false;
  for (const strategy of STRATEGIES) {
    try {
      const art = await strategy({ artist, title, album }, signal);
      if (art) {
        cache.set(key, { art });
        return art;
      }
    } catch (e) {
      if (isAbort(e)) throw e;
      failed = true;
    }
  }
  cache.set(key, failed ? { art: undefined, retryAt: Date.now() + RETRY_AFTER_ERROR } : { art: undefined });
  return undefined;
}
