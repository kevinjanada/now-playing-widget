# now-playing-widget Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and publish `now-playing-widget`, a zero-dependency npm package: a `<now-playing>` web component plus a data core and React bindings that show a user's current or last Last.fm track.

**Architecture:** A framework-free core (`parse` → `getNowPlaying` → shared-poller `watchNowPlaying`) feeds a hand-written custom element (Shadow DOM, string templates with escaping, `matchMedia` for desktop/mobile). React bindings are thin layers over the core and the element. tsup builds ESM entry points plus a single-file minified CDN bundle. A static demo page uses JSON fixtures through the `endpoint` option, so it needs no mock mode in the library.

**Tech Stack:** TypeScript 5, tsup, Vitest + happy-dom, @testing-library/react, pnpm, Node ≥ 20, GitHub Actions (CI, Pages, npm publish with provenance).

**Spec:** `docs/superpowers/specs/2026-12-17-now-playing-widget-design.md`. It's copied into the new repo in Task 1. Read it alongside this plan. Visual reference: `docs/design/mockup.html`, also copied in Task 1.

**Repo location:** `~/projects/now-playing-widget` (new repo). All paths below are relative to it.

## Global Constraints

- Package name `now-playing-widget`; repo `github.com/kevinjanada/now-playing-widget`; MIT licence; custom element tag `now-playing`.
- Zero runtime dependencies. `react` is an optional peer dependency, `^18 || ^19`.
- CDN bundle (element + core) under **8192 bytes** min+gzip.
- Last.fm base URL `https://ws.audioscrobbler.com/2.0/`; method `user.getrecenttracks`, `limit=1`, `format=json`.
- Defaults: `variant="pill"`, `mobile-variant` = `variant` (`card` → `bar`), `idle="last-played"`, `position="bottom-right"`, `breakpoint=768`, `interval=30000`.
- Backoff on errors doubles the interval, capped at 300000 ms. *(Plan call: intervals below 10000 ms are clamped to 10000 to avoid hammering.)*
- Last.fm placeholder art hash: `2a96cbd8b46e442fc41c2b86b821562f`.
- Desktop floating inset 20px (`--np-inset`).
- CSS variables (exact names): `--np-bg --np-bg-alt --np-fg --np-muted --np-accent --np-border --np-border-width --np-radius --np-shadow --np-font --np-font-display --np-z --np-inset`.
- Parts (exact names): `container art title artist album status equalizer sheet backdrop close`.
- Respect `prefers-reduced-motion` (no equalizer and no slide animation) and `prefers-color-scheme` (neutral light/dark defaults).
- `now-playing-widget`, `/core` and `/react` must import without errors in Node (no top-level `window`/`document`/`customElements`/`HTMLElement`).
- Never interpolate track data into HTML unescaped. Only `http:`/`https:` URLs go into `href`/`src`.

## Review Focus

1. **Hostile or odd track text** (`<img onerror>`, quotes, `&`, emoji, 300-char titles): it must render as plain text, and long text must be cut off with an ellipsis in pill/line/bar. Tests in Task 4 (escaping) and Task 4 (CSS has `text-overflow: ellipsis` on title/artist in pill/line/bar).
2. **Last.fm response quirks**: when a track is playing, `limit=1` returns 2 items; `track` can be a single object instead of an array; empty strings in `album['#text']` and `image[].#text`; a Last.fm error inside HTTP 200; an HTML 5xx body. None of these may throw past the core or show "undefined". Tests in Task 1 and Task 2.
3. **Missing or bad config** (no `username`, or no `api-key` and no `endpoint`, or junk `variant`/`breakpoint` values): no fetch, nothing rendered, one `error` event of kind `config`, and junk values fall back to defaults. Tests in Task 2 and Task 4.
4. **Element lifecycle**: removing the element stops its watcher, timers and media listeners. Re-adding or changing `username` starts a fresh watcher. Two elements for the same user make one request per interval. Tests in Task 3 and Task 4.
5. **Stale idle time**: `onUpdate` fires only on change, so "2h ago" must still refresh on its own (a 60 s re-render tick while idle), and a clock-skewed future `playedAt` shows "just now". Tests in Task 4.

---

## File Structure

```
package.json  tsconfig.json  tsup.config.ts  vitest.config.ts  LICENSE  .gitignore
src/
  core/types.ts        Track, option types, NowPlayingError
  core/parse.ts        parseRecentTracks(json) → Track | null
  core/fetch.ts        getNowPlaying(opts)
  core/watch.ts        watchNowPlaying(opts, onUpdate, onError) with shared pollers
  core/index.ts        public core exports
  element/config.ts    readConfig(el) → ElementConfig (attribute parsing + defaults)
  element/time.ts      relativeTime(date, now)
  element/escape.ts    esc(), safeUrl()
  element/styles.ts    CSS string for the shadow root
  element/render.ts    renderTrigger(), renderSheet(), statusLabel(): pure string renderers
  element/element.ts   createNowPlayingClass(): the custom element class (factory, SSR-safe)
  element/define.ts    defineNowPlaying()
  index.ts             main entry: re-export core, call defineNowPlaying()
  react/index.ts       useNowPlaying(), NowPlaying
tests/
  fixtures/*.json      Last.fm response fixtures
  *.test.ts(x)
demo/                  index.html, demo.css, fixtures/*.json
scripts/check-size.mjs  scripts/check-readme.mjs  scripts/build-demo.mjs
README.md  llms.txt
.github/workflows/ci.yml  release.yml  pages.yml
docs/design/spec.md  docs/design/mockup.html
```

---

### Task 1: Repo scaffold, types and response parsing

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `LICENSE`, `.gitignore`, `docs/design/spec.md`, `docs/design/mockup.html`
- Create: `src/core/types.ts`, `src/core/parse.ts`
- Create: `tests/fixtures/{playing,idle,empty,single-object,placeholder-art,error-200}.json`
- Test: `tests/parse.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type Track = { title: string; artist: string; album?: string; artUrl?: string; url: string; nowPlaying: boolean; playedAt?: Date };
  export type NowPlayingOptions = { username: string; apiKey?: string; endpoint?: string };
  export type GetNowPlayingOptions = NowPlayingOptions & { signal?: AbortSignal };
  export type WatchOptions = NowPlayingOptions & { interval?: number };
  export type NowPlayingErrorKind = 'config' | 'network' | 'http' | 'lastfm' | 'response';
  export class NowPlayingError extends Error { readonly kind: NowPlayingErrorKind; readonly code?: number; constructor(kind, message, code?) } // name = 'NowPlayingError'
  export function parseRecentTracks(json: unknown): Track | null;  // throws NowPlayingError
  ```

- [ ] **Step 1: Create the repo and tooling**

```bash
mkdir -p ~/projects/now-playing-widget && cd ~/projects/now-playing-widget && git init -b main
cp ~/projects/kevinjanada.com/docs/superpowers/specs/2026-12-17-now-playing-widget-design.md docs/design/spec.md   # mkdir -p docs/design first
cp ~/projects/kevinjanada.com/.superpowers/brainstorm/37630-1797470578/content/placement-v3.html docs/design/mockup.html
```

`package.json` (exact fields; add devDependencies with `pnpm add -D typescript tsup vitest happy-dom @testing-library/react @testing-library/dom react react-dom @types/react @types/react-dom`):
```json
{
  "name": "now-playing-widget",
  "version": "0.0.0",
  "description": "Show what you're listening to (via Last.fm) on any website: a zero-dependency web component plus React hook.",
  "license": "MIT",
  "type": "module",
  "repository": { "type": "git", "url": "git+https://github.com/kevinjanada/now-playing-widget.git" },
  "keywords": ["lastfm", "now-playing", "web-component", "scrobble", "music", "widget", "react"],
  "engines": { "node": ">=20" },
  "exports": {
    ".": { "types": "./dist/index.d.ts", "import": "./dist/index.js" },
    "./core": { "types": "./dist/core.d.ts", "import": "./dist/core.js" },
    "./react": { "types": "./dist/react.d.ts", "import": "./dist/react.js" },
    "./cdn": "./dist/cdn.min.js",
    "./package.json": "./package.json"
  },
  "files": ["dist", "README.md", "llms.txt"],
  "sideEffects": ["./dist/index.js", "./dist/cdn.min.js"],
  "peerDependencies": { "react": "^18 || ^19" },
  "peerDependenciesMeta": { "react": { "optional": true } },
  "scripts": {
    "build": "tsup",
    "test": "vitest run",
    "typecheck": "tsc --noEmit",
    "check:size": "node scripts/check-size.mjs",
    "check:readme": "node scripts/check-readme.mjs",
    "demo": "node scripts/build-demo.mjs"
  }
}
```
`tsconfig.json`: `strict`, `target ES2020`, `module ESNext`, `moduleResolution Bundler`, `lib ["ES2020","DOM","DOM.Iterable"]`, `jsx react-jsx`, `noEmit true`, include `src tests`. `vitest.config.ts`: `environment: 'happy-dom'`. (`tsup.config.ts` is created in Task 6.) `.gitignore`: `node_modules dist site coverage`. `LICENSE`: MIT, "Copyright (c) 2026 Kevin Janada".

- [ ] **Step 2: Write fixtures.** They're real Last.fm shapes. `playing.json` has 2 tracks (first is now playing, with no `date`):

```json
{"recenttracks":{"track":[
 {"artist":{"mbid":"","#text":"M83"},"streamable":"0","image":[{"size":"small","#text":"https://lastfm.freetls.fastly.net/i/u/34s/abc.jpg"},{"size":"medium","#text":"https://lastfm.freetls.fastly.net/i/u/64s/abc.jpg"},{"size":"large","#text":"https://lastfm.freetls.fastly.net/i/u/174s/abc.jpg"},{"size":"extralarge","#text":"https://lastfm.freetls.fastly.net/i/u/300x300/abc.jpg"}],"mbid":"","album":{"mbid":"","#text":"Hurry Up, We're Dreaming"},"name":"Midnight City","@attr":{"nowplaying":"true"},"url":"https://www.last.fm/music/M83/_/Midnight+City"},
 {"artist":{"mbid":"","#text":"Daft Punk"},"streamable":"0","image":[{"size":"extralarge","#text":"https://lastfm.freetls.fastly.net/i/u/300x300/def.jpg"}],"mbid":"","album":{"mbid":"","#text":"Discovery"},"name":"Digital Love","url":"https://www.last.fm/music/Daft+Punk/_/Digital+Love","date":{"uts":"1797465600","#text":"17 Dec 2026, 00:00"}}
],"@attr":{"user":"rj","totalPages":"1","page":"1","perPage":"1","total":"1"}}}
```
- `idle.json`: only the Daft Punk item.
- `empty.json`: `"track": []`.
- `single-object.json`: `track` is the Daft Punk object (not an array).
- `placeholder-art.json`: the Daft Punk item with every image `#text` = `https://lastfm.freetls.fastly.net/i/u/300x300/2a96cbd8b46e442fc41c2b86b821562f.png`, plus `album["#text"]` = `""`.
- `error-200.json`: `{"error":6,"message":"User not found"}`.

- [ ] **Step 3: Write failing tests** in `tests/parse.test.ts`:

```ts
it('picks the now-playing item', () => expect(parseRecentTracks(playing)).toEqual({ title: 'Midnight City', artist: 'M83', album: "Hurry Up, We're Dreaming", artUrl: 'https://lastfm.freetls.fastly.net/i/u/300x300/abc.jpg', url: 'https://www.last.fm/music/M83/_/Midnight+City', nowPlaying: true }));
it('idle track has playedAt from date.uts', () => { const t = parseRecentTracks(idle)!; expect(t.nowPlaying).toBe(false); expect(t.playedAt).toEqual(new Date(1797465600 * 1000)); });
it('empty → null', () => expect(parseRecentTracks(empty)).toBeNull());
it('single object track is accepted', () => expect(parseRecentTracks(single)!.title).toBe('Digital Love'));
it('placeholder art and empty album → undefined', () => { const t = parseRecentTracks(placeholder)!; expect(t.artUrl).toBeUndefined(); expect(t.album).toBeUndefined(); });
it('Last.fm error object → NowPlayingError lastfm with code', () => expect(() => parseRecentTracks(error200)).toThrow(expect.objectContaining({ kind: 'lastfm', code: 6, message: 'User not found' })));
it('malformed shape → NowPlayingError response', () => { for (const bad of [null, 'x', {}, { recenttracks: {} }]) expect(() => parseRecentTracks(bad)).toThrow(expect.objectContaining({ kind: 'response' })); });
it('non-http art url is dropped', () => { /* clone idle, set extralarge #text to 'javascript:alert(1)' */ expect(t.artUrl).toBeUndefined(); });
```

- [ ] **Step 4: Run** `pnpm vitest run tests/parse.test.ts`. Expected: FAIL (module not found).

- [ ] **Step 5: Implement** `src/core/types.ts` and `parseRecentTracks` in `src/core/parse.ts`.
  - Normalise `track` to an array; prefer the item whose `@attr.nowplaying === 'true'`, otherwise take the first item.
  - `artist` comes from `artist['#text'] ?? artist.name`.
  - Art: prefer the `extralarge` image, falling back to the last non-empty one. Reject the placeholder hash and anything that isn't http(s).

- [ ] **Step 6: Run** the same command. Expected: PASS.

- [ ] **Step 7: Commit:** `git add -A && git commit -m "feat(core): types and Last.fm recent-tracks parsing"`

---

### Task 2: `getNowPlaying`

**Files:**
- Create: `src/core/fetch.ts`
- Test: `tests/fetch.test.ts`

**Interfaces:**
- Consumes: `parseRecentTracks`, `NowPlayingError`, option types (Task 1).
- Produces:
  - `export const LASTFM_BASE = 'https://ws.audioscrobbler.com/2.0/'`
  - `export function buildRequestUrl(opts: NowPlayingOptions): string` (throws NowPlayingError `config`)
  - `export function getNowPlaying(opts: GetNowPlayingOptions): Promise<Track | null>`

- [ ] **Step 1: Write failing tests** (stub `globalThis.fetch` with `vi.fn`):

```ts
it('builds the Last.fm URL', () => { const u = new URL(buildRequestUrl({ username: 'rj', apiKey: 'K' })); expect(u.origin + u.pathname).toBe('https://ws.audioscrobbler.com/2.0/'); expect(Object.fromEntries(u.searchParams)).toEqual({ method: 'user.getrecenttracks', user: 'rj', limit: '1', format: 'json', api_key: 'K' }); });
it('endpoint replaces base and api key is optional', () => { const u = new URL(buildRequestUrl({ username: 'rj', endpoint: 'https://proxy.example/lfm' })); expect(u.origin + u.pathname).toBe('https://proxy.example/lfm'); expect(u.searchParams.has('api_key')).toBe(false); });
it('relative endpoint resolves against location', () => expect(buildRequestUrl({ username: 'rj', endpoint: './fixtures/playing.json' })).toMatch(/^http.*\/fixtures\/playing\.json\?/));
it('missing username or credentials → config error, no fetch', async () => { await expect(getNowPlaying({ username: '', apiKey: 'K' })).rejects.toMatchObject({ kind: 'config' }); await expect(getNowPlaying({ username: 'rj' })).rejects.toMatchObject({ kind: 'config' }); expect(fetch).not.toHaveBeenCalled(); });
it('returns parsed track', async () => { mockJson(200, playing); expect((await getNowPlaying(opts))!.nowPlaying).toBe(true); });
it('Last.fm error in HTTP 200 → lastfm error', async () => { mockJson(200, error200); await expect(getNowPlaying(opts)).rejects.toMatchObject({ kind: 'lastfm', code: 6 }); });
it('Last.fm error in HTTP 403 → lastfm error', async () => { mockJson(403, { error: 10, message: 'Invalid API key' }); await expect(getNowPlaying(opts)).rejects.toMatchObject({ kind: 'lastfm', code: 10 }); });
it('HTML 503 → http error with status', async () => { mockText(503, '<html>down</html>'); await expect(getNowPlaying(opts)).rejects.toMatchObject({ kind: 'http', code: 503 }); });
it('fetch rejects → network error', async () => { fetch.mockRejectedValue(new TypeError('Failed to fetch')); await expect(getNowPlaying(opts)).rejects.toMatchObject({ kind: 'network' }); });
it('abort propagates as AbortError, not wrapped', async () => { fetch.mockRejectedValue(new DOMException('aborted', 'AbortError')); await expect(getNowPlaying(opts)).rejects.toMatchObject({ name: 'AbortError' }); });
```

- [ ] **Step 2: Run** `pnpm vitest run tests/fetch.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `buildRequestUrl` and `getNowPlaying` in `src/core/fetch.ts`.
  - `new URL(endpoint ?? LASTFM_BASE, globalThis.location?.href)`. If that throws, it's a `config` error.
  - Call `fetch(url, { signal })`.
  - Then `res.json()`. If JSON parsing fails, it's an `http` error with `res.status`. If the JSON has an `error` field, it's `lastfm`. If `!res.ok`, it's `http`. Otherwise return `parseRecentTracks`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit:** `git add -A && git commit -m "feat(core): getNowPlaying with endpoint/proxy support and typed errors"`

---

### Task 3: `watchNowPlaying` (shared poller)

**Files:**
- Create: `src/core/watch.ts`, `src/core/index.ts`
- Test: `tests/watch.test.ts`

**Interfaces:**
- Consumes: `getNowPlaying` (Task 2).
- Produces:
  - `export function watchNowPlaying(opts: WatchOptions, onUpdate: (t: Track | null) => void, onError?: (e: Error) => void): () => void`
  - `export const MIN_INTERVAL = 10_000, DEFAULT_INTERVAL = 30_000, MAX_BACKOFF = 300_000`
  - `src/core/index.ts` re-exports: `getNowPlaying`, `watchNowPlaying`, `parseRecentTracks`, `NowPlayingError`, and all types.

**Behaviour:**
- Pollers are keyed by `endpoint|username|apiKey`. A poller's interval is the smallest of its subscribers' intervals, clamped to ≥ `MIN_INTERVAL`.
- A new subscriber to a poller that already has a result gets that result via `queueMicrotask`.
- Change key: `nowPlaying|title|artist|album|playedAt?.getTime()`. The first result (including `null`) is always delivered.
- Only one request can be in flight at a time.
- While the document is hidden, no timer is pending. On `visibilitychange` to visible, fetch right away. Without `document`, the page counts as always visible.
- After `n` consecutive failures, the next delay is `min(interval * 2**n, MAX_BACKOFF)`. Any success resets `n` to 0.
- When the last subscriber stops: clear the timer, remove the listener, abort the in-flight request (the abort is not reported as an error), and delete the poller.

- [ ] **Step 1: Write failing tests** (`vi.useFakeTimers()`, `fetch` stub, `Object.defineProperty(document, 'visibilityState', …)` and dispatch `visibilitychange`):

```ts
it('fetches immediately, then every interval', async () => { watch({ interval: 30_000 }); await flush(); expect(fetch).toHaveBeenCalledTimes(1); await vi.advanceTimersByTimeAsync(30_000); expect(fetch).toHaveBeenCalledTimes(2); });
it('clamps interval to 10s', async () => { watch({ interval: 1000 }); await flush(); await vi.advanceTimersByTimeAsync(9_999); expect(fetch).toHaveBeenCalledTimes(1); await vi.advanceTimersByTimeAsync(1); expect(fetch).toHaveBeenCalledTimes(2); });
it('only calls onUpdate on change', async () => { /* same fixture 3 polls */ expect(onUpdate).toHaveBeenCalledTimes(1); /* switch fixture to idle */ await vi.advanceTimersByTimeAsync(30_000); expect(onUpdate).toHaveBeenCalledTimes(2); });
it('delivers initial null for empty history', …expect(onUpdate).toHaveBeenCalledWith(null));
it('pauses while hidden and fetches on visible', async () => { setHidden(true); await vi.advanceTimersByTimeAsync(120_000); expect(fetch).toHaveBeenCalledTimes(1); setHidden(false); await flush(); expect(fetch).toHaveBeenCalledTimes(2); });
it('never has two requests in flight', async () => { /* fetch returns a never-resolving promise */ setHidden(true); setHidden(false); await vi.advanceTimersByTimeAsync(60_000); expect(fetch).toHaveBeenCalledTimes(1); });
it('backs off on errors and resets on success', async () => { /* fail twice: next delays 60s then 120s; then succeed: next delay 30s */ });
it('backoff caps at 300s', async () => { /* 6 failures → delay 300_000 not 960_000 */ });
it('keeps last track on error and calls onError', async () => { /* success then network error */ expect(onUpdate).toHaveBeenCalledTimes(1); expect(onError).toHaveBeenCalledWith(expect.objectContaining({ kind: 'network' })); });
it('two subscribers same user share one poller', async () => { const a = vi.fn(), b = vi.fn(); watchNowPlaying(opts, a); watchNowPlaying(opts, b); await flush(); expect(fetch).toHaveBeenCalledTimes(1); expect(a).toHaveBeenCalledTimes(1); expect(b).toHaveBeenCalledTimes(1); });
it('late subscriber gets cached result without a new fetch', …);
it('stop() of last subscriber stops polling and aborts silently', async () => { const stop = watch(); stop(); await vi.advanceTimersByTimeAsync(120_000); expect(fetch).toHaveBeenCalledTimes(1); expect(onError).not.toHaveBeenCalled(); });
it('config error is reported once and does not poll', async () => { watchNowPlaying({ username: 'rj' }, onUpdate, onError); await vi.advanceTimersByTimeAsync(120_000); expect(onError).toHaveBeenCalledTimes(1); expect(fetch).not.toHaveBeenCalled(); });
```

- [ ] **Step 2: Run** `pnpm vitest run tests/watch.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `watchNowPlaying` in `src/core/watch.ts` (a module-level `Map<string, Poller>`) and `src/core/index.ts`.
- [ ] **Step 4: Run** `pnpm vitest run`. Expected: all PASS.
- [ ] **Step 5: Commit:** `git add -A && git commit -m "feat(core): watchNowPlaying with shared pollers, visibility pause and backoff"`

---

### Task 4: Element: config, styles, desktop rendering and states

**Files:**
- Create: `src/element/config.ts`, `src/element/time.ts`, `src/element/escape.ts`, `src/element/styles.ts`, `src/element/render.ts`, `src/element/element.ts`, `src/element/define.ts`
- Test: `tests/config.test.ts`, `tests/time.test.ts`, `tests/render.test.ts`, `tests/element.test.ts`

**Interfaces:**
- Consumes: `watchNowPlaying`, `Track`, `NowPlayingError` (Tasks 1–3).
- Produces:
  ```ts
  export type Variant = 'pill' | 'card' | 'line';
  export type MobileVariant = 'bar' | 'pill' | 'line';
  export type Position = 'bottom-right' | 'bottom-left' | 'inline';
  export type ElementConfig = { username: string; apiKey?: string; endpoint?: string; variant: Variant; mobileVariant: MobileVariant; idle: 'last-played' | 'hide'; position: Position; breakpoint: number; interval: number };
  export function readConfig(el: Element): ElementConfig;            // config.ts
  export function relativeTime(date: Date, now: Date): string;       // time.ts
  export function esc(s: string): string; export function safeUrl(u?: string): string | undefined; // escape.ts
  export function statusLabel(track: Track, now: Date): string;      // render.ts: "Now playing" | "Last played · 2h ago"
  export function renderTrigger(kind: Variant | 'bar', track: Track, now: Date, mode: 'desktop' | 'mobile'): string; // render.ts
  export function renderSheet(track: Track, now: Date): string;      // render.ts (used in Task 5)
  export const STYLES: string;                                      // styles.ts
  export const OBSERVED_ATTRIBUTES = ['username','api-key','endpoint','variant','mobile-variant','idle','position','breakpoint','interval'] as const;
  export function createNowPlayingClass(): CustomElementConstructor; // element.ts: call only in a browser
  export function defineNowPlaying(): void;                          // define.ts: no-op without customElements or if 'now-playing' is defined
  ```
- Element instance public surface: `track: Track | null` (read-only), events `change` (`CustomEvent<Track|null>`) and `error` (`CustomEvent<Error>`), both `bubbles: true, composed: true`.

- [ ] **Step 1: Write failing tests**

`tests/config.test.ts`:
```ts
it('defaults', () => expect(readConfig(el({ username: 'rj', 'api-key': 'K' }))).toEqual({ username: 'rj', apiKey: 'K', endpoint: undefined, variant: 'pill', mobileVariant: 'pill', idle: 'last-played', position: 'bottom-right', breakpoint: 768, interval: 30000 }));
it('card → bar on mobile by default', () => expect(readConfig(el({ variant: 'card' })).mobileVariant).toBe('bar'));
it('explicit mobile-variant wins', () => expect(readConfig(el({ variant: 'card', 'mobile-variant': 'line' })).mobileVariant).toBe('line'));
it('junk values fall back', () => expect(readConfig(el({ variant: 'huge', breakpoint: 'abc', interval: '-5', position: 'top' }))).toMatchObject({ variant: 'pill', breakpoint: 768, interval: 30000, position: 'bottom-right' }));
```
`tests/time.test.ts`: `now = 2026-12-17T12:00:00Z`. Expected: 30 s ago → `just now`; 5 min → `5m ago`; 2 h → `2h ago`; 3 d → `3d ago`; future +10 min → `just now`.

`tests/render.test.ts`:
```ts
it('escapes track text', () => { const html = renderTrigger('pill', { ...t, title: '<img src=x onerror=alert(1)>', artist: 'A & "B"' }, now, 'desktop'); const d = document.createElement('div'); d.innerHTML = html; expect(d.querySelector('img[onerror]')).toBeNull(); expect(d.textContent).toContain('<img src=x onerror=alert(1)>'); });
it('pill playing has equalizer, title, artist parts', …querySelector('[part~=equalizer]'), '[part~=title]' text 'Midnight City', '[part~=artist]' 'M83');
it('pill idle: no equalizer, "Last played", "· 2h ago"', …);
it('card shows status label and "artist · album"', …status text 'Now playing'; idle 'Last played · 2h ago');
it('line playing: "Listening to Midnight City — M83"', …textContent normalised);
it('line idle: "Last played Midnight City — M83 · 2h ago"', …);
it('missing art renders placeholder tile with ♪', …'[part~=art]' has class 'placeholder' and text '♪');
it('desktop trigger is a link to the track, new tab', …a[href=track.url][target=_blank][rel~=noopener]);
```
CSS check (also in render.test.ts): `expect(STYLES).toMatch(/text-overflow:\s*ellipsis/)`, `expect(STYLES).toMatch(/prefers-reduced-motion/)`, and every variable from Global Constraints appears in `STYLES`.

`tests/element.test.ts` (mock `fetch` with fixtures, stub `matchMedia` to desktop, fake timers; call `defineNowPlaying()` in `beforeAll`):
```ts
it('renders nothing while loading', …shadowRoot '[part~=container]' is null before fetch resolves);
it('renders pill after fetch and fires change once', …);
it('idle="hide" renders nothing when idle', …);
it('keeps last track on error, renders nothing if never loaded', …);
it('config error: no fetch, nothing rendered, one error event kind config', …);
it('position classes', …container has class 'pos-bottom-left' / 'pos-inline');
it('relative time refreshes every 60s while idle without refetch', …idle fixture played 59 min ago shows "59m ago"; advance 60s → "1h ago"; fetch count unchanged apart from normal polling);
it('disconnect stops watcher; reconnect restarts', …remove el → advance 120s → no new fetch; append again → fetch);
it('changing username restarts the watcher', …fetch URL user param changes);
it('two elements same user → one request per interval', …);
it('live region announces new now-playing track once', …'[aria-live=polite]' text 'Now playing: Midnight City by M83'; same track next poll → unchanged textContent and no re-set);
```

- [ ] **Step 2: Run** `pnpm vitest run tests/config.test.ts tests/time.test.ts tests/render.test.ts tests/element.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement**
  - `config.ts`, `time.ts`, `escape.ts`.
  - `styles.ts`, exporting `STYLES`:
    - `:host` defaults for every `--np-*` variable, with dark defaults under `prefers-color-scheme: dark`. Use the system font stack and a blue accent (#2563eb light / #60a5fa dark).
    - Floating uses `position: fixed` with `inset` from `--np-inset` and `z-index: var(--np-z, 2147483000)`.
    - The equalizer keyframes are disabled under `prefers-reduced-motion`.
    - Idle art is greyscale.
    - Ellipsis on title/artist in pill/line/bar.
    - Variant looks follow `docs/design/mockup.html`, using variables instead of hard-coded colours.
  - `render.ts`.
  - `element.ts`, the class built by `createNowPlayingClass()`:
    - The shadow root holds `<style>`, a persistent visually-hidden `<div aria-live="polite">` and a `<div class="root">` that's re-rendered.
    - `connectedCallback` starts the watcher; `disconnectedCallback` stops the watcher, the 60 s tick and the media listener.
    - `attributeChangedCallback`: changes to `username`/`api-key`/`endpoint`/`interval` restart the watcher; any other attribute only re-renders.
    - Desktop/mobile mode comes from `matchMedia(`(max-width: ${breakpoint - 0.02}px)`)`. Mobile rendering is a stub in this task: render the desktop markup.
  - `define.ts`.

- [ ] **Step 4: Run** `pnpm vitest run`. Expected: all PASS.
- [ ] **Step 5: Commit:** `git add -A && git commit -m "feat(element): <now-playing> desktop variants, states, theming"`

---

### Task 5: Element: mobile triggers and bottom sheet

**Files:**
- Modify: `src/element/element.ts`, `src/element/render.ts`, `src/element/styles.ts`
- Test: `tests/mobile.test.ts`

**Interfaces:**
- Consumes: `renderTrigger(kind, …, 'mobile')`, `renderSheet` (Task 4).
- Produces: no new exports. Mobile triggers render as `<button part="container" aria-haspopup="dialog" aria-expanded="false|true">`. The sheet is `<div part="backdrop">` plus `<div part="sheet" role="dialog" aria-modal="true" aria-label="Now playing">`, containing a link to the track ("via Last.fm") and `<button part="close">Close</button>`.

**Behaviour:**
- `mobileVariant` `bar` is always viewport-bottom (`position` ignored). `pill`/`line` follow `position`.
- When the sheet opens, the trigger gets class `hidden-by-sheet` (fades out), and focus goes to the close button.
- Close happens on backdrop click, Close, Escape, or a downward swipe (pointerdown on `[part~=sheet]`, then pointerup ≥ 80px lower). Focus then returns to the trigger.
- Tab and Shift+Tab cycle inside the sheet.
- If a re-render happens while the sheet is open, focus is restored to the element with the same `data-focus` key.
- Switching to desktop, or the track going hidden (`idle="hide"`), closes the sheet.
- The slide animation is disabled under reduced motion.

- [ ] **Step 1: Write failing tests** (stub `matchMedia` to mobile; helper `setMobile(bool)` fires the change listener):

```ts
it.each(['bar','pill','line'])('%s trigger is a dialog button', …'button[part~=container][aria-haspopup=dialog]');
it('card variant uses bar on mobile', …);
it('bar ignores position; pill honours bottom-left and inline', …classes 'pos-viewport-bottom' vs 'pos-bottom-left'/'pos-inline');
it('click opens sheet, focuses close, sets aria-expanded', …);
it('sheet shows big title, "artist · album", status label, via Last.fm link', …);
it('backdrop click closes and restores focus to trigger', …);
it('Escape closes', …);
it('Close button closes', …);
it('downward swipe ≥80px closes; 40px does not', …pointer events on sheet);
it('Tab wraps from last to first focusable; Shift+Tab wraps backwards', …);
it('re-render while open keeps focus on close button', …advance to next poll with a changed track);
it('switching to desktop closes the sheet', …setMobile(false));
```

- [ ] **Step 2: Run** `pnpm vitest run tests/mobile.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the mobile mode in `element.ts` and the sheet markup and CSS in `render.ts`/`styles.ts`. Use event delegation on the shadow root, so the listeners survive re-renders.
- [ ] **Step 4: Run** `pnpm vitest run`. Expected: all PASS.
- [ ] **Step 5: Commit:** `git add -A && git commit -m "feat(element): mobile bar/pill/line triggers with accessible bottom sheet"`

---

### Task 6: Entry points, build, size budget, SSR safety

**Files:**
- Create: `src/index.ts`, `tsup.config.ts`, `scripts/check-size.mjs`
- Test: `tests/ssr.test.ts`, `tests/exports.test.ts`

**Interfaces:**
- Consumes: `src/core/index.ts`, `defineNowPlaying` (Tasks 3–4).
- Produces:
  - `src/index.ts`: `export * from './core/index'`, `export { defineNowPlaying }` and the `Variant`/`MobileVariant`/`Position` types, then calls `defineNowPlaying()`.
  - Build outputs `dist/index.js`, `dist/core.js`, `dist/react.js` (+ `.d.ts`) and `dist/cdn.min.js` (a single file with no imports).

- [ ] **Step 1: Write failing tests.**
  - `tests/ssr.test.ts` with `// @vitest-environment node`:
    ```ts
    it('core imports in node', async () => { await expect(import('../src/core/index')).resolves.toHaveProperty('watchNowPlaying'); });
    it('main entry imports in node without registering', async () => { expect(globalThis.customElements).toBeUndefined(); await expect(import('../src/index')).resolves.toHaveProperty('defineNowPlaying'); });
    ```
  - `tests/exports.test.ts` (happy-dom): importing `../src/index` defines `now-playing`, and importing it twice doesn't throw.

- [ ] **Step 2: Run** `pnpm vitest run tests/ssr.test.ts tests/exports.test.ts`. Expected: FAIL (`src/index.ts` is missing).
- [ ] **Step 3: Implement** `src/index.ts` and `tsup.config.ts`.
  - The config exports an array of two builds:
    - entries `{ index: 'src/index.ts', core: 'src/core/index.ts', react: 'src/react/index.ts' }`, `format: ['esm']`, `dts: true`, `external: ['react']`, `clean: true`.
    - `{ 'cdn.min': 'src/index.ts' }`, `format: ['esm']`, `minify: true`, `splitting: false`, `dts: false`.
  - Until Task 7 lands, create `src/react/index.ts` exporting `{}`.
  - `scripts/check-size.mjs` gzips `dist/cdn.min.js` with `zlib.gzipSync` (level 9). It prints the byte count and exits 1 if it's over 8192.
- [ ] **Step 4: Run** `pnpm vitest run && pnpm build && pnpm check:size && pnpm typecheck`. Expected: tests PASS, the build writes all four JS files, and the size line reads `cdn.min.js: NNNN bytes gzip (limit 8192)` with exit 0.
- [ ] **Step 5: Commit:** `git add -A && git commit -m "build: entry points, CDN bundle, size budget, SSR-safe imports"`

---

### Task 7: React bindings

**Files:**
- Modify: `src/react/index.ts`
- Test: `tests/react.test.tsx`

**Interfaces:**
- Consumes: `watchNowPlaying`, `WatchOptions`, `Track` (Task 3); `defineNowPlaying` loaded via dynamic `import('../element/define')`.
- Produces:
  ```ts
  export function useNowPlaying(opts: WatchOptions): { track: Track | null; error: Error | null; loading: boolean };
  export type NowPlayingProps = { username: string; apiKey?: string; endpoint?: string; variant?: Variant; mobileVariant?: MobileVariant; idle?: 'last-played' | 'hide'; position?: Position; breakpoint?: number; interval?: number; onChange?: (t: Track | null) => void; onError?: (e: Error) => void; className?: string; style?: React.CSSProperties };
  export function NowPlaying(props: NowPlayingProps): React.ReactElement;
  ```
- `NowPlaying` renders `React.createElement('now-playing', { ref, class: className, style, 'api-key': apiKey, … })`. Only string attributes are passed, using kebab-case names. Undefined props are omitted.
  - `class` vs `className`: use `className`. React 18 and 19 both map it to `class` on custom elements.
  - Listeners are attached with `addEventListener` on the ref inside `useEffect`, and kept current through a ref to the latest callbacks.
  - `defineNowPlaying` is loaded in `useEffect`, never at module top level.

- [ ] **Step 1: Write failing tests** (@testing-library/react, fetch mocked):

```ts
it('useNowPlaying: loading → track', async () => { /* renderHook */ expect(result.current.loading).toBe(true); await waitFor(() => expect(result.current.track?.title).toBe('Midnight City')); expect(result.current.loading).toBe(false); });
it('useNowPlaying: error surfaces, loading false', …lastfm error fixture);
it('useNowPlaying: unmount stops polling', …);
it('useNowPlaying: changing username resubscribes', …rerender with new opts → fetch with new user);
it('NowPlaying renders <now-playing> with kebab attributes', …el.getAttribute('api-key') === 'K', 'mobile-variant' === 'bar', no 'undefined' attributes);
it('NowPlaying onChange receives the track', …);
it('NowPlaying registers the element after mount', …customElements.get('now-playing') defined);
```
Add to `tests/ssr.test.ts`: `import('../src/react/index')` resolves in node.

- [ ] **Step 2: Run** `pnpm vitest run tests/react.test.tsx tests/ssr.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `src/react/index.ts` (no JSX, so the file stays `.ts`).
- [ ] **Step 4: Run** `pnpm vitest run && pnpm build && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Verify against React 18:** `pnpm add -D react@18 react-dom@18 @types/react@18 @types/react-dom@18 && pnpm vitest run tests/react.test.tsx`. Expected: PASS. Then restore React 19: `git checkout package.json pnpm-lock.yaml && pnpm install`.
- [ ] **Step 6: Commit:** `git add -A && git commit -m "feat(react): useNowPlaying hook and NowPlaying wrapper (React 18/19)"`

---

### Task 8: Demo page

**Files:**
- Create: `demo/index.html`, `demo/demo.css`, `demo/fixtures/{playing,idle}.json` (copied from `tests/fixtures`), `scripts/build-demo.mjs`
- Test: `tests/demo.test.ts`

**Interfaces:**
- Consumes: `dist/cdn.min.js` (Task 6).
- Produces: `site/` (gitignored): `index.html`, `demo.css`, `fixtures/`, and `now-playing-widget.js` (a copy of `dist/cdn.min.js`).

**Content:**
- Mock section: a grid with one inline instance per variant × state (playing/idle), using `endpoint="./fixtures/playing.json"` / `./fixtures/idle.json` and `position="inline"`.
- One floating instance, with controls (selects) for `variant`, `mobile-variant`, `idle` and `position` that set its attributes.
- Live section: username and API key inputs that set the floating instance's `username`/`api-key` and remove `endpoint`.
- A "copy this snippet" box that shows the matching `<now-playing …>` markup for the current controls.

- [ ] **Step 1: Write a failing test** in `tests/demo.test.ts`: it reads `demo/index.html` and asserts the script src is `./now-playing-widget.js`, that 6 inline `<now-playing` tags exist with fixture endpoints, and that every attribute value used in the controls belongs to the allowed sets from Task 4's types.
- [ ] **Step 2: Run** `pnpm vitest run tests/demo.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the demo files and `scripts/build-demo.mjs` (clean `site/`, copy `demo/*`, copy `dist/cdn.min.js` → `site/now-playing-widget.js`).
- [ ] **Step 4: Verify.**
  - Run `pnpm vitest run && pnpm build && pnpm demo && npx --yes serve site -l 4173`.
  - Open `http://localhost:4173` at 1280px and at 375px width (DevTools device mode).
  - Expected: every variant and state renders; the floating one switches with the controls; on mobile width, tapping opens the sheet and Escape or Close closes it.
  - Save a desktop screenshot of the mock grid as `docs/screenshot.png`.
- [ ] **Step 5: Commit:** `git add -A && git commit -m "docs: demo page with fixture-backed variants and live mode"`

---

### Task 9: README.md and llms.txt (checked in CI)

**Files:**
- Create: `README.md`, `llms.txt`, `scripts/check-readme.mjs`
- Test: `scripts/check-readme.mjs` (run as a script)

**Interfaces:**
- Consumes: the public API exactly as exported by Tasks 3, 4, 6 and 7, plus the demo URL `https://kevinjanada.github.io/now-playing-widget/`.

- [ ] **Step 1: Write the check script first.** `scripts/check-readme.mjs`:
  - Extract every fenced block tagged `ts`, `tsx` or `js` from `README.md`, unless the line right before the fence is `<!-- readme-check: skip -->`.
  - Write each one to `.readme-check/snippet-N.{ts,tsx,js}`.
  - Write a `tsconfig` there with `strict`, `allowJs`, `checkJs`, `jsx: react-jsx`, `noEmit`, `skipLibCheck`, and `paths` mapping `now-playing-widget`, `now-playing-widget/core` and `now-playing-widget/react` to `../dist/*.d.ts`.
  - Run `tsc -p .readme-check`. Exit with tsc's code.
  - Also fail if any checked block contains `...` (outside strings), or if the README doesn't contain every attribute from `OBSERVED_ATTRIBUTES`, every `--np-*` variable and every part name from Global Constraints. Import those lists from `dist/index.js` and a constant array in the script.
- [ ] **Step 2: Run** `pnpm build && pnpm check:readme`. Expected: FAIL (README missing).
- [ ] **Step 3: Write `README.md`** in exactly the order and with the content of the spec's "README" section (sections 1–9).
  - Use `docs/screenshot.png` and the demo URL.
  - Placeholders: `YOUR_LASTFM_USERNAME`, `YOUR_LASTFM_API_KEY`.
  - CDN quick start: `<script type="module" src="https://cdn.jsdelivr.net/npm/now-playing-widget/dist/cdn.min.js"></script>`.
  - Reference tables must match `readConfig` defaults and the Task 7 prop names.
  - Proxy example: a Cloudflare Worker in a `js` block that forwards query params to Last.fm and adds `api_key` from `env.LASTFM_API_KEY`.
  - Vue and Svelte recipes are `ts` blocks that import only `now-playing-widget/core`. Put `.vue`/`.svelte` markup in `html` blocks (not checked).
- [ ] **Step 4: Write `llms.txt`.** Title line `# now-playing-widget`, a one-sentence summary, then a `## Docs` list linking to each README section anchor on GitHub, and the demo URL.
- [ ] **Step 5: Run** `pnpm build && pnpm check:readme`. Expected: exit 0, no tsc errors.
- [ ] **Step 6: Commit:** `git add -A && git commit -m "docs: README for humans and agents, llms.txt, CI-checked snippets"`

---

### Task 10: CI, Pages, release workflow and first publish

**Files:**
- Create: `.github/workflows/ci.yml`, `.github/workflows/pages.yml`, `.github/workflows/release.yml`

**Interfaces:**
- Consumes: scripts `test`, `typecheck`, `build`, `check:size`, `check:readme` and `demo`.

- [ ] **Step 1: Write the workflows.**
  - `ci.yml`: runs on push and PR. Uses pnpm and Node 22. Runs `pnpm install --frozen-lockfile`, `typecheck`, `test`, `build`, `check:size`, `check:readme`. A second job, `react18`, installs React 18 (as in Task 7 Step 5) and runs `pnpm vitest run tests/react.test.tsx`.
  - `pages.yml`: runs on push to `main`. Builds, runs `pnpm demo`, and deploys `site/` with `actions/upload-pages-artifact` + `actions/deploy-pages`.
  - `release.yml`: runs on tags `v*`, with `permissions: { contents: read, id-token: write }`. Runs the same checks as CI, then `npm publish --provenance --access public`. Authenticates through npm trusted publishing (no token needed). If Kevin chooses a token instead, it uses `NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}`.
- [ ] **Step 2: Run locally** `pnpm install --frozen-lockfile && pnpm typecheck && pnpm test && pnpm build && pnpm check:size && pnpm check:readme`. Expected: all exit 0.
- [ ] **Step 3: Commit:** `git add -A && git commit -m "ci: test, pages demo and npm release workflows"`
- [ ] **Step 4: Create the GitHub repo and push.** ⚠️ This is outward-facing, so **ask Kevin before running it**: `gh repo create kevinjanada/now-playing-widget --public --source . --push --description "Show what you're listening to (Last.fm) on any website"`. Then enable Pages with source "GitHub Actions" (`gh api -X POST repos/kevinjanada/now-playing-widget/pages -f build_type=workflow`). Expected: CI green and the demo live at `https://kevinjanada.github.io/now-playing-widget/`.
- [ ] **Step 5: Manual step for Kevin.** On npmjs.com, sign in. Then either: (a) publish `0.1.0` once by hand (`npm version 0.1.0 && npm publish --access public`) and then add a trusted publisher (repo `kevinjanada/now-playing-widget`, workflow `release.yml`) in the package settings; or (b) add an `NPM_TOKEN` repo secret. Stop and hand this step over; don't attempt it.
- [ ] **Step 6: First automated release** (after Kevin confirms): `npm version 0.1.1 && git push --follow-tags`. Expected: the release workflow is green and `npm view now-playing-widget version` prints the new version with provenance.

---

## After this plan

kevinjanada.com integration gets its own short plan in that repo (spec section "kevinjanada.com integration").
