import { createElement, useEffect, useRef, useState, version, type CSSProperties, type ReactElement } from 'react';
import { watchNowPlaying } from '../core/watch';
import type { Track, WatchOptions } from '../core/types';
import type { IdleMode, MobileVariant, Position, Source, Variant } from '../element/config';

export type NowPlayingState = { track: Track | null; error: Error | null; loading: boolean };

/** Polls Last.fm for the user's current track. Safe to import on the server. */
export function useNowPlaying(opts: WatchOptions): NowPlayingState {
  const { username, source, apiKey, endpoint, interval, artLookup } = opts;
  const [state, setState] = useState<NowPlayingState>({ track: null, error: null, loading: true });

  useEffect(() => {
    setState((s) => (s.loading && !s.track && !s.error ? s : { track: null, error: null, loading: true }));
    return watchNowPlaying(
      { username, source, apiKey, endpoint, interval, artLookup },
      (track) => setState({ track, error: null, loading: false }),
      (error) => setState((s) => ({ ...s, error, loading: false })),
    );
  }, [username, source, apiKey, endpoint, interval, artLookup]);

  return state;
}

export type NowPlayingProps = {
  username: string;
  source?: Source;
  apiKey?: string;
  endpoint?: string;
  variant?: Variant;
  mobileVariant?: MobileVariant;
  idle?: IdleMode;
  position?: Position;
  breakpoint?: number;
  interval?: number;
  /** ListenBrainz: look up missing covers in MusicBrainz. Default true. */
  artLookup?: boolean;
  onChange?: (track: Track | null) => void;
  onError?: (err: Error) => void;
  className?: string;
  style?: CSSProperties;
};

const ATTRS = {
  username: 'username',
  source: 'source',
  apiKey: 'api-key',
  endpoint: 'endpoint',
  variant: 'variant',
  mobileVariant: 'mobile-variant',
  idle: 'idle',
  position: 'position',
  breakpoint: 'breakpoint',
  interval: 'interval',
} as const;

/** Renders the `<now-playing>` element. Works with React 18 and 19; registers the element in the browser only. */
export function NowPlaying(props: NowPlayingProps): ReactElement {
  const ref = useRef<HTMLElement>(null);
  const callbacks = useRef({ onChange: props.onChange, onError: props.onError });
  callbacks.current = { onChange: props.onChange, onError: props.onError };

  useEffect(() => {
    let cancelled = false;
    void import('../element/define').then((m) => {
      if (!cancelled) m.defineNowPlaying();
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onChange = (e: Event) => callbacks.current.onChange?.((e as CustomEvent<Track | null>).detail);
    const onError = (e: Event) => callbacks.current.onError?.((e as CustomEvent<Error>).detail);
    el.addEventListener('change', onChange);
    el.addEventListener('error', onError);
    return () => {
      el.removeEventListener('change', onChange);
      el.removeEventListener('error', onError);
    };
  }, []);

  const attrs: Record<string, string> = {};
  for (const [prop, attr] of Object.entries(ATTRS)) {
    const value = props[prop as keyof typeof ATTRS];
    if (value !== undefined && value !== null) attrs[attr] = String(value);
  }
  // React 18 passes unknown props to custom elements as attributes verbatim (`classname`), so it needs `class`.
  const classProp = Number(version.split('.')[0]) >= 19 ? 'className' : 'class';
  if (props.artLookup === false) attrs['art-lookup'] = 'off';
  if (props.className !== undefined) attrs[classProp] = props.className;
  return createElement('now-playing', { ref, style: props.style, ...attrs });
}
