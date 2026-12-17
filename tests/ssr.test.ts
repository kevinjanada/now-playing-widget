// @vitest-environment node
import { describe, expect, it } from 'vitest';

describe('server-side imports', () => {
  it('core imports in node', async () => {
    await expect(import('../src/core/index')).resolves.toHaveProperty('watchNowPlaying');
  });

  it('main entry imports in node without registering', async () => {
    expect(globalThis.customElements).toBeUndefined();
    const mod = await import('../src/index');
    expect(mod).toHaveProperty('defineNowPlaying');
    expect(mod).toHaveProperty('getNowPlaying');
  });
});
