# Engine requirements

What the game code needs to play levels built in the grammar. The engine (`src/sim.js`, `src/game.js`) began as the proof of concept, which is frozen on the `legacy-poc` branch; this is the list of what changes. Roughly in order.

1. **Walls as polylines with weights and corner treatments.** *Done* (0.10): `src/grammar/play.js` gives the engine the outlines from `wallOutlines`, and `sim.js` collides with any outline (`poly`). Still to do: razor walls let fast, light particles tunnel through.
2. **Read `quanta-grammar/1` levels** ([LEVEL_FORMAT.md](LEVEL_FORMAT.md)). *Done* for one floor: the levels of the game are files in `levels/`. Still to do: floors and the vias between them, checkpoints that do more than stand there. `unplayed` on a level lists what the engine leaves out.
3. **Currents** *Done*: authored as paths (`floors[].currents`).
4. **Flows as a graph that steps on the beat:** sources → bands → membranes / linings / valves → drains; a change (plug, pinch, flip) travels one grid step per beat. Flows act only where their conduit is open.
5. **Membranes and linings** push like charge; **valves** pinch under a swarm of their colour within reach; **flips** switch branch; **pockets** hold particles for N beats; **latches** and **razor latches**.
6. **Grates and pipes:** drains swallow (into the band), sources release particles that hang on them when hit; pipes are round obstacles; sieves are rows of pipes and count.
7. **Counting and the record:** membranes and charged sieves tally crossings by charge; the record raises observers' alertness.
8. **Observers:** one ray sweeping on the beat, blocked by mass, not by razor walls; attention meter; the frame and "chosen as …" endings (including the unresolved one).
9. **Radiation:** rings from emitters, ignoring walls; flips light particles (rogues); Ion turns radioactive.
10. **New states:** heavy Minus (Ion −); later molecules (opposite shells bind; a third nucleus tips the charge).
11. **Rendering in the grammar:** reuse `src/grammar/render.js` geometry for the static world; draw particles, scanlines, ticks and reach arcs per frame.
12. **Remove:** ribbons and ghost routes (`src/flow.js`, `src/ghost.js`, `src/ghosts.js`, `tools/make_ghosts.js`), magnets, floor sources. Keep the solver for tests and the editor's "Can it be beaten?".

## The editor next

- A currents tool, valves (cusps) and flip nodes as first-class items, membranes as a flow mode, pockets.
- Multi-select, copy/paste, snapping a flow to a wall's back.
- Play-test from the editor once the engine reads the format.
