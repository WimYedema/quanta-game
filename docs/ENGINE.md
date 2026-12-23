# The engine

`src/engine/`: `world.js` turns a level into solids and charges; `sim.js` has the rules; `solver.js` looks for a way to win. All in grid units, without drawing. It learns an element of the [visual grammar](VISUAL_GRAMMAR.md) when a level needs it.

## The principle

What happens to the swarm follows from what is around it: charge, mass and walls, under the same few rules everywhere (they are at the top of `sim.js`). There is no code for a situation. A new element adds charge, mass or a wall, or changes one of those; if a level plays badly, change the level, then a constant, never add a case. A test guards this. The swarm and its numbers come from the proof of concept, whose feel is the reference.

Worth knowing when making a level: pulses carry the opposite charge at their own speed if they are long (10g on, 10g off), wide (2g) and not too fast (9 g/s). Shorter or faster ones slip past. The swarm's own charge rides along too, in the gaps, a little slower.

Tune in developer mode (key D in the game): decay, strength and reach are constants of the whole game (`S.C`), pulses belong to a level (`pulse`, `speed` of a flow). Charge that decays with distance (1) instead of its square (2) makes one long wave of a pulse; the square lets the nearest wall win.

**Plays now:** walls of any outline with their connections, mass, pipes, checkpoints (as a chamber and an exit), flows in conduits, open charge with or without pulses, the count of what passes a flow, strays, impacts. Two states: Plus and Minus.

**Not yet**, roughly in the order the levels will want them:

1. **Dense**, the third state: no charge, so nothing carries or stops it. Needs a way to choose between three (a swipe).
2. **Doors:** grates (drains and sources), and a stop that travels along a flow one grid step per beat; a stone that plugs a drain.
3. **Alternating flows** and one clock for everything that changes.
4. **Several levels on end:** a checkpoint that leads to the next tunnel, carrying your particles and your record along. Then floors and vias.
5. **Valves, flips, pockets, latches.**
6. **Observers** and being chosen; the record that makes them alert.
7. **The current** (scanlines), razor walls that let fast particles tunnel through, sieves, cargo.
8. **The third:** emitters, rogues. **Ion** and heavy Minus; later molecules.

## The editor next

- Valves (cusps) and flip nodes as items, pockets.
- Multi-select, copy/paste. Flows that follow when the wall beside them moves.
