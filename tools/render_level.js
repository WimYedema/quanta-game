#!/usr/bin/env node
/* Render a grammar level to SVG (and PNG if rsvg-convert is installed), and print the rule check.
 * Usage: node tools/render_level.js [first-light | world | level.json | --sample] [--floor F1] [--out /tmp/level] [--scale 12]
 * Without a file it renders the sample level. Use it to look at what you changed, headless. */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const G = require('../src/grammar/geometry.js'); require('../src/grammar/render.js'); require('../src/grammar/rules.js'); require('../src/grammar/sample.js');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const file = args.find((a) => a.endsWith('.json'));
const L = require('../src/levels.js'), world = L.world(fs.readFileSync(path.join(__dirname, '../levels/world.json'), 'utf8')), id = args.find((a) => a === 'world' || world.levels.some((l) => l.id === a));
// the whole world at once: every element, and a stop open on all its sides
const whole = () => { const all = world.levels.flatMap((l) => [l.from, l.to].concat(l.back || [])).filter(Boolean), floors = JSON.parse(JSON.stringify(world.floors)), B = world.levels.map((l) => l.box); for (const f of floors) for (const s of f.items) if (s.type === 'checkpoint') s.entries = all.filter((e) => e.stop === s.id).flatMap((e) => e.way); return { box: [0, 1, 2, 3].map((k) => Math[k < 2 ? 'min' : 'max'](...B.map((b) => b[k]))), floors }; };
const level = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : id === 'world' ? whole() : id ? L.view(world, id) : G.sampleLevel();
const fid = opt('--floor', level.floors[0].id), scale = +opt('--scale', 12), out = opt('--out', '/tmp/quanta-level');
const fl = level.floors.find((f) => f.id === fid), i = level.floors.indexOf(fl), box = level.box || [0, 0, 32, 70];
const findings = G.rules.check(level);
const marks = findings.filter((x) => level.floors.indexOf(fl) >= 0);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${(box[2] - box[0]) * scale}" height="${(box[3] - box[1]) * scale}" viewBox="${box.join(' ').replace(/^(\S+) (\S+) (\S+) (\S+)$/, (m, a, b, c, d) => `${a} ${b} ${c - a} ${d - b}`)}">${G.render.floorSvg(fl, { box, below: level.floors[i + 1], marks: args.includes('--marks') ? marks : [] })}</svg>`;
fs.writeFileSync(out + '.svg', svg);
let png = '';
try { execFileSync('rsvg-convert', [out + '.svg', '-o', out + '.png']); png = ' and ' + out + '.png'; } catch (e) { /* no rsvg */ }
console.log(`wrote ${out}.svg${png}`);
console.log(findings.length ? findings.map((f) => `${f.level.padEnd(5)} ${f.rule.padEnd(13)} ${f.msg} @ ${f.at.map((v) => +v.toFixed(2)).join(',')} (${f.ref})`).join('\n') : 'no findings');
