import playingNow from './fixtures/lb-playing-now.json';
import playingNowEmpty from './fixtures/lb-playing-now-empty.json';
import listens from './fixtures/lb-listens.json';
import listensEmpty from './fixtures/lb-listens-empty.json';

/** What ListenBrainz answers on its two endpoints. */
export type Scenario = { playingNow: unknown; listens: unknown };

/** Something playing (M83, YouTube Music watch URL: thumbnail art). One request per poll. */
export const PLAYING: Scenario = { playingNow, listens };
/** Nothing playing; the latest listen is Daft Punk (mapped cover art). Two requests per poll. */
export const IDLE: Scenario = { playingNow: playingNowEmpty, listens };
/** No listens at all. */
export const EMPTY: Scenario = { playingNow: playingNowEmpty, listens: listensEmpty };

/** A fetch stand-in that answers each ListenBrainz endpoint from the current scenario. */
export const lbFetch = (current: () => Scenario) => (url: string) => {
  const s = current();
  const body = String(url).includes('/playing-now') ? s.playingNow : s.listens;
  return Promise.resolve({ ok: true, status: 200, json: async () => body });
};
