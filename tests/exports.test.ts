import { describe, expect, it } from 'vitest';

describe('main entry in the browser', () => {
  it('registers <now-playing> on import, idempotently', async () => {
    const mod = await import('../src/index');
    expect(customElements.get('now-playing')).toBeDefined();
    expect(() => mod.defineNowPlaying()).not.toThrow();
    expect(mod.OBSERVED_ATTRIBUTES).toContain('mobile-variant');
  });
});
