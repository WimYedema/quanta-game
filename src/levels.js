/* Quanta — level files. levels/<id>.json holds a level (docs/LEVEL_FORMAT.md), levels/index.json lists them in the order of play.
 *   await Q.levels.load() → [{ id, level }]     Q.levels.parse(text) → a level, or an error that says what is wrong
 *   Q.levels.text(level) → the file: one element a line, so a change reads well on GitHub */
(function (root) {
  'use strict';
  const Q = root.Quanta = root.Quanta || {}, node = typeof module !== 'undefined' && module.exports;
  const one = (v) => (v && typeof v === 'object' ? (Array.isArray(v) ? '[' + v.map(one).join(', ') + ']' : '{ ' + Object.keys(v).filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ': ' + one(v[k])).join(', ') + ' }') : typeof v === 'number' ? String(Math.round(v * 1e6) / 1e6) : JSON.stringify(v));
  const list = (a, pad) => (a && a.length ? '[\n' + a.map((x) => pad + '  ' + one(x)).join(',\n') + '\n' + pad + ']' : '[]');
  function text(level) {
    const top = [], put = (k, s) => top.push(`  ${JSON.stringify(k)}: ${s}`);
    for (const k of Object.keys(level)) if (!['floors', 'play', 'id'].includes(k) && level[k] !== undefined) put(k, one(level[k]));
    if (level.play) put('play', '{\n' + Object.keys(level.play).filter((k) => level.play[k] !== undefined).map((k) => `    ${JSON.stringify(k)}: ${k === 'lines' ? list(level.play[k], '    ') : one(level.play[k])}`).join(',\n') + '\n  }');
    put('floors', '[\n' + level.floors.map((f) => '    {\n' + Object.keys(f).map((k) => `      ${JSON.stringify(k)}: ${Array.isArray(f[k]) ? list(f[k], '      ') : one(f[k])}`).join(',\n') + '\n    }').join(',\n') + '\n  ]');
    return `{\n${top.join(',\n')}\n}\n`;
  }
  function parse(s) {
    const j = typeof s === 'string' ? JSON.parse(s) : s;
    if (!j || j.format !== 'quanta-grammar/1' || !Array.isArray(j.floors) || !j.floors.length) throw new Error('not a quanta-grammar/1 level');
    for (const f of j.floors) for (const k of ['walls', 'flows', 'items']) if (!Array.isArray(f[k])) f[k] = [];
    return j;
  }
  async function load() {
    const get = async (f) => { const r = await fetch('levels/' + f, { cache: 'no-cache' }); if (!r.ok) throw new Error(`levels/${f}: ${r.status}`); return r.text(); };
    const ids = JSON.parse(await get('index.json')).levels;
    return (await Promise.all(ids.map(async (id) => { try { return { id, level: parse(await get(id + '.json')) }; } catch (e) { console.error(e.message); return null; } }))).filter(Boolean);
  }
  Q.levels = { load, parse, text };
  if (node) module.exports = Q.levels;
})(typeof window !== 'undefined' ? window : globalThis);
