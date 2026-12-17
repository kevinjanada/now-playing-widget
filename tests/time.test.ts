import { describe, expect, it } from 'vitest';
import { relativeTime } from '../src/element/time';

const now = new Date('2026-12-17T12:00:00Z');
const ago = (ms: number) => new Date(now.getTime() - ms);

describe('relativeTime', () => {
  it.each([
    [30_000, 'just now'],
    [5 * 60_000, '5m ago'],
    [59 * 60_000 + 59_000, '59m ago'],
    [2 * 3_600_000, '2h ago'],
    [3 * 86_400_000, '3d ago'],
    [-10 * 60_000, 'just now'],
  ])('%d ms ago → %s', (ms, label) => {
    expect(relativeTime(ago(ms), now)).toBe(label);
  });
});
