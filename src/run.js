/* Quanta — the run: the Lattice, chamber after chamber. You are a packet of quanta in a quantum processor; the Conductor, who keeps its clock,
 * talks you through it. Chambers connect: you go on with the particles you brought out of the last one, in the state you left it in.
 * A chamber's exit can name the chamber it leads to (`to`), so a run can branch. Checkpoints: a chamber with `checkpoint` (and the first of each zone).
 * Lines: { t: seconds, text } said that long into the chamber, or { at: 'ready', text } said when the read-out has enough of you. */
(function (root) {
  'use strict';
  const Q = root.Quanta || {}, B = typeof module !== 'undefined' && module.exports ? require('./builder.js') : Q.builder;
  const levels = typeof module !== 'undefined' && module.exports ? require('./levels.js') : Q.levels;
  const byName = (n) => levels.find((l) => l.name === n);
  const say = (lvl, lines, extra) => Object.assign({}, lvl, { lines, hint: '' }, extra || {});

  // Zone 0: calibration. The training levels, as the Conductor's calibration of a new packet. Friendly. Mostly.
  const calibration = [
    say(byName('River'), [
      { t: 0.6, text: 'Welcome, packet. I am the Conductor. You have one job: arrive. Everyone arrives.' },
      { t: 6, text: 'Swipe to change what you are. At the fork the field sends Plus left, towards the read-out. Go left.' },
      { at: 'ready', text: 'Lovely. Wait for your stragglers, if you like. Every quantum counts.' }]),
    say(byName('Gauntlet'), [
      { t: 0.6, text: 'Reclaim ports. They only take the small ones. Be heavy for a moment: Dense.' },
      { t: 7, text: 'And light again before the bend. Heavy things do not turn.' },
      { at: 'ready', text: 'See? Nobody was reclaimed. Nobody important.' }]),
    say(byName('Tug'), [
      { t: 0.6, text: 'Some things need carrying. Minus pulls a + body close; Plus pushes it away.' },
      { t: 9, text: 'Put it in the socket on the right. The gate stays open while it sits there.' },
      { at: 'ready', text: 'Tidy. I like a tidy packet.' }]),
    say(byName('Spring'), [
      { t: 0.6, text: 'You are a little thin. The spring will top you up, if you are Minus.' },
      { at: 'ready', text: 'Topped up. Do not get attached to the extra.' }]),
    say(byName('Magnet'), [
      { t: 0.6, text: 'Coils bend whatever moves and carries charge. Plus turns clockwise, Minus the other way.' },
      { t: 10, text: 'Falling is not rising. Think about which way is out.' },
      { at: 'ready', text: 'You found the way out. Remember that you did that.' }]),
    say(byName('Chorus'), [
      { t: 0.6, text: 'This is my clock. Everything in the Lattice keeps my time. Swipe on my beat.' },
      { at: 'ready', text: 'In time. I do like a packet that keeps time.' }]),
    say(byName('Halo'), [
      { t: 0.6, text: 'A little noise in this sector. It flips a few of you. They will want to go their own way.' },
      { t: 5, text: 'Cross it as the opposite of what you need, and the flipped ones come home when you change.' },
      { at: 'ready', text: 'The ones that went their own way are reclaimed. That is what reclaiming is for.' }]),
    say(byName('Core'), [
      { t: 0.6, text: 'An ancilla. It lets you be two things at once: heavy, and Plus. Ion.' },
      { t: 6, text: 'You will give it back at the end, of course. Everything is given back at the end.' },
      { at: 'ready', text: 'Calibration complete. The Circuit is next. The read-out is waiting for you.' }]),
  ].filter((l) => l.size);
  calibration.forEach((l) => { l.checkpoint = true; });   // calibration: a checkpoint every chamber

  // Zone 1: the Circuit. Chambers built in two directions from the Rapids sketches; filled in below by chambers().
  const circuit = (typeof module !== 'undefined' && module.exports ? require('./chambers.js') : Q.chambers) || [];

  const zones = [
    { name: 'Calibration', chambers: calibration },
    { name: 'The Circuit', chambers: circuit },
  ].filter((z) => z.chambers.length);

  const run = { zones };
  if (typeof module !== 'undefined' && module.exports) module.exports = run; else root.Quanta = Object.assign(root.Quanta || {}, { run });
})(typeof window !== 'undefined' ? window : globalThis);
