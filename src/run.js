/* Quanta — the run: the Lattice, chamber after chamber. You are a packet of quanta in a quantum processor; the Conductor, who keeps its clock,
 * talks you through it. Chambers connect: you go on with the particles you brought out of the last one, in the state you left it in.
 * The chambers, their order and what the Conductor says are in levels/ (index.js has the order; a level's play.lines are the lines:
 * { t: seconds, text } said that long into the chamber, or { at: 'ready', text } said when the read-out has enough of you).
 * An exit can name the chamber it leads to (`to`), so a run can branch; a `hidden` chamber is only reached that way. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, levels = node ? require('./levels.js') : root.Quanta.levels;
  const run = { zones: levels.zones.map((z) => ({ name: z.name, blurb: z.blurb, chambers: z.chambers.map((l) => Object.assign({}, l, { hint: '' })) })).filter((z) => z.chambers.length) };
  if (node) module.exports = run; else root.Quanta = Object.assign(root.Quanta || {}, { run });
})(typeof window !== 'undefined' ? window : globalThis);
