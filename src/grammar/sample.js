/* Quanta — the composed screen of docs/specimen as a level in the grammar format: the editor's starting level and a test case.
 * Format 'quanta-grammar/1': grid units (g); see docs/LEVEL_FORMAT.md. */
(function (root) {
  'use strict';
  const G = root.QuantaGrammar = root.QuantaGrammar || {};
  const fr = (R) => ({ R, face: 'R', back: 'S' }), fs = (R) => ({ R, face: 'S', back: 'R' });
  const GAP = 1 / 3;

  G.sampleLevel = () => ({
    format: 'quanta-grammar/1',
    name: 'Composed screen',
    box: [0, 0, 32.5, 70],
    floors: [
      {
        id: 'F1',
        walls: [
          { id: 'a-out', pts: [[0, 4], [28, 4], [28, 35], [20, 35]], weight: 'heavy', side: -1, corners: [fs(4), fr(4)] },
          { id: 'a-in', pts: [[0, 8], [24, 8], [24, 31], [20, 31]], weight: 'std', side: 1, corners: [fr(2), fs(2)] },
          { id: 'ch-top', pts: [[20, 31], [20, 28], [8, 28], [8, 34.5]], weight: 'std', side: 1, chamber: 'C1', corners: [fr(2), fr(2)] },
          { id: 'ch-razor', pts: [[8, 34.5], [8, 38.5]], weight: 'razor', side: 1, corners: [] },
          { id: 'ch-bl', pts: [[8, 38.5], [8, 40], [10.5, 40]], weight: 'std', side: 1, chamber: 'C1', corners: [fs(2)] },
          { id: 'ch-br', pts: [[13.5, 40], [20, 40], [20, 35]], weight: 'std', side: 1, chamber: 'C1', corners: [fr(2)] },
          { id: 'pocket', pts: [[8, 34.5], [2, 34.5], [2, 38.5], [8, 38.5]], weight: 'std', side: 1, corners: [fr(2), fr(2)] },
          { id: 'd-low', pts: [[10.5, 40], [10.5, 51], [18.5, 59], [20.5, 59]], weight: 'std', side: 1, corners: [fr(4), fs(4)] },
          { id: 'd-up', pts: [[13.5, 40], [13.5, 49.5], [20, 56], [20.5, 56]], weight: 'std', side: -1, corners: [fs(4), fr(4)] },
        ],
        flows: [
          { id: 'door', colour: 'M', side: -1, pts: [[0, 3 - GAP], [13, 3 - GAP], [13, 9 + GAP + 1], [23 - GAP - 0.5, 9 + GAP + 1], [23 - GAP - 0.5, 21.5]],
            widths: [1, 2, 1, 0.5], corners: [{ R: 2, inner: 'R', outer: 'S' }, { R: 2, inner: 'S', outer: 'R' }, { R: 2, inner: 'S', outer: 'R' }], conduit: ['outer', 'none', 'outer', 'outer'] },
          { id: 'alt', colour: 'A', period: 13, side: -1, pts: [[30 + GAP, 0], [30 + GAP, 24], [34 + GAP, 28], [34 + GAP, 70]],
            widths: [1, 1, 1], corners: [{ R: 4, inner: 'S', outer: 'R' }, { R: 4, inner: 'R', outer: 'S' }], conduit: ['outer', 'both', 'both'] },
        ],
        items: [
          { id: 'start', type: 'start', x: 7, y: 6 },
          { id: 'mass', type: 'mass', pts: [[0, 13], [7, 13], [7, 20], [0, 20]] },
          { id: 'em', type: 'emitter', x: 3.5, y: 16.5 },
          { id: 'obs', type: 'observer', x: 20, y: 4, dir: 123, sweep: 120, reach: 4.6 },
          { id: 'grate', type: 'grate', x: 23, y: 18.5, dir: 'v', len: 4, depth: 1, lean: 1, colour: 'M' },
          { id: 'stone', type: 'stone', x: 25, y: 24.5 },
          { id: 'drain', type: 'drain', x: 16.5, y: 31.5, d: 3, colour: 'M' },
          { id: 'pipe', type: 'pipe', x: 11.5, y: 33, d: 2 },
          { id: 'via', type: 'via', x: 16.5, y: 37, to: 'F2' },
          { id: 'hidden', type: 'via', x: 4.5, y: 36.5, to: 'F2', hidden: true },
          { id: 'cp', type: 'checkpoint', x: 26.5, y: 57.5, d: 12, entries: [180] },
          { id: 'graffiti', type: 'text', x: 1, y: 25, text: 'RI BO NE', size: 1.1, colour: 'X' },
        ],
      },
      {
        id: 'F2',
        walls: [
          { id: 'f2-a', pts: [[2, 46], [2, 72]], weight: 'std', side: -1, corners: [] },
          { id: 'f2-b', pts: [[7, 46], [7, 65], [19, 65]], weight: 'std', side: 1, corners: [fr(2)] },
        ],
        flows: [],
        items: [],
      },
    ],
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = G;
})(typeof window !== 'undefined' ? window : globalThis);
