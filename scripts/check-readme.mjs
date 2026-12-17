// Type-checks README code blocks against the built package and checks the reference is complete.
// Run after `pnpm build`. Blocks tagged ts/tsx/js are checked unless preceded by `<!-- readme-check: skip -->`.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const CSS_VARS = ['--np-bg', '--np-bg-alt', '--np-fg', '--np-muted', '--np-accent', '--np-border', '--np-border-width', '--np-radius', '--np-shadow', '--np-font', '--np-font-display', '--np-z', '--np-inset'];
const PARTS = ['container', 'art', 'title', 'artist', 'album', 'status', 'equalizer', 'sheet', 'backdrop', 'close'];
const SKIP = '<!-- readme-check: skip -->';
const DIR = '.readme-check';

if (!existsSync('dist/index.d.ts')) {
  console.error('dist/ missing: run `pnpm build` first');
  process.exit(1);
}
if (!existsSync('README.md')) {
  console.error('README.md missing');
  process.exit(1);
}

const readme = readFileSync('README.md', 'utf8');
const problems = [];

// 1. Reference completeness.
const { OBSERVED_ATTRIBUTES } = await import(new URL('../dist/index.js', import.meta.url).href);
for (const attr of OBSERVED_ATTRIBUTES) if (!readme.includes(`\`${attr}\``)) problems.push(`attribute \`${attr}\` not documented`);
for (const v of CSS_VARS) if (!readme.includes(`\`${v}\``)) problems.push(`CSS variable \`${v}\` not documented`);
for (const p of PARTS) if (!readme.includes(`\`${p}\``)) problems.push(`part \`${p}\` not documented`);

// 2. Extract code blocks.
const lines = readme.split('\n');
const blocks = [];
for (let i = 0; i < lines.length; i++) {
  const open = lines[i].match(/^```(ts|tsx|js)\s*$/);
  if (!open) continue;
  let prev = i - 1;
  while (prev >= 0 && lines[prev].trim() === '') prev--;
  const skip = prev >= 0 && lines[prev].trim() === SKIP;
  const start = i + 1;
  let end = start;
  while (end < lines.length && !lines[end].startsWith('```')) end++;
  if (!skip) blocks.push({ lang: open[1], line: start + 1, code: lines.slice(start, end).join('\n') });
  i = end;
}
if (blocks.length === 0) problems.push('no checkable code blocks found');

// 3. Placeholder ellipses (`...` not used as spread) are not allowed.
const stripStrings = (code) => code.replace(/(["'`])(?:\\.|(?!\1)[^\\])*\1/g, '""');
for (const b of blocks) {
  if (/\.\.\.(?=\s*[)\]},;]|\s*$)/m.test(stripStrings(b.code))) problems.push(`README line ${b.line}: placeholder "..." in code block`);
}

// 4. Type-check every block as its own module.
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR);
blocks.forEach((b, n) => writeFileSync(`${DIR}/snippet-${n + 1}-line${b.line}.${b.lang}`, `${b.code}\nexport {};\n`));
writeFileSync(
  `${DIR}/tsconfig.json`,
  JSON.stringify(
    {
      compilerOptions: {
        strict: true,
        allowJs: true,
        checkJs: true,
        noEmit: true,
        skipLibCheck: true,
        jsx: 'react-jsx',
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'Bundler',
        lib: ['ES2022', 'DOM', 'DOM.Iterable'],
        types: [],
        paths: {
          'now-playing-widget': ['../dist/index.d.ts'],
          'now-playing-widget/core': ['../dist/core.d.ts'],
          'now-playing-widget/react': ['../dist/react.d.ts'],
        },
      },
      include: ['./*'],
    },
    null,
    2,
  ),
);

let tscFailed = false;
try {
  execFileSync('pnpm', ['exec', 'tsc', '-p', DIR], { stdio: 'inherit' });
} catch {
  tscFailed = true;
}

for (const p of problems) console.error(`✗ ${p}`);
if (problems.length || tscFailed) process.exit(1);
console.log(`README OK: ${blocks.length} code blocks type-checked; reference complete.`);
