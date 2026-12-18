# now-playing-widget

Show what you're listening to on any website. `now-playing-widget` reads your listening history from [ListenBrainz](https://listenbrainz.org) (free, no API key) and renders a small "now playing" widget: a pill, a card or a line of text, with a slide-up sheet on mobile. It works with any music service a scrobbler can track (YouTube Music, Spotify, Apple Music, Tidal…), has zero dependencies (under 9 KB gzipped), and works in plain HTML, Astro, React, Vue, Svelte and Next.js. There's also a data-only API if you want to build your own UI.

![The pill, card and line variants, each shown playing and idle](https://raw.githubusercontent.com/kevinjanada/now-playing-widget/main/docs/screenshot.png)

**[Live demo →](https://kevinjanada.com/now-playing-widget/)**

- [Quick start](#quick-start)
- [Setup: ListenBrainz and your music service](#setup-listenbrainz-and-your-music-service)
- [Framework recipes](#framework-recipes)
- [Reference](#reference)
- [Theming](#theming)
- [Privacy and proxies](#privacy-and-proxies)
- [Behaviour and limitations](#behaviour-and-limitations)
- [Troubleshooting](#troubleshooting)

## Quick start

Paste this into any HTML page and replace the placeholder with your [ListenBrainz](https://listenbrainz.org) username (see [Setup](#setup-listenbrainz-and-your-music-service)):

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/now-playing-widget/dist/cdn.min.js"></script>

<now-playing username="YOUR_LISTENBRAINZ_USERNAME"></now-playing>
```

No API key is needed. (On a live site, consider pinning the version: `now-playing-widget@0.4/dist/cdn.min.js`.) A pill appears in the bottom-right corner with your current track, or your last played track when you're not listening.

With a bundler, install from npm instead:

```sh
npm install now-playing-widget
```

```ts
import 'now-playing-widget'; // registers <now-playing>
```

## Setup: ListenBrainz and your music service

[ListenBrainz](https://listenbrainz.org) is a free, open-source listening tracker run by the non-profit MetaBrainz Foundation. Reading your listens needs no API key, so nothing secret goes in your page.

1. **Create a ListenBrainz account** at [listenbrainz.org](https://listenbrainz.org) (sign in with a MusicBrainz account).
2. **Copy your user token** from [listenbrainz.org/settings](https://listenbrainz.org/settings/). It's for your scrobbler only; it never goes in your website.
3. **Connect your music service** so it sends listens to ListenBrainz:

   | Service | How |
   |---|---|
   | YouTube Music (desktop) | Install the [Web Scrobbler](https://web-scrobbler.com/) browser extension; in its settings → Accounts, enable ListenBrainz and paste your user token. |
   | YouTube Music (Android) | Install [Pano Scrobbler](https://github.com/kawaiiDango/pano-scrobbler), add a ListenBrainz account with your token, and allow notification access. |
   | Spotify | Connect it at [listenbrainz.org/settings/music-services](https://listenbrainz.org/settings/music-services/details/). |
   | Apple Music, Tidal, others | Web Scrobbler on desktop; on phones, a scrobbler app that supports ListenBrainz. |

4. **Check it works**: play a song, then open `https://listenbrainz.org/user/YOUR_LISTENBRAINZ_USERNAME/`. The track should show as "Playing now".

## Framework recipes

Every recipe below uses the same `<now-playing>` element (see [Attributes](#attributes)) with ListenBrainz. Replace `YOUR_LISTENBRAINZ_USERNAME`.

### Plain HTML

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/now-playing-widget/dist/cdn.min.js"></script>
<now-playing
  username="YOUR_LISTENBRAINZ_USERNAME"
  variant="card"
  mobile-variant="bar">
</now-playing>
```

### Astro

Put the element in a layout so it appears on every page. The `<script>` runs in the browser only.

```html
---
// src/layouts/Layout.astro
---
<html lang="en">
  <body>
    <slot />
    <now-playing username="YOUR_LISTENBRAINZ_USERNAME" variant="card"></now-playing>
    <script>
      import 'now-playing-widget';
    </script>
  </body>
</html>
```

### React

The wrapper component (React 18 and 19). It registers the element in the browser only, so it's safe to render on the server. Prefer it to writing `<now-playing>` in TSX directly: TypeScript doesn't know that tag and reports an error unless you add a JSX type declaration for it yourself.

```tsx
import { NowPlaying } from 'now-playing-widget/react';

export function Footer() {
  return (
    <NowPlaying
      username="YOUR_LISTENBRAINZ_USERNAME"
      variant="card"
      mobileVariant="bar"
      onChange={(track) => console.log(track?.title)}
    />
  );
}
```

Or only the data, with your own UI:

```tsx
import { useNowPlaying } from 'now-playing-widget/react';

export function NowPlayingText() {
  const { track, error, loading } = useNowPlaying({ username: 'YOUR_LISTENBRAINZ_USERNAME' });
  if (loading || error || !track) return null;
  return (
    <p>
      {track.nowPlaying ? 'Listening to' : 'Last played'} {track.title} by {track.artist}
    </p>
  );
}
```

### Next.js (App Router)

Use the React wrapper from a client component:

```tsx
'use client';
import { NowPlaying } from 'now-playing-widget/react';

export default function NowPlayingWidget() {
  return <NowPlaying username="YOUR_LISTENBRAINZ_USERNAME" variant="pill" />;
}
```

### Vue

Tell Vue that `now-playing` is a custom element (in `vite.config.ts`):

<!-- readme-check: skip -->
```ts
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue({ template: { compilerOptions: { isCustomElement: (tag) => tag === 'now-playing' } } })],
});
```

Then use the element in any component:

```html
<script setup lang="ts">
import 'now-playing-widget';
</script>

<template>
  <now-playing username="YOUR_LISTENBRAINZ_USERNAME" variant="card" />
</template>
```

Data-only composable:

```ts
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { watchNowPlaying, type Track } from 'now-playing-widget/core';

export function useNowPlaying(username: string) {
  const track = ref<Track | null>(null);
  const error = ref<Error | null>(null);
  let stop: (() => void) | undefined;
  onMounted(() => {
    stop = watchNowPlaying(
      { username },
      (t) => {
        track.value = t;
        error.value = null;
      },
      (e) => {
        error.value = e;
      },
    );
  });
  onBeforeUnmount(() => stop?.());
  return { track, error };
}
```

### Svelte

```html
<script>
  import 'now-playing-widget';
</script>

<now-playing username="YOUR_LISTENBRAINZ_USERNAME" variant="line"></now-playing>
```

Data-only store:

```ts
import { readable } from 'svelte/store';
import { watchNowPlaying, type Track } from 'now-playing-widget/core';

export const nowPlaying = readable<Track | null>(null, (set) =>
  watchNowPlaying({ username: 'YOUR_LISTENBRAINZ_USERNAME' }, set),
);
```

### Listening for changes

The element fires `change` whenever the track changes, and `error` when a request fails:

```ts
import 'now-playing-widget';
import type { Track } from 'now-playing-widget';

const el = document.querySelector('now-playing');
el?.addEventListener('change', (e) => {
  const track = (e as CustomEvent<Track | null>).detail;
  document.title = track?.nowPlaying ? `♪ ${track.title}` : 'My site';
});
el?.addEventListener('error', (e) => {
  console.warn('now-playing:', (e as CustomEvent<Error>).detail.message);
});
```

## Reference

### Imports

| Import | What you get |
|---|---|
| `now-playing-widget` | Registers `<now-playing>`, plus everything from `/core`, `defineNowPlaying()` and `OBSERVED_ATTRIBUTES`. |
| `now-playing-widget/core` | `getNowPlaying()`, `watchNowPlaying()`, `NowPlayingError`, the helpers `parseListenBrainz()`, `buildListenBrainzUrls()`, `lookupCoverArt()`, `youtubeThumbnail()`, the constants `LISTENBRAINZ_BASE`, `MIN_INTERVAL`, `DEFAULT_INTERVAL`, `MAX_BACKOFF`, and the types (`Track`, `WatchOptions`, `NowPlayingOptions`, `GetNowPlayingOptions`, `NowPlayingErrorKind`, …). No DOM, safe on the server. |
| `now-playing-widget/react` | `NowPlaying` component and `useNowPlaying()` hook, with their `NowPlayingProps` and `NowPlayingState` types. Safe on the server. |
| `https://cdn.jsdelivr.net/npm/now-playing-widget/dist/cdn.min.js` | Single-file ES module for `<script type="module">`. Pin a version (`now-playing-widget@0.4/dist/cdn.min.js`) so a future breaking release doesn't reach your site unannounced. |

### Attributes

| Attribute | Values | Default | Description |
|---|---|---|---|
| `username` | string | (required) | ListenBrainz username. |
| `endpoint` | URL | `https://api.listenbrainz.org/1/` | Replaces the ListenBrainz API URL, e.g. [a proxy](#privacy-and-proxies). Relative URLs resolve against the page. |
| `variant` | `pill` \| `card` \| `line` | `pill` | Look on screens at least `breakpoint` wide. |
| `mobile-variant` | `bar` \| `pill` \| `line` | same as `variant` (`card` → `bar`) | Look on narrower screens. Tapping it opens a bottom sheet with the full details. |
| `idle` | `last-played` \| `hide` | `last-played` | When nothing is playing: show the last played track, or nothing. |
| `position` | `bottom-right` \| `bottom-left` \| `inline` | `bottom-right` | Float in a corner, or render in normal page flow. On mobile the `bar` is pinned to the bottom of the screen unless `inline`. |
| `breakpoint` | number (px) | `768` | Below this viewport width the mobile look is used. |
| `interval` | number (ms) | `30000` | How often to check for a new track. Minimum `10000`. |
| `art-lookup` | `on` \| `off` | `on` | When a track has no cover, look it up in the iTunes Search API, then MusicBrainz (see [Cover art](#behaviour-and-limitations)). `off` skips the iTunes and MusicBrainz searches; YouTube and Cover Art Archive images can still load. |

React props use camelCase: `username`, `endpoint`, `variant`, `mobileVariant`, `idle`, `position`, `breakpoint`, `interval`, `artLookup` (boolean), plus `onChange`, `onError`, `className` and `style`.

### Events

| Event | `detail` | When |
|---|---|---|
| `change` | `Track \| null` | The track, its now-playing state or its cover art changed (including the first result). `null` means the user has no listens yet. |
| `error` | `NowPlayingError` (or `Error`) | A request failed or the configuration is invalid. The widget keeps showing the last known track. |

`change` bubbles; `error` is fired on the element only (it doesn't bubble, so it never reaches `window.onerror` or error trackers like Sentry). Listen on the element itself. The element's `track` property holds the last received `Track | null`. After a failed request, the next successful one fires `change` again even if the track is the same, so you can clear an error message you're showing.

### Core API

```ts
import {
  getNowPlaying,
  watchNowPlaying,
  NowPlayingError,
  type Track,
  type WatchOptions,
} from 'now-playing-widget/core';

// The types, for reference:
type TrackShape = {
  title: string;
  artist: string;
  album?: string;
  artUrl?: string; // cover art; undefined when none is known
  url: string; // the original player (e.g. YouTube Music) when known, else the ListenBrainz profile
  nowPlaying: boolean;
  playedAt?: Date; // set when nowPlaying is false
};
const sameShape: TrackShape = {} as Track;

// One check ("playing now", then the latest listen if nothing is playing). Resolves null if the user has no listens yet.
const track: Track | null = await getNowPlaying({
  username: 'YOUR_LISTENBRAINZ_USERNAME',
  // endpoint: 'https://your-proxy.example.com/',     // optional
  // artLookup: false,                                // optional, skips the iTunes and MusicBrainz searches
  // signal: abortController.signal,                  // optional
});

// Poll. Calls onUpdate only when the track, its now-playing state or its cover art changes. Returns a stop function.
const options: WatchOptions = { username: 'YOUR_LISTENBRAINZ_USERNAME', interval: 30_000 };
const stop = watchNowPlaying(
  options,
  (t) => console.log(t?.title),
  (err) => {
    if (err instanceof NowPlayingError) console.warn(err.kind, err.code, err.message);
  },
);
stop();
```

`NowPlayingError.kind` is one of:

| `kind` | Meaning | `code` |
|---|---|---|
| `config` | Missing `username` or an invalid `endpoint`. Polling stops. | — |
| `listenbrainz` | ListenBrainz returned an error, e.g. `404` user not found. | ListenBrainz error code |
| `http` | Non-JSON or failed HTTP response (e.g. `429` rate limited). | HTTP status |
| `network` | The request didn't complete (offline, DNS, CORS). | — |
| `response` | The JSON didn't look like a ListenBrainz response. | — |

### CSS variables

Set these on `now-playing` (or any ancestor, e.g. `:root`).

| Variable | Default (light / dark) | Used for |
|---|---|---|
| `--np-bg` | `#fff` / `#18181b` | Background of pill, line, bar and sheet |
| `--np-bg-alt` | `#f4f4f5` / `#27272a` | Card background, Close button |
| `--np-fg` | `#18181b` / `#fafafa` | Main text |
| `--np-muted` | `#71717a` / `#a1a1aa` | Secondary text |
| `--np-accent` | `#2563eb` / `#60a5fa` | Equalizer bars, missing-art tile, focus ring |
| `--np-border` | `#e4e4e7` / `#3f3f46` | Border colour |
| `--np-border-width` | `1px` | Border width |
| `--np-radius` | `12px` | Corner radius (the pill is always fully rounded) |
| `--np-shadow` | `0 4px 16px rgba(0,0,0,.12)` | Box shadow |
| `--np-font` | system UI font | Body text |
| `--np-font-display` | `--np-font` | Track title |
| `--np-z` | `2147483000` | z-index of floating widget and sheet |
| `--np-inset` | `20px` | Distance from the screen corner |

### Parts

For anything the variables don't cover, style the shadow DOM parts with `now-playing::part(name)`:

| Part | Element |
|---|---|
| `container` | The widget itself (link on desktop, button on mobile) |
| `art` | Cover art (or the ♪ tile) |
| `title` | Track title |
| `artist` | Artist |
| `album` | Album (card and sheet) |
| `status` | "Now playing" / "Last played · 2h ago" / "Live" |
| `equalizer` | Animated bars, shown while playing |
| `sheet` | Mobile bottom sheet |
| `backdrop` | Dimmed overlay behind the sheet |
| `close` | The sheet's Close button |

## Theming

Dark theme regardless of the visitor's setting:

```css
now-playing {
  --np-bg: #0b0b0c;
  --np-bg-alt: #161618;
  --np-fg: #f4f4f5;
  --np-muted: #a1a1aa;
  --np-accent: #22c55e;
  --np-border: #27272a;
}
```

Match a site with a "poster" look: square corners, hard shadow, custom fonts:

```css
now-playing {
  --np-bg: #f2eee5;
  --np-bg-alt: #e8e2d5;
  --np-fg: #161616;
  --np-muted: #4a4740;
  --np-accent: #d9542b;
  --np-border: #161616;
  --np-border-width: 1.5px;
  --np-radius: 0;
  --np-shadow: 4px 4px 0 #161616;
  --np-font: "Inter", sans-serif;
  --np-font-display: "Space Grotesk", sans-serif;
}
now-playing::part(title) {
  letter-spacing: -0.01em;
}
```

## Privacy and proxies

The widget runs in the visitor's browser and contacts these services directly, so they see the visitor's IP address:

- **ListenBrainz** (`api.listenbrainz.org`): the track data.
- **Cover art:** YouTube thumbnails (`i.ytimg.com`), the Cover Art Archive (`coverartarchive.org`), the iTunes Search API (`itunes.apple.com`, images from `mzstatic.com`) and MusicBrainz (`musicbrainz.org`). `art-lookup="off"` turns off the iTunes and MusicBrainz searches.

Your listens on ListenBrainz are public anyway; the widget only shows the latest track.

ListenBrainz needs no key, so nothing secret is in your page. Your ListenBrainz *user token* belongs in your scrobbler only, never in a website.

To route requests through your own server (for caching, or to keep visitors' browsers from contacting ListenBrainz), set `endpoint` to a proxy that serves the same paths as `https://api.listenbrainz.org/1/`: the widget requests `{endpoint}user/{username}/playing-now` and `{endpoint}user/{username}/listens?count=1`. The proxy must send `access-control-allow-origin` if it's on another origin. Cover art lookups (iTunes Search API, MusicBrainz, Cover Art Archive, YouTube thumbnails) still go straight from the browser; set `art-lookup="off"` to avoid the iTunes and MusicBrainz searches.

## Behaviour and limitations

- **Polling:** the widget checks for a new track every `interval` (30 s by default) **only while the tab is visible**, and checks right away when the visitor comes back. Use one widget per page: each widget polls on its own. A check is one request while something is playing and two when nothing is ("playing now", then the latest listen).
- **Errors:** on failure it keeps showing the last known track and retries with backoff (doubling the interval, up to 5 minutes).
- **Delay:** expect up to about a minute between pressing play and the widget updating (scrobbler delay plus polling).
- **Pausing isn't instant:** ListenBrainz has no "paused" state. After you pause or stop, "now playing" clears when ListenBrainz expires it, after about the track's length.
- **Phones:** listening on your phone only shows up if a scrobbler app is set up there.
- **Cover art:** ListenBrainz doesn't store cover images, and "playing now" entries carry no release information, so the widget finds a cover itself, in this order:
  1. **YouTube thumbnail** when the scrobbler reports a YouTube / YouTube Music song address (`…/watch?v=…`). This is the exact art the player shows. Playing from a playlist page reports the playlist instead, so this step is skipped.
  2. **The listen's own release** in the [Cover Art Archive](https://coverartarchive.org), once ListenBrainz has matched it to MusicBrainz (usually only for "last played").
  3. **An [iTunes Search API](https://performance-partners.apple.com/search-api) search** for the artist and title. Apple uses the same romanized titles as YouTube Music ("Niji", where MusicBrainz has "虹"). It prefers the song on the album being played, otherwise the first exact title (never a live or remastered version from another album). One request per new song, cached for as long as the page is open.
  4. **A MusicBrainz search**, when iTunes has no match: the exact artist and title (a version such as "Title -Album Ver.-" also counts when its release is named like the album). It prefers the release named like the album, then official non-compilation releases, and uses the first release group that actually has a front cover in the Cover Art Archive (it checks up to 3).
  5. Otherwise a ♪ tile (also used when an image fails to load). Tracks that exist only on YouTube usually end up here.

  Steps 3 and 4 ignore case, accents and punctuation, so `L'Arc~en~Ciel` matches `L'Arc-en-Ciel`. Turn them off with `art-lookup="off"`. When a service is busy or unreachable and nothing was found, the widget shows ♪ and tries again 30 s later. In Node (using `/core` on a server), MusicBrainz rejects requests that don't identify the app, so only iTunes works there; pass `artLookup: false` to skip both.
- **Links:** the widget links to the track on your player (e.g. YouTube Music) when the scrobbler reports it. When YouTube Music reports only a playlist or channel page, it links to a YouTube Music search for the song instead. Otherwise it links to your ListenBrainz profile.
- **Accessibility:** the mobile sheet is a modal dialog (focus is moved in, kept inside, and returned on close; Escape closes it). New tracks are announced politely to screen readers. Animations are turned off when the visitor prefers reduced motion.
- **Server rendering:** the widget renders in the browser; on the server only the empty `<now-playing>` tag is output.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Widget never appears | No listens yet, or wrong username | Listen to the `error` event (see [Listening for changes](#listening-for-changes)): `kind: 'listenbrainz', code: 404` = user not found. Check your profile shows listens. |
| Widget never appears, error `kind: 'config'` | `username` missing, or `endpoint` isn't a valid URL | Set `username`; fix or remove `endpoint`. |
| Shows an old track, never "now playing" | Your player isn't sending listens | Check Web Scrobbler / Pano Scrobbler is connected to ListenBrainz; your profile should say "Playing now". |
| Still "now playing" after I stopped | ListenBrainz hasn't expired the now-playing state yet | Wait a few minutes; ListenBrainz doesn't know when you pause. |
| Vue warns "Failed to resolve component: now-playing" | Vue doesn't know it's a custom element | Add the `isCustomElement` option shown in [Vue](#vue). |
| `kind: 'network'` errors | Offline, blocked by an extension, or a proxy without CORS headers | Check the browser console; proxies must send `access-control-allow-origin`. |
| Covers my footer on mobile | The bar is pinned to the bottom of the screen | Add bottom padding to your page equal to the bar height (~56px), or use `mobile-variant="pill"`. |

## License

MIT
