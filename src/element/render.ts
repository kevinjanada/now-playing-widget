import type { Track } from '../core/types';
import type { Variant } from './config';
import { esc, safeUrl } from './escape';
import { relativeTime } from './time';

export type TriggerKind = Variant | 'bar';
export type Mode = 'desktop' | 'mobile';

const EQ = '<span part="equalizer" class="eq" aria-hidden="true"><i></i><i></i><i></i></span>';

/** "Now playing" or "Last played · 2h ago". */
export function statusLabel(track: Track, now: Date): string {
  if (track.nowPlaying) return 'Now playing';
  return track.playedAt ? `Last played · ${relativeTime(track.playedAt, now)}` : 'Last played';
}

/** Short accessible description of the track. */
export function trackLabel(track: Track): string {
  return `${track.nowPlaying ? 'Now playing' : 'Last played'}: ${track.title} by ${track.artist}`;
}

export function artHtml(track: Track): string {
  const src = safeUrl(track.artUrl);
  return src
    ? `<span part="art" class="art"><img src="${esc(src)}" alt="" loading="lazy" decoding="async"></span>`
    : '<span part="art" class="art placeholder" aria-hidden="true">♪</span>';
}

export const titleHtml = (t: Track) => `<span part="title" class="title">${esc(t.title)}</span>`;
export const artistHtml = (t: Track) => `<span part="artist" class="artist">${esc(t.artist)}</span>`;
export const metaHtml = (t: Track) =>
  `<span class="meta">${artistHtml(t)}${t.album ? ` · <span part="album" class="album">${esc(t.album)}</span>` : ''}</span>`;
const ago = (t: Track, now: Date) => (t.playedAt ? relativeTime(t.playedAt, now) : '');

function inner(kind: TriggerKind, t: Track, now: Date): string {
  const playing = t.nowPlaying;
  const a = ago(t, now);
  switch (kind) {
    case 'pill':
      return playing
        ? `${artHtml(t)} ${EQ} ${titleHtml(t)} ${artistHtml(t)}`
        : `${artHtml(t)} <span part="status" class="status">Last played</span> ${titleHtml(t)}${a ? ` <span class="ago">· ${a}</span>` : ''}`;
    case 'card':
      return `${artHtml(t)}<span class="body"><span part="status" class="status">${playing ? EQ : ''}${esc(statusLabel(t, now))}</span>${titleHtml(t)}${metaHtml(t)}</span>`;
    case 'line':
      return playing
        ? `${EQ}<span class="text">Listening to ${titleHtml(t)} — ${artistHtml(t)}</span>`
        : `<span class="text"><span part="status" class="status">Last played</span> ${titleHtml(t)} — ${artistHtml(t)}${a ? ` · ${a}` : ''}</span>`;
    case 'bar':
      return `${artHtml(t)}${playing ? EQ : ''}<span class="text">${titleHtml(t)} — ${artistHtml(t)}</span> <span part="status" class="status">${playing ? 'Live' : esc(a)}</span>`;
  }
}

/** The always-visible part of the widget: a link on desktop, a sheet-opening button on mobile. */
export function renderTrigger(kind: TriggerKind, track: Track, now: Date, mode: Mode): string {
  const cls = `trigger v-${kind} ${track.nowPlaying ? 'playing' : 'idle'}`;
  const label = trackLabel(track);
  const body = inner(kind, track, now);
  if (mode === 'mobile') {
    return `<button part="container" type="button" class="${cls}" aria-haspopup="dialog" aria-expanded="false" data-focus="trigger" aria-label="${esc(label)}">${body}</button>`;
  }
  const url = safeUrl(track.url);
  return url
    ? `<a part="container" class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer" data-focus="trigger" aria-label="${esc(`${label} (opens in a new tab)`)}">${body}</a>`
    : `<div part="container" class="${cls}" role="group" data-focus="trigger" tabindex="0" aria-label="${esc(label)}">${body}</div>`;
}

/** The mobile bottom sheet: backdrop plus dialog. */
export function renderSheet(track: Track, now: Date, animate = false): string {
  const url = safeUrl(track.url);
  const anim = animate ? ' anim' : '';
  return (
    `<div part="backdrop" class="backdrop${anim}" data-action="close"></div>` +
    `<div part="sheet" class="sheet${anim} ${track.nowPlaying ? 'playing' : 'idle'}" role="dialog" aria-modal="true" aria-label="Now playing">` +
    '<div class="grab" aria-hidden="true"></div>' +
    `<span part="status" class="status">${track.nowPlaying ? EQ : ''}${esc(statusLabel(track, now))}</span>` +
    artHtml(track) +
    `<span class="names">${titleHtml(track)}${metaHtml(track)}</span>` +
    (url ? `<a class="via" href="${esc(url)}" target="_blank" rel="noopener noreferrer" data-focus="via">via ${track.source === 'lastfm' ? 'Last.fm' : 'ListenBrainz'}</a>` : '') +
    '<button part="close" type="button" class="close" data-action="close" data-focus="close">Close</button>' +
    '</div>'
  );
}
