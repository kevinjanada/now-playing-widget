import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, renderHook } from '@testing-library/react';
import { NowPlaying, useNowPlaying } from '../src/react/index';
import { PLAYING, lbFetch, type Scenario } from './lb';
import notFound from './fixtures/lb-404.json';

const USER_NOT_FOUND: Scenario = { playingNow: notFound, listens: notFound };
let fetchMock: ReturnType<typeof vi.fn>;
let body: Scenario;
const ok = lbFetch(() => body);
const tick = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
const settle = () =>
  act(async () => {
    await vi.dynamicImportSettled();
    await vi.advanceTimersByTimeAsync(0);
  });
const userOf = (call: unknown[]) => /\/user\/([^/]+)\//.exec(String(call[0]))?.[1];

beforeEach(() => {
  vi.useFakeTimers();
  body = PLAYING;
  fetchMock = vi.fn(ok);
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('useNowPlaying', () => {
  it('loading → track', async () => {
    const { result } = renderHook(() => useNowPlaying({ username: 'rj' }));
    expect(result.current).toEqual({ track: null, error: null, loading: true });
    await tick();
    expect(result.current.track?.title).toBe('Midnight City');
    expect(result.current.loading).toBe(false);
  });

  it('error surfaces, loading false', async () => {
    body = USER_NOT_FOUND;
    const { result } = renderHook(() => useNowPlaying({ username: 'rj' }));
    await tick();
    expect(result.current.error).toMatchObject({ kind: 'listenbrainz', code: 404 });
    expect(result.current.loading).toBe(false);
  });

  it('error clears when a later request succeeds with the same track', async () => {
    const { result } = renderHook(() => useNowPlaying({ username: 'rj' }));
    await tick();
    fetchMock.mockImplementationOnce(() => Promise.reject(new TypeError('Failed to fetch')));
    await tick(30_000);
    expect(result.current.error).not.toBeNull();
    await tick(60_000);
    expect(result.current.error).toBeNull();
    expect(result.current.track?.title).toBe('Midnight City');
  });

  it('reads the ListenBrainz playing-now endpoint', async () => {
    const { result } = renderHook(() => useNowPlaying({ username: 'rj' }));
    await tick();
    expect(String(fetchMock.mock.calls[0][0])).toContain('api.listenbrainz.org/1/user/rj/playing-now');
    expect(result.current.loading).toBe(false);
  });

  it('unmount stops polling', async () => {
    const { unmount } = renderHook(() => useNowPlaying({ username: 'rj' }));
    await tick();
    unmount();
    await tick(120_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('changing username resubscribes', async () => {
    const { rerender } = renderHook((p: { u: string }) => useNowPlaying({ username: p.u }), {
      initialProps: { u: 'rj' },
    });
    await tick();
    rerender({ u: 'other' });
    await tick();
    expect(userOf(fetchMock.mock.calls[fetchMock.mock.calls.length - 1])).toBe('other');
  });

  it('a new options object with the same values does not resubscribe', async () => {
    const { rerender } = renderHook(() => useNowPlaying({ username: 'rj' }));
    await tick();
    rerender();
    rerender();
    await tick();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('<NowPlaying>', () => {
  it('renders <now-playing> with kebab attributes', () => {
    const { container } = render(<NowPlaying username="rj" variant="card" mobileVariant="bar" breakpoint={600} />);
    const el = container.querySelector('now-playing')!;
    expect(el.getAttribute('username')).toBe('rj');
    expect(el.getAttribute('variant')).toBe('card');
    expect(el.getAttribute('mobile-variant')).toBe('bar');
    expect(el.getAttribute('breakpoint')).toBe('600');
    expect(el.hasAttribute('endpoint')).toBe(false);
    expect(el.outerHTML).not.toContain('undefined');
  });

  it('artLookup={false} becomes art-lookup="off"', () => {
    const { container } = render(<NowPlaying username="rj" artLookup={false} />);
    expect(container.querySelector('now-playing')!.getAttribute('art-lookup')).toBe('off');
  });

  it('className becomes the class attribute', () => {
    const { container } = render(<NowPlaying username="rj" className="np-footer" />);
    expect(container.querySelector('now-playing')!.getAttribute('class')).toBe('np-footer');
  });

  it('registers the element after mount', async () => {
    render(<NowPlaying username="rj" />);
    await settle();
    expect(customElements.get('now-playing')).toBeDefined();
  });

  it('onChange receives the track; latest callback is used', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<NowPlaying username="rj" onChange={first} />);
    rerender(<NowPlaying username="rj" onChange={second} />);
    await settle();
    await tick();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith(expect.objectContaining({ title: 'Midnight City' }));
  });

  it('onError receives errors', async () => {
    body = USER_NOT_FOUND;
    const onError = vi.fn();
    render(<NowPlaying username="rj" onError={onError} />);
    await settle();
    await tick();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ kind: 'listenbrainz', code: 404 }));
  });
});
