/* Quanta — the single levels: the training levels of the first zone, on their own. The levels themselves are files in levels/
 * (made with the editor); zones() reads them for the run (src/run.js). */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const files = node ? require('../levels/index.js') : root.QuantaLevels, G = node ? require('./grammar/play.js') : root.QuantaGrammar;
  // every zone with its levels ready to play. A level that does not load is left out, and says so in the console
  const zones = files.zones.map((z) => ({ name: z.name, blurb: z.blurb, chambers: z.levels.map((id) => {
    try { return Object.assign(G.play.read(files.files[id]), { id, custom: false }); } catch (e) { console.error('level ' + id + ' does not load: ' + e.message); return null; }
  }).filter(Boolean) }));
  const levels = zones[0].chambers.map((l) => Object.assign({}, l, { lines: [] }));   // on its own a level shows its hint; in the run the Conductor speaks
  levels.zones = zones;
  if (node) module.exports = levels; else root.Quanta = Object.assign(root.Quanta || {}, { levels });
})(typeof window !== 'undefined' ? window : globalThis);
