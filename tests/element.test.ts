import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineNowPlaying } from '../src/element/define';
import playing from './fixtures/playing.json';
import idle from './fixtures/idle.json';

let fetchMock: ReturnType<typeof vi.fn>;
let body: unknown;
const PLAYED_AT = 1797465600 * 1000;

const ok = () => Promise.resolve({ ok: true, status: 200, json: async () => body });
const flush = () => vi.advanceTimersByTimeAsync(0);

function mount(attrs: Record<string, string> = {}) {
  const el = document.createElement('now-playing');
  for (const [k, v] of Object.entries({ username: 'rj', 'api-key': 'K', ...attrs })) el.setAttribute(k, v);
  document.body.append(el);
  return el as HTMLElement & { track: unknown };
}
const $ = (el: HTMLElement, sel: string) => el.shadowRoot!.querySelector(sel);
const text = (n: Element | null) => (n?.textContent ?? '').replace(/\s+/g, ' ').trim();

beforeAll(() => defineNowPlaying());
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(PLAYED_AT + 59 * 60_000);
  body = playing;
  fetchMock = vi.fn(ok);
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('<now-playing> desktop', () => {
  it('renders nothing while loading', () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    const el = mount();
    expect($(el, '[part~=container]')).toBeNull();
  });

  it('renders pill after fetch and fires change once', async () => {
    const onChange = vi.fn();
    document.addEventListener('change', onChange);
    const el = mount();
    await flush();
    expect(text($(el, '[part~=title]'))).toBe('Midnight City');
    expect($(el, '.v-pill')).not.toBeNull();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect((onChange.mock.calls[0][0] as CustomEvent).detail).toMatchObject({ title: 'Midnight City', nowPlaying: true });
    expect(el.track).toMatchObject({ title: 'Midnight City' });
    document.removeEventListener('change', onChange);
  });

  it('renders the chosen variant', async () => {
    const el = mount({ variant: 'card' });
    await flush();
    expect($(el, '.v-card')).not.toBeNull();
    el.setAttribute('variant', 'line');
    expect($(el, '.v-line')).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('idle="hide" renders nothing when idle', async () => {
    body = idle;
    const el = mount({ idle: 'hide' });
    await flush();
    expect($(el, '[part~=container]')).toBeNull();
    el.setAttribute('idle', 'last-played');
    expect($(el, '[part~=container]')).not.toBeNull();
  });

  it('keeps last track on error', async () => {
    const el = mount();
    await flush();
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(text($(el, '[part~=title]'))).toBe('Midnight City');
  });

  it('renders nothing if it never loaded, and fires error', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const onError = vi.fn();
    const el = mount();
    el.addEventListener('error', onError);
    await vi.advanceTimersByTimeAsync(60_000);
    expect($(el, '[part~=container]')).toBeNull();
    expect((onError.mock.calls[0][0] as CustomEvent).detail).toMatchObject({ kind: 'network' });
  });

  it('config error: no fetch, nothing rendered, one error event kind config', async () => {
    const onError = vi.fn();
    const el = document.createElement('now-playing');
    el.setAttribute('username', 'rj');
    el.setAttribute('source', 'lastfm');
    el.addEventListener('error', onError);
    document.body.append(el);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchMock).not.toHaveBeenCalled();
    expect($(el, '[part~=container]')).toBeNull();
    expect(onError).toHaveBeenCalledTimes(1);
    expect((onError.mock.calls[0][0] as CustomEvent).detail).toMatchObject({ kind: 'config' });
  });

  it('position classes', async () => {
    const el = mount({ position: 'bottom-left' });
    await flush();
    expect($(el, '.root')!.classList.contains('pos-bottom-left')).toBe(true);
    el.setAttribute('position', 'inline');
    expect($(el, '.root')!.classList.contains('pos-inline')).toBe(true);
  });

  it('relative time refreshes every 60s while idle without refetch', async () => {
    body = idle;
    const el = mount({ interval: '600000' });
    await flush();
    expect(text($(el, '[part~=container]'))).toContain('59m ago');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(text($(el, '[part~=container]'))).toContain('1h ago');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('disconnect stops watcher; reconnect restarts', async () => {
    const el = mount();
    await flush();
    el.remove();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    document.body.append(el);
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('changing username restarts the watcher', async () => {
    const el = mount();
    await flush();
    el.setAttribute('username', 'other');
    await flush();
    expect(new URL(fetchMock.mock.calls[fetchMock.mock.calls.length - 1][0] as string).searchParams.get('user')).toBe('other');
    await vi.advanceTimersByTimeAsync(30_000);
    expect(fetchMock.mock.calls.filter(([u]) => new URL(u as string).searchParams.get('user') === 'rj')).toHaveLength(1);
  });

  it('two elements same user → one request per interval', async () => {
    mount();
    mount({ variant: 'card' });
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('cover art that fails to load falls back to the placeholder tile, and stays so', async () => {
    const onError = vi.fn();
    const el = mount({ variant: 'card' });
    el.addEventListener('error', onError);
    await flush();
    const img = $(el, '[part~=art] img')!;
    img.dispatchEvent(new Event('error'));
    expect($(el, '[part~=art] img')).toBeNull();
    expect($(el, '[part~=art]')!.classList.contains('placeholder')).toBe(true);
    el.setAttribute('variant', 'pill');
    expect($(el, '[part~=art] img')).toBeNull();
    expect(onError).not.toHaveBeenCalled();
  });

  it('keyboard focus on the desktop widget survives re-renders', async () => {
    body = idle;
    const el = mount({ interval: '600000' });
    await flush();
    ($(el, '[part~=container]') as HTMLElement).focus();
    await vi.advanceTimersByTimeAsync(60_000); // idle tick re-render ("59m ago" → "1h ago")
    expect(el.shadowRoot!.activeElement).toBe($(el, '[part~=container]'));
  });

  it('does not touch the DOM when nothing visible changed', async () => {
    vi.setSystemTime(PLAYED_AT + 2 * 3_600_000);
    body = idle;
    const el = mount({ interval: '600000' });
    await flush();
    const img = $(el, '[part~=art] img');
    await vi.advanceTimersByTimeAsync(60_000); // still "2h ago"
    expect($(el, '[part~=art] img')).toBe(img);
  });

  it('error event does not bubble to window (keeps global error trackers quiet)', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const onWindowError = vi.fn();
    const onElementError = vi.fn();
    window.addEventListener('error', onWindowError);
    const el = mount();
    el.addEventListener('error', onElementError);
    await flush();
    window.removeEventListener('error', onWindowError);
    expect(onElementError).toHaveBeenCalled();
    expect(onWindowError).not.toHaveBeenCalled();
  });

  it('live region announces new now-playing track once', async () => {
    const el = mount();
    await flush();
    const live = $(el, '[aria-live=polite]')!;
    expect(live.textContent).toBe('Now playing: Midnight City by M83');
    live.textContent = '';
    await vi.advanceTimersByTimeAsync(30_000);
    expect(live.textContent).toBe('');
  });
});
