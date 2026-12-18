import { norm, sameName } from '../util';

/**
 * How a catalog song's title matches the one played: 'exact', a 'version' of it
 * ("Title -Album Ver.-", "Title (Remastered)") on a release named like the album, or undefined.
 */
export function titleMatch(found: string, title: string, foundAlbum: string, album: string): 'exact' | 'version' | undefined {
  const want = norm(title);
  const got = norm(found);
  if (got === want) return 'exact';
  if (album && want && got.startsWith(want + ' ') && sameName(foundAlbum, album)) return 'version';
  return undefined;
}
