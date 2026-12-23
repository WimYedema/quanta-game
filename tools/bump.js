#!/usr/bin/env node
/* A new version, everywhere it is written: src/version.js, package.json and the ?v= of every script. Usage: node tools/bump.js 0.12.0 */
'use strict';
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..'), v = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(v || '')) { console.error('usage: node tools/bump.js <major.minor.patch>'); process.exit(2); }
const edit = (f, fn) => { const p = path.join(R, f); fs.writeFileSync(p, fn(fs.readFileSync(p, 'utf8'))); };
edit('src/version.js', (s) => s.replace(/version: '[^']+', versionDate: '[^']+'/, `version: '${v}', versionDate: '${new Date().toISOString().slice(0, 10)}'`));
for (const f of ['index.html', 'editor.html']) edit(f, (s) => s.replace(/\?v=[\d.]+/g, '?v=' + v));
edit('package.json', (s) => s.replace(/"version": "[^"]+"/, `"version": "${v}"`));
console.log('version ' + v);
