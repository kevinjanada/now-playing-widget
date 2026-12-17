import { watchNowPlaying } from '../core/watch';
import type { Track } from '../core/types';
import { OBSERVED_ATTRIBUTES, readConfig, type ElementConfig } from './config';
import { renderSheet, renderTrigger, type Mode } from './render';
import { STYLES } from './styles';

const WATCH_ATTRS = new Set(['username', 'source', 'api-key', 'endpoint', 'interval', 'art-lookup']);
const TICK_MS = 60_000;
const SWIPE_CLOSE_PX = 80;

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
    private _sheetOpen = false;
    private _animate = false;
    private _html = '';
    private _swipeY: number | undefined;
    private readonly _badArt = new Set<string>();

    get track(): Track | null {
      return this._track;
    }

    connectedCallback(): void {
      if (!this.shadowRoot) {
        const shadow = this.attachShadow({ mode: 'open' });
        shadow.innerHTML = `<style>${STYLES}</style><div class="sr" aria-live="polite"></div><div class="host"></div>`;
        this._live = shadow.querySelector('.sr')!;
        this._root = shadow.querySelector('.host')!;
        shadow.addEventListener('error', this.onImgError, true);
        shadow.addEventListener('click', this.onClick);
        shadow.addEventListener('keydown', this.onKeydown as EventListener);
        shadow.addEventListener('pointerdown', this.onPointerDown as EventListener);
        shadow.addEventListener('pointerup', this.onPointerUp as EventListener);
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
      const { username, source, apiKey, endpoint, interval, artLookup } = this._config;
      this._stop = watchNowPlaying(
        { username, source, apiKey, endpoint, interval, artLookup },
        (track) => this.onTrack(track),
        // Not bubbling: a bubbling `error` would reach window.onerror and global error trackers.
        (err) => this.dispatchEvent(new CustomEvent('error', { detail: err })),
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
      if (this._mode === 'desktop') this._sheetOpen = false;
      this.render();
    };

    private openSheet(): void {
      this._sheetOpen = true;
      this._animate = true;
      this.render();
      this._animate = false;
      this.focusKey('close');
    }

    private closeSheet(): void {
      if (!this._sheetOpen) return;
      this._sheetOpen = false;
      this.render();
      this.focusKey('trigger');
    }

    private focusKey(key: string): void {
      this.shadowRoot?.querySelector<HTMLElement>(`[data-focus="${key}"]`)?.focus();
    }

    /** Cover art that fails to load is replaced by the placeholder tile (and not retried). */
    private readonly onImgError = (e: Event): void => {
      const img = e.target as Element | null;
      if (img?.tagName !== 'IMG') return;
      const src = img.getAttribute('src');
      if (src) this._badArt.add(src);
      this.render();
    };

    private readonly onClick = (e: Event): void => {
      const target = e.target as Element | null;
      if (target?.closest('[data-action="close"]')) this.closeSheet();
      else if (this._mode === 'mobile' && target?.closest('button[part~="container"]')) this.openSheet();
    };

    private readonly onKeydown = (e: KeyboardEvent): void => {
      if (!this._sheetOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this.closeSheet();
        return;
      }
      if (e.key !== 'Tab') return;
      const focusables = [...(this.shadowRoot?.querySelectorAll<HTMLElement>('.sheet a[href], .sheet button') ?? [])];
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const current = this.shadowRoot?.activeElement;
      if (e.shiftKey && (current === first || !focusables.includes(current as HTMLElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (current === last || !focusables.includes(current as HTMLElement))) {
        e.preventDefault();
        first.focus();
      }
    };

    private readonly onPointerDown = (e: PointerEvent): void => {
      this._swipeY = this._sheetOpen && (e.target as Element | null)?.closest('.sheet') ? e.clientY : undefined;
    };

    private readonly onPointerUp = (e: PointerEvent): void => {
      if (this._swipeY !== undefined && e.clientY - this._swipeY >= SWIPE_CLOSE_PX) this.closeSheet();
      this._swipeY = undefined;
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
      const visible = this.visible();
      const track = visible?.artUrl && this._badArt.has(visible.artUrl) ? { ...visible, artUrl: undefined } : visible;
      if (!track) {
        this._sheetOpen = false;
        this.setHtml('');
        return;
      }
      const { variant, mobileVariant, position } = this._config;
      const mobile = this._mode === 'mobile';
      const kind = mobile ? mobileVariant : variant;
      const pos = mobile && kind === 'bar' && position !== 'inline' ? 'viewport-bottom' : position;
      const now = new Date();
      const focused = (this.shadowRoot?.activeElement as HTMLElement | null)?.dataset.focus;
      let trigger = renderTrigger(kind, track, now, this._mode);
      if (this._sheetOpen) {
        trigger = trigger.replace('class="trigger', 'class="trigger hidden-by-sheet').replace('aria-expanded="false"', 'aria-expanded="true"');
      }
      const html = `<div class="root pos-${pos} mode-${this._mode}">${trigger}</div>${this._sheetOpen ? renderSheet(track, now, this._animate) : ''}`;
      if (this.setHtml(html) && focused) this.focusKey(focused);
    }

    /** Replaces the rendered markup only if it changed. Returns whether it did. */
    private setHtml(html: string): boolean {
      if (html === this._html) return false;
      this._html = html;
      this._root.innerHTML = html;
      return true;
    }
  };
}
