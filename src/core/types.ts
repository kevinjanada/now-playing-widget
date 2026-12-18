/** A track as reported by ListenBrainz, normalised. */
export type Track = {
  title: string;
  artist: string;
  album?: string;
  /** Cover art URL; undefined when none is known. */
  artUrl?: string;
  /** Link for the track: the song on the original player (e.g. YouTube Music), or the ListenBrainz profile. */
  url: string;
  nowPlaying: boolean;
  /** When the track was played; set only when `nowPlaying` is false. */
  playedAt?: Date;
};

export type NowPlayingOptions = {
  /** ListenBrainz username. */
  username: string;
  /** Replaces the ListenBrainz API base URL, e.g. a proxy. */
  endpoint?: string;
  /**
   * When a track has no cover, look it up in the iTunes Search API, then MusicBrainz
   * (exact artist + title match, Cover Art Archive image). Default true.
   */
  artLookup?: boolean;
};

export type GetNowPlayingOptions = NowPlayingOptions & { signal?: AbortSignal };

export type WatchOptions = NowPlayingOptions & {
  /** Poll interval in ms. Default 30000, minimum 10000. */
  interval?: number;
};

export type NowPlayingErrorKind = 'config' | 'network' | 'http' | 'listenbrainz' | 'response';

export class NowPlayingError extends Error {
  readonly kind: NowPlayingErrorKind;
  /** ListenBrainz error code (kind 'listenbrainz') or HTTP status (kind 'http'). */
  readonly code?: number;

  constructor(kind: NowPlayingErrorKind, message: string, code?: number) {
    super(message);
    this.name = 'NowPlayingError';
    this.kind = kind;
    this.code = code;
  }
}
