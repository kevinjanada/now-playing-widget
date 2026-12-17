/** "just now", "5m ago", "2h ago", "3d ago". Future dates (clock skew) read as "just now". */
export function relativeTime(date: Date, now: Date): string {
  const s = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
