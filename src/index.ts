import { defineNowPlaying } from './element/define';

export * from './core/index';
export { defineNowPlaying } from './element/define';
export { OBSERVED_ATTRIBUTES } from './element/config';
export type { Variant, MobileVariant, Position, IdleMode, Source, ElementConfig } from './element/config';
export type { NowPlayingElement } from './element/element';

defineNowPlaying();
