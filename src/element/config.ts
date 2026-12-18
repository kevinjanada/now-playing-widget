export type Variant = 'pill' | 'card' | 'line';
export type MobileVariant = 'bar' | 'pill' | 'line';
export type Position = 'bottom-right' | 'bottom-left' | 'inline';
export type IdleMode = 'last-played' | 'hide';

export type ElementConfig = {
  username: string;
  endpoint?: string;
  variant: Variant;
  mobileVariant: MobileVariant;
  idle: IdleMode;
  position: Position;
  breakpoint: number;
  interval: number;
  /** Look up missing covers via the iTunes Search API, then MusicBrainz. `art-lookup="off"` disables it. */
  artLookup: boolean;
};

export const OBSERVED_ATTRIBUTES = [
  'username',
  'endpoint',
  'variant',
  'mobile-variant',
  'idle',
  'position',
  'breakpoint',
  'interval',
  'art-lookup',
] as const;

const VARIANTS: readonly Variant[] = ['pill', 'card', 'line'];
const MOBILE_VARIANTS: readonly MobileVariant[] = ['bar', 'pill', 'line'];
const POSITIONS: readonly Position[] = ['bottom-right', 'bottom-left', 'inline'];
const IDLE: readonly IdleMode[] = ['last-played', 'hide'];

function oneOf<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function positiveInt(value: string | null, fallback: number): number {
  const n = Number(value);
  return value !== null && value.trim() !== '' && Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Reads the element's attributes, falling back to defaults for missing or invalid values. */
export function readConfig(el: Element): ElementConfig {
  const variant = oneOf(el.getAttribute('variant'), VARIANTS, 'pill');
  const mobileDefault: MobileVariant = variant === 'card' ? 'bar' : variant;
  return {
    username: el.getAttribute('username') ?? '',
    endpoint: el.getAttribute('endpoint') || undefined,
    variant,
    mobileVariant: oneOf(el.getAttribute('mobile-variant'), MOBILE_VARIANTS, mobileDefault),
    idle: oneOf(el.getAttribute('idle'), IDLE, 'last-played'),
    position: oneOf(el.getAttribute('position'), POSITIONS, 'bottom-right'),
    breakpoint: positiveInt(el.getAttribute('breakpoint'), 768),
    interval: positiveInt(el.getAttribute('interval'), 30000),
    artLookup: el.getAttribute('art-lookup') !== 'off',
  };
}
