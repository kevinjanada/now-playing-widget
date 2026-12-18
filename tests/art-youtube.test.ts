import { describe, expect, it } from 'vitest';
import { youtubeThumbnail } from '../src/core/art/youtube';

describe('youtubeThumbnail', () => {
  it('YouTube Music / YouTube watch URLs → 16:9 thumbnail of that video', () => {
    const want = 'https://i.ytimg.com/vi/dX3k_QDnzHE/mqdefault.jpg';
    expect(youtubeThumbnail('https://music.youtube.com/watch?v=dX3k_QDnzHE&list=RDAMVM')).toBe(want);
    expect(youtubeThumbnail('https://www.youtube.com/watch?v=dX3k_QDnzHE')).toBe(want);
    expect(youtubeThumbnail('https://m.youtube.com/watch?v=dX3k_QDnzHE')).toBe(want);
    expect(youtubeThumbnail('https://youtu.be/dX3k_QDnzHE?t=3')).toBe(want);
  });

  it('playlists, other sites and malformed ids → undefined', () => {
    for (const u of [
      'https://music.youtube.com/playlist?list=PLX-Ze-LcNAkY',
      'https://music.youtube.com/',
      'https://evil.example/watch?v=dX3k_QDnzHE',
      'https://music.youtube.com.evil.example/watch?v=dX3k_QDnzHE',
      'https://music.youtube.com/watch?v=../../x',
      'javascript:alert(1)',
      '',
    ]) {
      expect(youtubeThumbnail(u), u).toBeUndefined();
    }
  });
});
