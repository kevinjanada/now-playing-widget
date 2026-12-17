# now-playing-widget

Show what you're listening to on any website. `now-playing-widget` reads your [Last.fm](https://www.last.fm) scrobbles and renders a small "now playing" widget: a pill, a card or a line of text, with a slide-up sheet on mobile. It works with any music service that scrobbles to Last.fm (YouTube Music, Spotify, Apple Music, Tidal…), has zero dependencies (about 7 KB gzipped), and works in plain HTML, Astro, React, Vue, Svelte and Next.js. There's also a data-only API if you want to build your own UI.

![The pill, card and line variants, each shown playing and idle](https://raw.githubusercontent.com/kevinjanada/now-playing-widget/main/docs/screenshot.png)

**[Live demo →](https://kevinjanada.github.io/now-playing-widget/)**

- [Quick start](#quick-start)
- [Setup: Last.fm and your music service](#setup-lastfm-and-your-music-service)
- [Framework recipes](#framework-recipes)
- [Reference](#reference)
- [Theming](#theming)
- [Security: the API key and proxies](#security-the-api-key-and-proxies)
- [Behaviour and limitations](#behaviour-and-limitations)
- [Troubleshooting](#troubleshooting)

## Quick start

Paste this into any HTML page and replace the two placeholders:

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/now-playing-widget/dist/cdn.min.js"></script>

<now-playing username="YOUR_LASTFM_USERNAME" api-key="YOUR_LASTFM_API_KEY"></now-playing>
```

A pill appears in the bottom-right corner with your current track, or your last played track when you're not listening.

With a bundler, install from npm instead:

```sh
npm install now-playing-widget
```

```ts
import 'now-playing-widget'; // registers <now-playing>
```

## Setup: Last.fm and your music service

1. **Create a Last.fm account** at [last.fm/join](https://www.last.fm/join).
2. **Get an API key** at [last.fm/api/account/create](https://www.last.fm/api/account/create). Only the "API key" is needed; never put the "shared secret" in a web page.
3. **Connect your music service** so it scrobbles to Last.fm:

   | Service | How |
   |---|---|
   | YouTube Music (desktop) | Install the [Web Scrobbler](https://web-scrobbler.com/) browser extension and sign in to Last.fm from its settings. |
   | YouTube Music (Android) | Install [Pano Scrobbler](https://github.com/kawaiiDango/pano-scrobbler) and allow notification access. |
   | Spotify | Spotify settings → Social → Connect to Last.fm (or [last.fm/settings/applications](https://www.last.fm/settings/applications)). |
   | Apple Music, Tidal, others | Web Scrobbler on desktop; on phones, a scrobbler app for your platform. |

4. **Check it works**: play a song, then open `https://www.last.fm/user/YOUR_LASTFM_USERNAME`. The track should show as "Scrobbling now".

## Framework recipes

Every recipe below uses the same `<now-playing>` element (see [Attributes](#attributes)). Replace `YOUR_LASTFM_USERNAME` and `YOUR_LASTFM_API_KEY`.

### Plain HTML

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/now-playing-widget/dist/cdn.min.js"></script>
<now-playing
  username="YOUR_LASTFM_USERNAME"
  api-key="YOUR_LASTFM_API_KEY"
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
    <now-playing username="YOUR_LASTFM_USERNAME" api-key="YOUR_LASTFM_API_KEY" variant="card"></now-playing>
    <script>
      import 'now-playing-widget';
    </script>
  </body>
</html>
```

### React

The wrapper component (React 18 and 19). It registers the element in the browser only, so it's safe to render on the server.

```tsx
import { NowPlaying } from 'now-playing-widget/react';

export function Footer() {
  return (
    <NowPlaying
      username="YOUR_LASTFM_USERNAME"
      apiKey="YOUR_LASTFM_API_KEY"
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
  const { track, error, loading } = useNowPlaying({ username: 'YOUR_LASTFM_USERNAME', apiKey: 'YOUR_LASTFM_API_KEY' });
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
  return <NowPlaying username="YOUR_LASTFM_USERNAME" apiKey="YOUR_LASTFM_API_KEY" variant="pill" />;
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
  <now-playing username="YOUR_LASTFM_USERNAME" api-key="YOUR_LASTFM_API_KEY" variant="card" />
</template>
```

Data-only composable:

```ts
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { watchNowPlaying, type Track } from 'now-playing-widget/core';

export function useNowPlaying(username: string, apiKey: string) {
  const track = ref<Track | null>(null);
  const error = ref<Error | null>(null);
  let stop: (() => void) | undefined;
  onMounted(() => {
    stop = watchNowPlaying(
      { username, apiKey },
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

<now-playing username="YOUR_LASTFM_USERNAME" api-key="YOUR_LASTFM_API_KEY" variant="line"></now-playing>
```

Data-only store:

```ts
import { readable } from 'svelte/store';
import { watchNowPlaying, type Track } from 'now-playing-widget/core';

export const nowPlaying = readable<Track | null>(null, (set) =>
  watchNowPlaying({ username: 'YOUR_LASTFM_USERNAME', apiKey: 'YOUR_LASTFM_API_KEY' }, set),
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
| `now-playing-widget/core` | `getNowPlaying()`, `watchNowPlaying()`, `parseRecentTracks()`, `NowPlayingError`, types. No DOM, safe on the server. |
| `now-playing-widget/react` | `NowPlaying` component and `useNowPlaying()` hook. Safe on the server. |
| `https://cdn.jsdelivr.net/npm/now-playing-widget/dist/cdn.min.js` | Single-file ES module for `<script type="module">`. |

### Attributes

| Attribute | Values | Default | Description |
|---|---|---|---|
| `username` | string | (required) | Last.fm username. |
| `api-key` | string | (required unless `endpoint` is set) | Last.fm API key. |
| `endpoint` | URL | `https://ws.audioscrobbler.com/2.0/` | Replaces the Last.fm API URL, e.g. [a proxy](#security-the-api-key-and-proxies). Relative URLs resolve against the page. |
| `variant` | `pill` \| `card` \| `line` | `pill` | Look on screens at least `breakpoint` wide. |
| `mobile-variant` | `bar` \| `pill` \| `line` | same as `variant` (`card` → `bar`) | Look on narrower screens. Tapping it opens a bottom sheet with the full details. |
| `idle` | `last-played` \| `hide` | `last-played` | When nothing is playing: show the last played track, or nothing. |
| `position` | `bottom-right` \| `bottom-left` \| `inline` | `bottom-right` | Float in a corner, or render in normal page flow. On mobile the `bar` is pinned to the bottom of the screen unless `inline`. |
| `breakpoint` | number (px) | `768` | Below this viewport width the mobile look is used. |
| `interval` | number (ms) | `30000` | How often to check Last.fm. Minimum `10000`. |

React props use camelCase: `username`, `apiKey`, `endpoint`, `variant`, `mobileVariant`, `idle`, `position`, `breakpoint`, `interval`, plus `onChange`, `onError`, `className` and `style`.

### Events

| Event | `detail` | When |
|---|---|---|
| `change` | `Track \| null` | The track or its now-playing state changed (including the first result). `null` means the user has no scrobbles. |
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
  artUrl?: string; // largest cover art; undefined when Last.fm has none
  url: string; // Last.fm track page
  nowPlaying: boolean;
  playedAt?: Date; // set when nowPlaying is false
};
const sameShape: TrackShape = {} as Track;

// One request. Resolves null if the user has no scrobbles.
const track: Track | null = await getNowPlaying({
  username: 'YOUR_LASTFM_USERNAME',
  apiKey: 'YOUR_LASTFM_API_KEY',
  // endpoint: 'https://your-proxy.example.com/lastfm', // optional
  // signal: abortController.signal,                   // optional
});

// Poll. Calls onUpdate only when the track changes. Returns a stop function.
const options: WatchOptions = { username: 'YOUR_LASTFM_USERNAME', apiKey: 'YOUR_LASTFM_API_KEY', interval: 30_000 };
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
| `config` | Missing `username`, or neither `apiKey` nor `endpoint`, or an invalid `endpoint`. Polling stops. | — |
| `lastfm` | Last.fm returned an error, e.g. `6` user not found, `10` invalid API key, `29` rate limit. | Last.fm error code |
| `http` | Non-JSON or failed HTTP response. | HTTP status |
| `network` | The request didn't complete (offline, DNS, CORS). | — |
| `response` | The JSON didn't look like a Last.fm response. | — |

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

## Security: the API key and proxies

By default the widget calls Last.fm straight from the visitor's browser, so **your API key is visible in the page source**. That's how Last.fm keys are meant to be used for read-only calls: the key only allows reading public data (like your recent tracks), and the widget never needs the shared secret. The worst case is someone using your key and hitting its rate limit.

If you'd rather keep the key private, run a small proxy and set `endpoint`. The widget sends the same query string Last.fm expects; the proxy adds the key. Example Cloudflare Worker (set `LASTFM_API_KEY` and `LASTFM_USER` as secrets):

```js
export default {
  /**
   * @param {Request} request
   * @param {{ LASTFM_API_KEY: string, LASTFM_USER: string }} env
   */
  async fetch(request, env) {
    const incoming = new URL(request.url);
    const upstream = new URL('https://ws.audioscrobbler.com/2.0/');
    upstream.searchParams.set('method', 'user.getrecenttracks');
    upstream.searchParams.set('user', env.LASTFM_USER); // only ever your account
    upstream.searchParams.set('limit', incoming.searchParams.get('limit') ?? '1');
    upstream.searchParams.set('format', 'json');
    upstream.searchParams.set('api_key', env.LASTFM_API_KEY);
    const res = await fetch(upstream);
    return new Response(res.body, {
      status: res.status,
      headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
    });
  },
};
```

```html
<now-playing username="YOUR_LASTFM_USERNAME" endpoint="https://YOUR_WORKER.workers.dev/"></now-playing>
```

## Behaviour and limitations

- **Polling:** the widget checks Last.fm every `interval` (30 s by default) **only while the tab is visible**, and checks right away when the visitor comes back. Several widgets for the same user on one page share one request.
- **Errors:** on failure it keeps showing the last known track and retries with backoff (doubling the interval, up to 5 minutes).
- **Delay:** expect up to about a minute between pressing play and the widget updating (scrobbler delay plus polling).
- **Pausing isn't instant:** Last.fm has no "paused" state. After you pause or stop, "now playing" clears when Last.fm expires it, usually within a few minutes.
- **Phones:** listening on your phone only shows up if a scrobbler app is set up there.
- **Missing art:** when Last.fm has no cover (or the image fails to load), a ♪ tile is shown instead.
- **Accessibility:** the mobile sheet is a modal dialog (focus is moved in, kept inside, and returned on close; Escape closes it). New tracks are announced politely to screen readers. Animations are turned off when the visitor prefers reduced motion.
- **Server rendering:** the widget renders in the browser; on the server only the empty `<now-playing>` tag is output.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Widget never appears | No scrobbles yet, wrong username, or invalid key | Listen to the `error` event (see [Listening for changes](#listening-for-changes)); `kind: 'lastfm', code: 6` = user not found, `code: 10` = invalid API key. Check your profile shows scrobbles. |
| Widget never appears, error `kind: 'config'` | `username` or `api-key` missing | Set both attributes (or `endpoint` instead of `api-key`). |
| Shows an old track, never "now playing" | Your player isn't scrobbling | Check Web Scrobbler / Pano Scrobbler is connected; your Last.fm profile should say "Scrobbling now". |
| Still "now playing" after I stopped | Last.fm hasn't expired the now-playing flag yet | Wait a few minutes; this is a Last.fm limitation. |
| Vue warns "Failed to resolve component: now-playing" | Vue doesn't know it's a custom element | Add the `isCustomElement` option shown in [Vue](#vue). |
| `kind: 'network'` errors | Offline, blocked by an extension, or a proxy without CORS headers | Check the browser console; proxies must send `access-control-allow-origin`. |
| Covers my footer on mobile | The bar is pinned to the bottom of the screen | Add bottom padding to your page equal to the bar height (~56px), or use `mobile-variant="pill"`. |

## License

MIT
