/** A track as reported by Last.fm, normalised. */
export type Track = {
  title: string;
  artist: string;
  album?: string;
  /** Largest available cover art; undefined if Last.fm only has its placeholder. */
  artUrl?: string;
  /** Last.fm track page. */
  url: string;
  nowPlaying: boolean;
  /** When the track was scrobbled; set only when `nowPlaying` is false. */
  playedAt?: Date;
};

export type NowPlayingOptions = {
  /** Last.fm username. */
  username: string;
  /** Last.fm API key. Required unless `endpoint` is set. */
  apiKey?: string;
  /** Replaces the Last.fm API base URL, e.g. a proxy that adds the API key. */
  endpoint?: string;
};

export type GetNowPlayingOptions = NowPlayingOptions & { signal?: AbortSignal };

export type WatchOptions = NowPlayingOptions & {
  /** Poll interval in ms. Default 30000, minimum 10000. */
  interval?: number;
};

export type NowPlayingErrorKind = 'config' | 'network' | 'http' | 'lastfm' | 'response';

export class NowPlayingError extends Error {
  readonly kind: NowPlayingErrorKind;
  /** Last.fm error code (kind 'lastfm') or HTTP status (kind 'http'). */
  readonly code?: number;

  constructor(kind: NowPlayingErrorKind, message: string, code?: number) {
    super(message);
    this.name = 'NowPlayingError';
    this.kind = kind;
    this.code = code;
  }
}
