const YT_HOSTS = new Set(['music.youtube.com', 'www.youtube.com', 'youtube.com', 'm.youtube.com']);
const YT_ID = /^[A-Za-z0-9_-]{11}$/;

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
