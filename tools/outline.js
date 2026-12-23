#!/usr/bin/env node
/* What is where in a file, so that only the right part needs reading: its sections and functions with their line numbers.
 * Usage: node tools/outline.js src/sim.js [word]   (word: only lines that contain it) */
'use strict';
const fs = require('fs'), [file, word] = process.argv.slice(2);
if (!file) { console.error('usage: node tools/outline.js <file> [word]'); process.exit(2); }
fs.readFileSync(file, 'utf8').split('\n').forEach((l, i) => {
  const m = /^\s*\/\/ -{4,}\s*(.+)/.exec(l), f = /^(\s{0,4})(?:async )?function (\w+)\(([^)]*)/.exec(l) || /^(\s{0,4})(?:const |let |var )?([\w.]+) = (?:async )?\(?([^()=]*)\)? =>/.exec(l) || /^(\s{0,4})def (\w+)\(([^)]*)/.exec(l), t = /^console\.log\('(.+)'\);/.exec(l);
  const s = m ? '— ' + m[1] : f ? `${f[1]}${f[2]}(${f[3]})` : t ? '— ' + t[1] : null;
  if (s && (!word || s.toLowerCase().includes(word.toLowerCase()))) console.log(String(i + 1).padStart(5) + '  ' + s.slice(0, 110));
});
