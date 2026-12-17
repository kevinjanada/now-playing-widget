import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const LIMIT = 8192;
const file = 'dist/cdn.min.js';
const bytes = gzipSync(readFileSync(file), { level: 9 }).length;
console.log(`cdn.min.js: ${bytes} bytes gzip (limit ${LIMIT})`);
if (bytes > LIMIT) process.exit(1);
