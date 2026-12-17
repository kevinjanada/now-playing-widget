# Now-playing widget (Last.fm), design

Date: 2026-12-17
Status: approved 2026-12-17
Package name: **`now-playing-widget`** (unscoped; free on npm as of 2026-12-17).
Repo: **github.com/kevinjanada/now-playing-widget** (public, MIT).

## Intent

Kevin wants a "now playing" indicator on kevinjanada.com that shows what he's listening to on YouTube Music. He also wants it published to npm so other people can use it.

Data source: **Last.fm**. YouTube Music has no "now playing" API. `ytmusicapi` only exposes play history: it's Python-only, has no playing/paused state and needs fragile auth, so it was rejected. Users scrobble to Last.fm (YouTube Music via the Web Scrobbler extension on desktop, or Pano Scrobbler on Android). The widget reads Last.fm's public `user.getRecentTracks`, which flags the current track with `@attr.nowplaying="true"`. Because of this, the package works with any service that scrobbles: Spotify, Apple Music, etc.

kevinjanada.com is the first consumer and the real-world test, but the package is a general-purpose library and must not contain anything specific to Kevin's site.

## Goals

- Show the current track (title, artist, album, cover art) with a clear "live" signal (an animated equalizer) while something is playing.
- Drop into any site: plain HTML, Astro, React, Vue, Svelte.
- Three visual variants, each themeable.
- A data-only API for people who build their own UI.
- Needs no backend for the common case.

## Non-goals (v1)

- Playback control, progress bars, or exact paused state (Last.fm doesn't provide them).
- Data sources other than Last.fm. Design the core so another source could be added later, but don't build one.
- Official Vue and Svelte bindings. README recipes cover them (see "Framework usage").
- Server-side rendering of the widget's content. It renders on the client.

## Anti-goals (a failure even if it works)

- Forcing React (or any framework) on users who don't use it.
- Host-page CSS breaking the widget, or the widget's CSS leaking into the host page.
- Hammering Last.fm: polling from background tabs, duplicate in-flight requests, or polling faster than needed.
- A widget that looks broken: a blank box, the Last.fm grey-star placeholder image, or layout jumps while loading.
- Needing a build step or bundler just to use it in plain HTML.

## Constraints

- Zero runtime dependencies.
- Size target: under 9 KB min+gzip for the element and core together (raised from 8 KB for the cover-art lookup).
- Runs in the browser and calls `https://ws.audioscrobbler.com/2.0/` directly. The Last.fm API key is visible in the page. That's acceptable because only read-only methods are used and the shared secret is never needed. The README must say this plainly and document the `endpoint` option for people who want a proxy.
- kevinjanada.com is a static Astro site (nginx, no server code; React islands are available; no CSP today). The integration there must work with no backend.
- Accessible: keyboard-operable mobile sheet, sensible accessible names, and respect for `prefers-reduced-motion` (no equalizer animation and no slide animation when it's set).

## Approaches considered

1. **Plain custom element in TypeScript, Shadow DOM, zero deps (chosen).** It works everywhere and is the smallest. Rendering is hand-written, which is fine for three small views.
2. **Lit-based element.** Nicer templating, but adds ~6 KB plus a dependency for every user. Not worth it at this size.
3. **React component converted into a web component.** Rejected: it forces React onto non-React sites, which is an anti-goal.

Repo: a **new, separate GitHub repo** for the package (its own README, demo page, tests and publish workflow). kevinjanada.com installs it from npm like anyone else. Keeping it inside the site repo was rejected because it would mix a public library into a deploy repo.

## Package shape

One npm package with subpath exports:

| Import | Contents |
|---|---|
| `now-playing-widget` | `getNowPlaying()`, `watchNowPlaying()`, types, and the `<now-playing>` element (registers itself on import) |
| `now-playing-widget/core` | Core only, with no element registration (for SSR or data-only users) |
| `now-playing-widget/react` | `useNowPlaying()` hook and a thin `<NowPlaying>` React wrapper |

Also ship a ready-to-use browser build that can be loaded from a CDN with a `<script type="module">` tag (e.g. via jsDelivr/unpkg), so plain-HTML users need no bundler. React is an optional peer dependency, used only by `now-playing-widget/react`.

## Core API

```ts
type Track = {
  title: string;
  artist: string;
  album?: string;
  artUrl?: string;      // largest available; undefined if Last.fm only has the placeholder
  url: string;          // Last.fm track page
  nowPlaying: boolean;
  playedAt?: Date;      // set when not nowPlaying
};

getNowPlaying(opts: { username: string; apiKey?: string; endpoint?: string; signal?: AbortSignal }): Promise<Track | null>

watchNowPlaying(
  opts: { username; apiKey?; endpoint?; interval?: number /* ms, default 30000 */ },
  onUpdate: (track: Track | null) => void,
  onError?: (err: Error) => void,
): () => void   // stop
```

- `getNowPlaying` calls `user.getrecenttracks` with `limit=1&format=json` and returns the first track, or `null` if the user has no scrobbles.
- `endpoint` replaces the Last.fm base URL, for a proxy. When `endpoint` is set, `apiKey` is optional (the proxy adds it). The proxy must accept the same query parameters and return the same JSON.
- `watchNowPlaying` fetches right away, then polls on `interval` while `document.visibilityState === 'visible'`. It pauses when the tab is hidden and fetches right away when the tab becomes visible again. It never has two requests in flight. It only calls `onUpdate` when the track or the `nowPlaying` flag actually changes. On errors it keeps the last known track, calls `onError`, and backs off (doubling the interval up to 5 min) until a request succeeds. Several watchers with the same username and endpoint on one page share a single poller.
- Errors: Last.fm returns errors as JSON `{ error, message }`, sometimes with HTTP 200. Turn these into an `Error` carrying the Last.fm error code.

## The `<now-playing>` element

Attributes:

| Attribute | Values | Default | Notes |
|---|---|---|---|
| `username` | string | — | required |
| `api-key` | string | — | required unless `endpoint` is set |
| `endpoint` | URL | Last.fm | proxy |
| `variant` | `pill` \| `card` \| `line` | `pill` | desktop look |
| `mobile-variant` | `bar` \| `pill` \| `line` | same as `variant`; `card` becomes `bar` | mobile trigger |
| `idle` | `last-played` \| `hide` | `last-played` | what to show when nothing is playing |
| `position` | `bottom-right` \| `bottom-left` \| `inline` | `bottom-right` | `inline` = render in normal document flow, without floating. See "Position on mobile" |
| `breakpoint` | px number | `768` | below this width, mobile behaviour applies |
| `interval` | ms | `30000` | poll interval |

Events: `change` (`detail: Track | null`) fires when the track changes; `error` (`detail: Error`).

### Desktop (width ≥ breakpoint)

Floats in the chosen corner (fixed position, 20px inset), showing the `variant`:

- **pill**: rounded pill: small round cover art, equalizer (when playing), **title**, artist. Idle: greyscale art, "Last played", title, "· 2h ago".
- **card**: ~320px box: 64px cover art, label row (equalizer + "Now playing", or "Last played · 2h ago"), title in the display font, "artist · album". Hard offset shadow by default.
- **line**: text only, small uppercase label style: equalizer + "Listening to **Title** — Artist". Idle: "Last played **Title** — Artist · 2h ago".

The whole widget links to the track's Last.fm page (opens in a new tab).

### Mobile (width < breakpoint)

- **bar**: a thin bar pinned to the bottom of the viewport (small art, equalizer, title — artist, "Live" or "2h ago").
- **pill** / **line**: float bottom-right, as on desktop. Long text is cut off with an ellipsis, max width = viewport minus margins.
- Tapping any of the three opens a **bottom sheet** that slides up: large square art (capped height), "Now playing" / "Last played · 2h ago" label, big title, "artist · album", a small "via Last.fm" credit with a link to the track, and a Close button. A dim backdrop covers the page. The sheet closes on backdrop tap, Close, Escape, or a downward swipe. While the sheet is open, the floating pill/line fades out.
- **Position on mobile** *(builder-check call)*: pill and line follow `position`. `bottom-left` mirrors them to the left corner; `inline` keeps them in document flow. The bar ignores `position` and is always pinned to the viewport bottom, because pinning is what makes it a bar. The sheet is always a viewport overlay, whatever the position.
- Sheet accessibility: `role="dialog"`, `aria-modal="true"`, focus moves into the sheet when it opens and returns to the trigger when it closes, and focus is kept inside while it's open.

### States

- **Loading** (first fetch): render nothing, so there's no layout jump. With `position="inline"`, reserve no space either.
- **Playing**: animated equalizer, accent colour.
- **Idle**: with `idle="last-played"`, greyscale art, no equalizer, relative time ("just now", "5m ago", "2h ago", "3d ago"). With `idle="hide"`, render nothing.
- **Error**: render nothing if no track has ever loaded; otherwise keep showing the last known track.
- **No art**: Last.fm's placeholder image (the grey-star hash `2a96cbd8b46e442fc41c2b86b821562f`) counts as missing. Show a neutral generated tile (accent-coloured square with a ♪) instead.
- **Live region**: track changes are announced politely (`aria-live="polite"`), at most once per change.

### Theming

All variants read the same CSS custom properties (inheritable from the host page):

`--np-bg`, `--np-bg-alt` (card/sheet surface), `--np-fg`, `--np-muted`, `--np-accent` (equalizer, placeholder tile), `--np-border`, `--np-border-width`, `--np-radius`, `--np-shadow`, `--np-font`, `--np-font-display`, `--np-z` (z-index), `--np-inset` (distance from the corner).

`::part()` names for deeper styling: `container`, `art`, `title`, `artist`, `album`, `status`, `equalizer`, `sheet`, `backdrop`, `close`.

Defaults are neutral: system font, white/near-black, a blue accent, light and dark versions via `prefers-color-scheme`. Kevin's site overrides them.

## Framework usage

- **Plain HTML / Astro / Svelte**: use the tag directly. Astro: import `now-playing-widget` in a client `<script>`.
- **Vue**: the tag works directly; the README shows the one-line `compilerOptions.isCustomElement` config, plus a ~8-line composable built on `watchNowPlaying`.
- **Svelte data-only**: the README shows a ~5-line `readable()` store built on `watchNowPlaying`.
- **React**: `now-playing-widget/react` exports `useNowPlaying(opts) → { track, error, loading }` (built on `watchNowPlaying`) and `<NowPlaying {...attributes} onChange />`.
  - *(builder-check call)* Supports React 18 and 19 (peer range `^18 || ^19`). The wrapper attaches `change`/`error` with a ref and `addEventListener` and passes only string attributes, so it behaves the same on both versions.
  - Importing `now-playing-widget/react` (and `now-playing-widget/core`) on the server must be safe: no `window`, `document` or `customElements` access at module top level. The wrapper registers the element inside `useEffect` and renders only the bare `<now-playing>` tag on the server.

## Repo and release

- New public GitHub repo, MIT licence.
- TypeScript, built with tsup (ESM + `.d.ts`; plus the CDN bundle). pnpm.
- Tests with Vitest + happy-dom: response parsing (now playing, idle, no scrobbles, placeholder art, Last.fm error-in-200), watcher behaviour (visibility pause/resume, dedupe, backoff, change-only callbacks, shared poller), element rendering per variant/state, and the mobile sheet's open/close and focus handling.
- A `demo/` page (all variants and states with a mock data mode, plus a live mode for a real username) deployed to GitHub Pages, so people can try it before installing.
- Releases: publish to npm from GitHub Actions on version tag, with npm provenance.
  - **Manual step for Kevin** *(builder-check call)*: set up npm trusted publishing for the repo (preferred), or add an `NPM_TOKEN` secret.
  - If the name is scoped, publish with `--access public`.
  - The first publish can be done by hand from Kevin's machine if that's simpler.
- **README.md** (written for both humans and AI coding agents; see "README" below).

## README

`README.md` is a first-class deliverable. It's for two readers: people skimming GitHub or npm, and AI coding agents asked to "add a now-playing widget to my site". It must be usable on its own (it's what npm shows), with no need to read the source.

Structure, in this order:

1. **One-paragraph summary** of what it does and how it works (Last.fm scrobbles → widget), plus a screenshot or GIF of the three variants and a link to the demo.
2. **Quick start** that works with a copy-paste: install, then the smallest working snippet for plain HTML (CDN `<script type="module">`), with placeholders clearly marked (`YOUR_LASTFM_USERNAME`, `YOUR_LASTFM_API_KEY`).
3. **Prerequisites / setup**:
   - Create a Last.fm account and get an API key.
   - Connect your music service: YouTube Music via Web Scrobbler on desktop or Pano Scrobbler on Android; Spotify via its built-in Last.fm connection.
   - Verify it works: your profile shows "Scrobbling now".
4. **Framework recipes**, one complete, runnable snippet each: plain HTML, Astro, React (element and `useNowPlaying`), Vue (including the `isCustomElement` config and the composable), Svelte (element and the `readable()` store), Next.js (client component note).
5. **Reference**:
   - The full attribute table (name, values, default, description).
   - Events with their `detail` types.
   - The core API signatures with the `Track` type in full, as TypeScript.
   - Every `--np-*` CSS variable with its default.
   - Every `::part()` name.
6. **Theming examples**: a dark theme and a "match my site" example.
7. **Security note**: the API key is visible in the page and why that's acceptable; a minimal proxy example (e.g. a ~15-line Cloudflare Worker) using `endpoint`.
8. **Behaviour and limitations**:
   - Polling, pausing in background tabs, backoff.
   - Up to ~1 min delay.
   - Pause isn't instant.
   - Listening on a phone needs a scrobbler app.
   - What happens on errors.
9. **Troubleshooting**: a short table of symptom → cause → fix (e.g. "widget never appears" → no scrobbles yet / wrong username / key invalid, and how to tell from the `error` event).

Rules that make it work well for AI agents:

- Every code block is complete and correct as written: real import paths, no `...` inside code.
- Exact package name and subpath imports used consistently.
- Placeholders always in `ALL_CAPS`.
- The reference section is the single source of truth: tables, not prose.
- The README examples are checked in CI: a test extracts the TypeScript/JS snippets and type-checks them against the built package, so they can't drift.

Also ship an `llms.txt` at the repo root: a short index pointing to the README sections, so agents that look for it find the right parts quickly. *(Proposal; drop if unwanted.)*

## kevinjanada.com integration (after the first release)

*(builder-check call)* This gets its own short plan in the kevinjanada.com repo once the package is published. The package plan stops at the first npm release.

- `pnpm add now-playing-widget`; render `<now-playing>` once in the shared layout so it appears on every page, with `variant="card"`, `mobile-variant="bar"`, `idle="last-played"`.
- Theme it with the site palette in `src/styles/global.css`: paper `#f2eee5`, paper-dark `#e8e2d5` for the surface, ink `#161616` for text/border, muted `#4a4740`, clay `#d9542b` as the accent, Space Grotesk as the display font, Inter as the body font, a hard `4px 4px 0` ink shadow, square corners.
- Last.fm username and API key go in public build-time env vars (they're public by design).
- Check that it doesn't cover the footer content on mobile (add bottom padding equal to the bar height if needed).

## Left to the builder

- Internal file layout, rendering approach inside the element, and how the shared poller is keyed.
- Exact pixel sizes and animation timings, within the mockups' spirit (`.superpowers/brainstorm/*/content/placement-v3.html` in the kevinjanada.com repo).
- Swipe-to-close implementation details.
- The default neutral palette values.


## Amendment (2026-12-17): ListenBrainz source

New Last.fm API keys now require a paid Last.fm Pro subscription, which breaks the "free for anyone" goal. ListenBrainz is added as a second source and is the default when no API key is given:

- `source="listenbrainz" | "lastfm"` (attribute, React prop, core option). Unset: `lastfm` if `apiKey` is set, else `listenbrainz`.
- ListenBrainz reads `GET /1/user/{user}/playing-now`, then `GET /1/user/{user}/listens?count=1` when nothing is playing. No key; CORS is open.
- Cover art comes from the Cover Art Archive (`caa_release_mbid` + `caa_id`, else `release_mbid` → `front-250`); release ids must be UUIDs.
- The track link is the scrobbler's `origin_url` (e.g. YouTube Music) when it's http(s), else the user's ListenBrainz profile.
- New error kind `listenbrainz` (code = ListenBrainz error code, e.g. 404 unknown user). `Track` gains `source`.
- On mobile, the `bar` honours `position="inline"` (it stays in page flow); otherwise it is pinned to the bottom of the screen.

## Amendment (2026-12-17): cover art for ListenBrainz

ListenBrainz listens carry no image, and "playing now" carries no MusicBrainz ids, so tracks showed the ♪ tile while playing. Order of cover sources for ListenBrainz: YouTube thumbnail from `origin_url` (`watch?v=` / `youtu.be`, `i.ytimg.com/vi/{id}/mqdefault.jpg`) → the listen's Cover Art Archive release → MusicBrainz recording search with exact normalised artist + title and score ≥ 90, release-group cover, cached per track (errors retried after 60 s) → ♪. `art-lookup="off"` / `artLookup: false` disables the search.
