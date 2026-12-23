#!/usr/bin/env node
/* Runs the checks a change needs and prints only what is wrong: a line per suite, the failures under it.
 *   node tools/check.js            what the changes since main call for
 *   node tools/check.js --all      everything
 *   node tools/check.js sim smoke  these suites (grammar, levels, sim, smoke) */
'use strict';
const { execFileSync, spawn } = require('child_process'), path = require('path'), fs = require('fs'), os = require('os');
const ROOT = path.join(__dirname, '..'), args = process.argv.slice(2);
const git = (...a) => { try { return execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (e) { return ''; } };
const SUITES = {
  grammar: { cmd: ['node', 'tests/test_grammar.js'], when: /^(src\/grammar\/|tests\/test_grammar)/ },
  levels: { cmd: ['node', 'tests/test_levels.js'], when: /^(levels\/|src\/|tests\/test_levels)/ },
  sim: { cmd: ['node', 'tests/test_sim.js'], when: /^(levels\/|src\/[^/]+\.js|src\/grammar\/(geometry|play)\.js|tests\/test_sim|(index|editor)\.html)/ },
  smoke: { cmd: ['python3', 'tools/editor_smoke.py'], when: /^(levels\/|src\/|tools\/editor_smoke|(index|editor)\.html)/ },
};
const base = git('merge-base', 'HEAD', 'origin/main') || 'HEAD', changed = [...new Set((git('diff', '--name-only', base) + '\n' + git('ls-files', '--others', '--exclude-standard')).split('\n').filter(Boolean))];
const names = args.includes('--all') ? Object.keys(SUITES) : args.length ? args : Object.keys(SUITES).filter((n) => changed.some((f) => SUITES[n].when.test(f)));
const bad = names.find((n) => !SUITES[n]); if (bad) { console.error(`no suite "${bad}": ${Object.keys(SUITES).join(', ')}, or --all`); process.exit(2); }

const run = (n) => new Promise((done) => {
  const t = Date.now(), [c, ...a] = SUITES[n].cmd, p = spawn(c, a, { cwd: ROOT }); let out = '';
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  p.on('error', (e) => done({ n, ok: false, lines: [e.message], s: 0 }));
  p.on('close', (code) => {
    const log = path.join(os.tmpdir(), `quanta-${n}.log`), all = out.split('\n'); fs.writeFileSync(log, out);
    const fails = all.filter((l) => /^\s*FAIL/.test(l)), lines = code ? (fails.length ? fails : all.filter(Boolean)).slice(fails.length ? 0 : -12).slice(0, 12).map((l) => l.trim().slice(0, 300)) : [];
    if (code) lines.push(`(${fails.length} failed; everything: ${log})`);
    done({ n, ok: !code, lines, s: (Date.now() - t) / 1000, count: all.filter((l) => /^\s*ok /.test(l)).length });
  });
});
(async () => {
  let failed = false; const say = (ok, name, text) => { if (!ok) failed = true; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name.padEnd(8)} ${text}`); };
  if (!names.length) console.log('nothing to run: no change touches the code or the levels');
  for (const r of await Promise.all(names.map(run))) { say(r.ok, r.n, r.ok ? `${r.count} checks, ${r.s.toFixed(0)} s` : `${r.s.toFixed(0)} s`); for (const l of r.lines) console.log('     ' + l); }
  // the version goes up with every change that ships
  const ships = changed.some((f) => /^(src|levels)\/|^(index|editor)\.html$/.test(f)), ver = (s) => (/version: '([^']+)'/.exec(s) || [])[1], was = ver(git('show', base + ':src/version.js')), now = ver(fs.readFileSync(path.join(ROOT, 'src/version.js'), 'utf8'));
  if (ships && was && was === now) console.log(`note version  still ${now}: npm run bump -- <new version> before it ships`);
  // the stored routes belong to the levels as they were when they were made
  try { require('../src/ghosts.js'); const { stamp } = require('./make_ghosts.js'), old = globalThis.Quanta.ghostLevels || {}, stale = require('../src/run.js').zones.flatMap((z) => z.chambers).filter((l) => old[l.name] !== stamp(l)).map((l) => l.name); if (stale.length) console.log(`note ghosts   ${stale.join(', ')} changed since the routes were made: npm run ghosts`); } catch (e) { /* a level that does not load is reported above */ }
  process.exit(failed ? 1 : 0);
})();
