# Engine requirements

What the game code needs to play levels built in the grammar. The proof of concept (`src/sim.js`, `src/game.js`, kept as-is on `main` and frozen on the `legacy-poc` branch) uses rectangles, zones and a different level format; this is the list of what changes. Roughly in order.

1. **Walls as polylines with weights and corner treatments.** Collision against the wall outlines from `src/grammar/geometry.js` (`wallOutlines`: `wallShape` plus the corners where walls connect), not axis-aligned boxes. Razor walls collide too, with a tunnelling chance for fast, light particles.
2. **Read `quanta-grammar/1` levels** ([LEVEL_FORMAT.md](LEVEL_FORMAT.md)): floors, vias between them, checkpoints, the start (and `end`, for testing). Until then the editor's route check (`src/grammar/route.js`) tells whether Start reaches End, by space alone.
3. **Currents** along channels (what carries the swarm): derived from the walls, or authored as their own paths. Not yet in the level format; the editor needs a tool for it.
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
