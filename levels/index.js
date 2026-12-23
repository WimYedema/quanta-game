/* Quanta — the levels of the game, in the order of the run. Each name is a file here: levels/<name>.js, made with the editor
 * (editor.html → Open) and read by src/grammar/play.js. A level that is not listed here is not in the game.
 * In a browser this also loads the files, so index.html and editor.html need no list of their own. */
(function (root) {
  'use strict';
  const L = root.QuantaLevels = {
    zones: [
      { name: 'Calibration', blurb: 'the eight training levels, with the Conductor', levels: ['river', 'gauntlet', 'tug', 'spring', 'magnet', 'chorus', 'halo', 'core'] },
      { name: 'The Circuit', blurb: 'charged plates, a throw, a sieve, a chute', levels: ['bus', 'throw', 'sieve', 'chute', 'leak'] },
    ],
    files: {},
    add(id, level) { L.files[id] = Object.assign(level, { id }); },
  };
  const names = L.zones.flatMap((z) => z.levels);
  if (typeof module !== 'undefined' && module.exports) { for (const n of names) require('./' + n + '.js'); module.exports = L; }
  else { const v = /\?.*/.exec(document.currentScript.src); for (const n of names) document.write('<script src="levels/' + n + '.js' + (v ? v[0] : '') + '"><\/script>'); }
})(typeof window !== 'undefined' ? window : globalThis);
