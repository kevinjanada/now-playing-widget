import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineNowPlaying } from '../src/element/define';
import playing from './fixtures/playing.json';
import idle from './fixtures/idle.json';

let fetchMock: ReturnType<typeof vi.fn>;
let body: unknown;
let mobile = true;
const listeners = new Set<() => void>();

const ok = () => Promise.resolve({ ok: true, status: 200, json: async () => body });
const flush = () => vi.advanceTimersByTimeAsync(0);
function setMobile(v: boolean) {
  mobile = v;
  listeners.forEach((l) => l());
}

function mount(attrs: Record<string, string> = {}) {
  const el = document.createElement('now-playing');
  for (const [k, v] of Object.entries({ username: 'rj', 'api-key': 'K', ...attrs })) el.setAttribute(k, v);
  document.body.append(el);
  return el;
}
const $ = (el: HTMLElement, sel: string) => el.shadowRoot!.querySelector(sel) as HTMLElement | null;
const active = (el: HTMLElement) => el.shadowRoot!.activeElement as HTMLElement | null;
const text = (n: Element | null) => (n?.textContent ?? '').replace(/\s+/g, ' ').trim();
const key = (target: Element, k: string, shiftKey = false) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true, composed: true, cancelable: true }));
const pointer = (target: Element, type: string, clientY: number) =>
  target.dispatchEvent(new MouseEvent(type, { clientY, bubbles: true, composed: true }));

async function openSheet(attrs: Record<string, string> = {}) {
  const el = mount(attrs);
  await flush();
  $(el, '[part~=container]')!.click();
  return el;
}

beforeAll(() => defineNowPlaying());
beforeEach(() => {
  vi.useFakeTimers();
  body = playing;
  mobile = true;
  listeners.clear();
  fetchMock = vi.fn(ok);
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('matchMedia', (q: string) => ({
    get matches() {
      return mobile;
    },
    media: q,
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
  }));
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('<now-playing> mobile', () => {
  it.each(['bar', 'pill', 'line'])('%s trigger is a dialog button', async (v) => {
    const el = mount({ 'mobile-variant': v });
    await flush();
    const btn = $(el, 'button[part~=container][aria-haspopup=dialog]');
    expect(btn).not.toBeNull();
    expect(btn!.classList.contains(`v-${v}`)).toBe(true);
  });

  it('card variant uses bar on mobile', async () => {
    const el = mount({ variant: 'card' });
    await flush();
    expect($(el, '.v-bar')).not.toBeNull();
  });

  it('bar trigger shows title — artist and Live', async () => {
    const el = mount({ 'mobile-variant': 'bar' });
    await flush();
    expect(text($(el, '.v-bar'))).toBe('Midnight City — M83 Live');
  });

  it('bar stays in flow when position is inline', async () => {
    const el = mount({ 'mobile-variant': 'bar', position: 'inline' });
    await flush();
    expect($(el, '.root')!.classList.contains('pos-inline')).toBe(true);
  });

  it('bar ignores corner positions; pill honours bottom-left and inline', async () => {
    const el = mount({ 'mobile-variant': 'bar', position: 'bottom-left' });
    await flush();
    expect($(el, '.root')!.classList.contains('pos-viewport-bottom')).toBe(true);
    el.setAttribute('mobile-variant', 'pill');
    expect($(el, '.root')!.classList.contains('pos-bottom-left')).toBe(true);
    el.setAttribute('position', 'inline');
    expect($(el, '.root')!.classList.contains('pos-inline')).toBe(true);
  });

  it('click opens sheet, focuses close, sets aria-expanded', async () => {
    const el = await openSheet();
    expect($(el, '[part~=sheet][role=dialog][aria-modal=true]')).not.toBeNull();
    expect($(el, '[part~=backdrop]')).not.toBeNull();
    expect(active(el)).toBe($(el, '[part~=close]'));
    const trigger = $(el, 'button[part~=container]')!;
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(trigger.classList.contains('hidden-by-sheet')).toBe(true);
  });

  it('sheet shows big title, "artist · album", status label, via Last.fm link', async () => {
    const el = await openSheet();
    const sheet = $(el, '[part~=sheet]')!;
    expect(text(sheet.querySelector('[part~=title]'))).toBe('Midnight City');
    expect(text(sheet.querySelector('.meta'))).toBe("M83 · Hurry Up, We're Dreaming");
    expect(text(sheet.querySelector('[part~=status]'))).toBe('Now playing');
    const via = sheet.querySelector('a.via')!;
    expect(text(via)).toBe('via Last.fm');
    expect(via.getAttribute('href')).toBe('https://www.last.fm/music/M83/_/Midnight+City');
    expect(sheet.querySelector('[part~=art]')).not.toBeNull();
  });

  it('idle sheet shows "Last played · …"', async () => {
    body = idle;
    const el = await openSheet();
    expect(text($(el, '[part~=sheet] [part~=status]'))).toMatch(/^Last played · /);
  });

  it('backdrop click closes and restores focus to trigger', async () => {
    const el = await openSheet();
    $(el, '[part~=backdrop]')!.click();
    expect($(el, '[part~=sheet]')).toBeNull();
    const trigger = $(el, 'button[part~=container]')!;
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(active(el)).toBe(trigger);
  });

  it('Escape closes', async () => {
    const el = await openSheet();
    key($(el, '[part~=close]')!, 'Escape');
    expect($(el, '[part~=sheet]')).toBeNull();
  });

  it('Close button closes', async () => {
    const el = await openSheet();
    $(el, '[part~=close]')!.click();
    expect($(el, '[part~=sheet]')).toBeNull();
  });

  it('downward swipe ≥80px closes; 40px does not', async () => {
    const el = await openSheet();
    const sheet = $(el, '[part~=sheet]')!;
    pointer(sheet, 'pointerdown', 100);
    pointer(sheet, 'pointerup', 140);
    expect($(el, '[part~=sheet]')).not.toBeNull();
    pointer(sheet, 'pointerdown', 100);
    pointer(sheet, 'pointerup', 180);
    expect($(el, '[part~=sheet]')).toBeNull();
  });

  it('Tab wraps from last to first focusable; Shift+Tab wraps backwards', async () => {
    const el = await openSheet();
    const close = $(el, '[part~=close]')!;
    const via = $(el, 'a.via')!;
    key(close, 'Tab');
    expect(active(el)).toBe(via);
    key(via, 'Tab', true);
    expect(active(el)).toBe(close);
  });

  it('re-render while open keeps focus on close button', async () => {
    const el = await openSheet();
    body = idle;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(text($(el, '[part~=sheet] [part~=title]'))).toBe('Digital Love');
    expect(active(el)).toBe($(el, '[part~=close]'));
  });

  it('slide-in animation plays on open only, not on later re-renders', async () => {
    const el = await openSheet();
    expect($(el, '[part~=sheet]')!.classList.contains('anim')).toBe(true);
    body = idle;
    await vi.advanceTimersByTimeAsync(30_000);
    expect($(el, '[part~=sheet]')!.classList.contains('anim')).toBe(false);
  });

  it('switching to desktop closes the sheet', async () => {
    const el = await openSheet();
    setMobile(false);
    expect($(el, '[part~=sheet]')).toBeNull();
    expect($(el, 'a[part~=container]')).not.toBeNull();
    setMobile(true);
    expect($(el, '[part~=sheet]')).toBeNull();
  });

  it('track becoming hidden closes the sheet', async () => {
    const el = await openSheet({ idle: 'hide' });
    body = idle;
    await vi.advanceTimersByTimeAsync(30_000);
    expect($(el, '[part~=sheet]')).toBeNull();
    body = playing;
    await vi.advanceTimersByTimeAsync(30_000);
    expect($(el, '[part~=sheet]')).toBeNull();
  });
});
