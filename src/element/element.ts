import { watchNowPlaying } from '../core/watch';
import type { Track } from '../core/types';
import { OBSERVED_ATTRIBUTES, readConfig, type ElementConfig } from './config';
import { renderTrigger, type Mode } from './render';
import { STYLES } from './styles';

const WATCH_ATTRS = new Set(['username', 'api-key', 'endpoint', 'interval']);
const TICK_MS = 60_000;

/** Public surface of a `<now-playing>` element. */
export interface NowPlayingElement extends HTMLElement {
  /** The last track received, or null. */
  readonly track: Track | null;
}

/** Builds the element class. Call only where `HTMLElement` exists (the browser). */
export function createNowPlayingClass(): CustomElementConstructor {
  return class extends HTMLElement implements NowPlayingElement {
    static observedAttributes = [...OBSERVED_ATTRIBUTES];

    private _track: Track | null = null;
    private _config!: ElementConfig;
    private _stop?: () => void;
    private _tick?: ReturnType<typeof setInterval>;
    private _mql?: MediaQueryList;
    private _mode: Mode = 'desktop';
    private _root!: HTMLElement;
    private _live!: HTMLElement;
    private _announced = '';

    get track(): Track | null {
      return this._track;
    }

    connectedCallback(): void {
      if (!this.shadowRoot) {
        const shadow = this.attachShadow({ mode: 'open' });
        shadow.innerHTML = `<style>${STYLES}</style><div class="sr" aria-live="polite"></div><div class="host"></div>`;
        this._live = shadow.querySelector('.sr')!;
        this._root = shadow.querySelector('.host')!;
      }
      this._config = readConfig(this);
      this.startWatch();
      this.setupMedia();
      this._tick = setInterval(() => {
        if (this._track && !this._track.nowPlaying) this.render();
      }, TICK_MS);
      this.render();
    }

    disconnectedCallback(): void {
      this.stopWatch();
      this.teardownMedia();
      clearInterval(this._tick);
    }

    attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void {
      if (!this.isConnected || oldValue === newValue) return;
      this._config = readConfig(this);
      if (WATCH_ATTRS.has(name)) {
        this._track = null;
        this._announced = '';
        this.startWatch();
      }
      if (name === 'breakpoint') this.setupMedia();
      this.render();
    }

    private startWatch(): void {
      this.stopWatch();
      const { username, apiKey, endpoint, interval } = this._config;
      this._stop = watchNowPlaying(
        { username, apiKey, endpoint, interval },
        (track) => this.onTrack(track),
        (err) => this.dispatchEvent(new CustomEvent('error', { detail: err, bubbles: true, composed: true })),
      );
    }

    private stopWatch(): void {
      this._stop?.();
      this._stop = undefined;
    }

    private setupMedia(): void {
      this.teardownMedia();
      if (typeof matchMedia !== 'function') return;
      this._mql = matchMedia(`(max-width: ${this._config.breakpoint - 0.02}px)`);
      this._mql.addEventListener('change', this.onMedia);
      this._mode = this._mql.matches ? 'mobile' : 'desktop';
    }

    private teardownMedia(): void {
      this._mql?.removeEventListener('change', this.onMedia);
      this._mql = undefined;
    }

    private readonly onMedia = (): void => {
      this._mode = this._mql?.matches ? 'mobile' : 'desktop';
      this.render();
    };

    private onTrack(track: Track | null): void {
      this._track = track;
      if (track?.nowPlaying) {
        const key = `${track.title}|${track.artist}`;
        if (key !== this._announced) {
          this._announced = key;
          this._live.textContent = `Now playing: ${track.title} by ${track.artist}`;
        }
      } else {
        this._announced = '';
      }
      this.render();
      this.dispatchEvent(new CustomEvent('change', { detail: track, bubbles: true, composed: true }));
    }

    private visible(): Track | null {
      const t = this._track;
      return t && (t.nowPlaying || this._config.idle === 'last-played') ? t : null;
    }

    protected render(): void {
      if (!this._root) return;
      const track = this.visible();
      if (!track) {
        this._root.innerHTML = '';
        return;
      }
      const { variant, position } = this._config;
      this._root.innerHTML = `<div class="root pos-${position} mode-${this._mode}">${renderTrigger(variant, track, new Date(), 'desktop')}</div>`;
    }
  };
}
