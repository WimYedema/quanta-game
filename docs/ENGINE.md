# The engine

`src/engine/`: `world.js` turns a level into solids, lanes and crossings; `sim.js` has the rules; `solver.js` looks for a way to win. All in grid units, without drawing. It learns an element of the [visual grammar](VISUAL_GRAMMAR.md) when a level needs it.

**Plays now:** walls of any outline with their connections, mass, pipes, checkpoints (as a chamber and an exit), flows in conduits, pulses, linings that carry you, crossings that hold, take or throw you, the tally of a crossing, strays that fade. Two states: Plus and Minus.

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

- Valves (cusps) and flip nodes as items, crossings as a mode of a flow, pockets.
- Multi-select, copy/paste. Flows that follow when the wall beside them moves.
