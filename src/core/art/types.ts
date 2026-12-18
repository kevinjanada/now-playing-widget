/** The track a cover is looked up for. `album` is '' when unknown. */
export type ArtQuery = { artist: string; title: string; album: string };

/**
 * One place to find a cover. Resolves the image URL, or undefined when the service has no
 * match; throws when the service fails (busy, offline), so the lookup can be retried later.
 */
export type ArtStrategy = (query: ArtQuery, signal?: AbortSignal) => Promise<string | undefined>;
