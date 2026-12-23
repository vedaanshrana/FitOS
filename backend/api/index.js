'use strict';

// Tracked Vercel Express entrypoint shim.
// During Vercel build (`npm run build:vercel`), esbuild replaces this file with
// a standalone single-file CommonJS bundle of `src/app.ts` and all dependencies.
const compiled = require('../dist/src/app.js');
module.exports = compiled.default || compiled.app || compiled;
