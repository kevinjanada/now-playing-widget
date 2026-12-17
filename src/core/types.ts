/** Where listening data comes from. */
export type NowPlayingSource = 'listenbrainz' | 'lastfm';

/** A track as reported by ListenBrainz or Last.fm, normalised. */
export type Track = {
  title: string;
  artist: string;
  album?: string;
  /** Cover art URL; undefined when none is known. */
  artUrl?: string;
  /** Link for the track: the original player (e.g. YouTube Music) or the service's page. */
  url: string;
  nowPlaying: boolean;
  /** When the track was played; set only when `nowPlaying` is false. */
  playedAt?: Date;
  /** Which service the data came from. */
  source: NowPlayingSource;
};

export type NowPlayingOptions = {
  /** ListenBrainz or Last.fm username. */
  username: string;
  /**
   * Data source. Defaults to 'lastfm' when `apiKey` is set, otherwise 'listenbrainz'
   * (which needs no key).
   */
  source?: NowPlayingSource;
  /** Last.fm API key. Required for Last.fm unless `endpoint` is set; unused by ListenBrainz. */
  apiKey?: string;
  /** Replaces the service's API base URL, e.g. a proxy. */
  endpoint?: string;
  /**
   * ListenBrainz only: when a track has no cover, look it up in MusicBrainz
   * (exact artist + title match) and use the Cover Art Archive image. Default true.
   */
  artLookup?: boolean;
};

export type GetNowPlayingOptions = NowPlayingOptions & { signal?: AbortSignal };

export type WatchOptions = NowPlayingOptions & {
  /** Poll interval in ms. Default 30000, minimum 10000. */
  interval?: number;
};

export type NowPlayingErrorKind = 'config' | 'network' | 'http' | 'lastfm' | 'listenbrainz' | 'response';

export class NowPlayingError extends Error {
  readonly kind: NowPlayingErrorKind;
  /** Service error code (kinds 'lastfm' / 'listenbrainz') or HTTP status (kind 'http'). */
  readonly code?: number;

  constructor(kind: NowPlayingErrorKind, message: string, code?: number) {
    super(message);
    this.name = 'NowPlayingError';
    this.kind = kind;
    this.code = code;
  }
}

/** The source used for these options: explicit, else Last.fm when an API key is given, else ListenBrainz. */
export function resolveSource(opts: NowPlayingOptions): NowPlayingSource {
  return opts.source ?? (opts.apiKey ? 'lastfm' : 'listenbrainz');
}
