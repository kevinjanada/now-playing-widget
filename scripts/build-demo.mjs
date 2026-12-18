import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';

if (!existsSync('dist/cdn.min.js')) {
  console.error('dist/cdn.min.js missing: run `pnpm build` first');
  process.exit(1);
}
rmSync('site', { recursive: true, force: true });
mkdirSync('site');
// demo/fixtures/{playing,idle}/user/demo/ hold extensionless files named like the ListenBrainz
// endpoints (playing-now, listens), so `endpoint="./fixtures/playing/"` works on any static host.
cpSync('demo', 'site', { recursive: true });
cpSync('dist/cdn.min.js', 'site/now-playing-widget.js');
console.log('demo built in site/');
