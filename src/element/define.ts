import { createNowPlayingClass } from './element';

/** Registers `<now-playing>` if running in a browser and not yet registered. Safe to call repeatedly. */
export function defineNowPlaying(): void {
  if (typeof customElements === 'undefined' || customElements.get('now-playing')) return;
  customElements.define('now-playing', createNowPlayingClass());
}
