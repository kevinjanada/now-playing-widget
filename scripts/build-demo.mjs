import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

// Fixture art points at the deployed demo. Set DEMO_BASE (e.g. http://127.0.0.1:4173/) to preview locally.
const DEPLOYED_BASE = 'https://kevinjanada.github.io/now-playing-widget/';
const base = process.env.DEMO_BASE;

if (!existsSync('dist/cdn.min.js')) {
  console.error('dist/cdn.min.js missing: run `pnpm build` first');
  process.exit(1);
}
rmSync('site', { recursive: true, force: true });
mkdirSync('site');
cpSync('demo', 'site', { recursive: true });
cpSync('dist/cdn.min.js', 'site/now-playing-widget.js');
if (base) {
  for (const f of readdirSync('site/fixtures').filter((n) => n.endsWith('.json'))) {
    const path = `site/fixtures/${f}`;
    writeFileSync(path, readFileSync(path, 'utf8').replaceAll(DEPLOYED_BASE, base));
  }
}
console.log(`demo built in site/${base ? ` (art from ${base})` : ''}`);
