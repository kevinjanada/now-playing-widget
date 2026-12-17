import { defineConfig } from 'tsup';

export default defineConfig([
  {
    entry: { index: 'src/index.ts', core: 'src/core/index.ts', react: 'src/react/index.ts' },
    format: ['esm'],
    dts: true,
    external: ['react'],
    target: 'es2020',
    clean: true,
  },
  {
    entry: { 'cdn.min': 'src/index.ts' },
    format: ['esm'],
    minify: true,
    splitting: false,
    dts: false,
    target: 'es2020',
  },
]);
