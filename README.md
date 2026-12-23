# Quanta

A physics puzzle prototype: you are a swarm of charged circles. You cannot steer. Fields push charged particles, momentum carries you, and the one decision is which state to be in. See [DESIGN.md](DESIGN.md).

## Play

Open `index.html` in a browser (no build step, no server needed), or serve the folder with GitHub Pages. It opens a **menu**: start the run at a zone (Calibration, the Circuit), or play single levels (your editor levels included). The run goes chamber after chamber, keeping the particles and the state you finish each one with (see below). `index.html?level=3` opens a single level; `?run=2.1` starts the run at zone 2, chamber 1. The version shows on the menu and in the bottom-right corner; it is in `src/version.js`, and the HTML loads every script with `?v=<version>`, so bump it with each change that ships. When a newer version is on the server, the menu (and the corner) says so: tap it, or press U on the menu, to load it past the cache. Browser shortcuts (Ctrl-Shift-R, F5, Cmd-R) are never taken by the game.

| Input | Action |
|---|---|
| swipe on the screen | change state. The graph in the corner is a cross: swipe the way the arrow points (up = Plus, left = Minus, down = Dense) |
| M | sound on / off (every state is a note; resonators keep time) |
| hold the pointer / Shift | slow time while you decide. Dotted lines preview where each option takes you |
| W A S D | the same state changes from the keyboard (the key sits on each arrow of the graph) |
| Esc, or tap the title (top left) | the menu |
| H | show the level hint again |
| buttons (bottom right) | the same, for a mouse or a touch screen |
| R | restart (in the run: this chamber again, with what you came in with) |
| tap / Enter / Space / N | at a read-out: go on to the next chamber (or wait for stragglers); after finishing: play again |
| `[` and `]` | previous / next level (in the run: chamber) |

Plus follows a field's red arrows, Minus goes against them (blue arrows), Dense is not pushed and is heavy, so it brakes hard. There is no Neutral: you are always one of the three, so you always have to choose. Changing state takes a moment (the swarm converts particle by particle), and you can swipe again straight away.  The three states are connected in a triangle; Plus is up, Minus down, Dense left.

## Next stage: the visual grammar

The game is moving to a new look and a new level model, defined in [docs/VISUAL_GRAMMAR.md](docs/VISUAL_GRAMMAR.md) and shown in the specimen sheet ([docs/specimen/specimen.html](docs/specimen/specimen.html)), one composed phone screen ([docs/specimen/composed.html](docs/specimen/composed.html)) and the voices' script ([docs/specimen/voices.html](docs/specimen/voices.html)). The direction for the game is in [docs/IDEAS.md](docs/IDEAS.md); what the engine needs next is in [docs/ENGINE.md](docs/ENGINE.md). The proof of concept as it was is kept on the `legacy-poc` branch (its old editor included).

## Level editor

**The levels of the game:** press **Open** and pick one. Change it, press **Play** to try it as it is, and **Propose change** to make a pull request: the editor checks the level, gives you its text and the GitHub page to put it on (no password or token goes through the editor). A level is a file in `levels/`; a new one is in the game once it is listed in `levels/index.js`. With nothing selected the panel has the level's settings: states, particles, the hint, what the Conductor says, and a way to win, which it can try or look for.

Open `editor.html`. Walls are polylines drawn on the grid at 0°, 45° and 90° (each wall has a face and a back, with different corner treatments); flows are charge bands in conduits whose widths step at bends; pipes, drains, sources, vias, grates, observers, the third's emitters, checkpoints and the rest are placed on the half grid. The rules of the visual grammar run on every change and list what breaks them; click a finding to go there. Floors stack: **+ floor** adds one below, and the floor below shows faintly. Drag a part of a wall or flow to move that part across itself (the parts beside it stretch), a round end to make it longer or shorter, the cross handle (or Shift-drag) to move all of it. Double-click a part to add a point; dragging one side of it then makes a jog. Walls connect: ends snap to other walls, their ends and checkpoint openings, stay connected when the other moves, and are drawn with a proper corner; **Join into one wall** in the panel merges two that match. Grates and observers snap onto walls, flow ends into drains and sources. Place an **End** and the panel says whether Start can reach it (by space alone), and what is in the way. The level is kept in this browser; **Export** saves it as a file and **Open → A file…** reads it back ([docs/LEVEL_FORMAT.md](docs/LEVEL_FORMAT.md)). `index.html?play=1` plays the level that is open in the editor.

| Key | Tool |
|---|---|
| V / H | select / pan (or two-finger slide, Space-drag, middle-drag); pinch or Ctrl+wheel zooms |
| W / F / M | wall / flow / mass: click points, Enter or double-click finishes, Esc cancels, Backspace removes the last point; a flow snaps to a ⅓g gap from the wall or grate beside it and its end to a grate's end (hold Alt not to) |
| C / Z | current (the water: click its course, any angle) / zone (pick a kind in the panel, drag a rectangle) |
| P D S I G | pipe, drain, source, via, grate |
| O E K | observer, the third's emitter, checkpoint |
| T A R B N X | stone, cargo, core, start, end (for testing), text |
| Shift-drag / Alt-drag | move a whole wall or flow / no snapping, and connected walls stay behind |
| ? | help on the current tool (also the **Help** button) |
| Delete, Ctrl-Z | delete the picked point or the selection, undo |

## Develop

```
npm run check        # the suites your changes need, printing only what fails (on a pull request GitHub runs them all)
npm test             # the simulation (slow: bots and a solver) and the grammar rules
npm run test:levels  # the level files: they load, have an exit you can reach, and are written like the editor writes them (fast)
npm run test:grammar # the grammar rules and geometry only (fast)
npm run render       # render the sample level headless to /tmp/quanta-level.svg/.png and list rule findings
npm run smoke        # drive editor.html in headless Chrome, screenshots to /tmp (needs Python Playwright)
npm run specimen     # rebuild docs/specimen/*.html from docs/specimen/gen
```

- `src/grammar/` — the visual grammar: `geometry.js` (walls, flows, conduits, in grid units), `render.js` (SVG), `rules.js` (the checker), `edit.js` (moving, connecting and joining, without the DOM), `route.js` (does Start reach End), `sample.js` (the composed screen as a level), `play.js` (a level file → a level for the engine), `editor.js` (the editor) and `editor_game.js` (its game side: levels, zones, currents, proposing)
- `src/sim.js` — rules and physics, no DOM (runs in Node for the tests)
- `levels/` — the levels, one file each, and `index.js`, their order; made with the editor, read by `src/grammar/play.js`
- `src/levels.js` — loads them; `src/run.js` — the run: chamber after chamber
- `src/ghosts.js` — generated by `node tools/make_ghosts.js` (plans and flow routes for levels and chambers)
- `src/builder.js` — walls, doors, fields, currents: the elements of the game and their fields, compiled for the engine
- `src/solver.js` — beam search over state changes, with a walking-distance heuristic
- `src/game.js` — input, camera, rendering
- `tests/test_sim.js`, `tests/test_grammar.js` — headless tests

The earlier shooter prototype (scrolling levels, turrets, eject) is in git history before the "Coast" commit; parts of its rules (ejection, turrets, scroll) are still in `sim.js` but unused.

## Deploy

GitHub Pages: Settings → Pages → deploy from branch `main`, folder `/ (root)`.

## Levels

Every level is a river; every wrong branch loops back to the start, so a mistake costs a lap (and a few particles), not the level.

1. **River**: charge picks the branch. Plus at the fork goes to the exit.
2. **Gauntlet**: drains only swallow small particles, so Dense passes over them; but Dense is heavy and cannot take the sharp bend after them.
3. **Tug**: a cargo. Tow it as Minus, shove it into the socket with Plus (the gate is open only while it sits there), go round, leave as Dense.
4. **Spring**: you start too small. The source feeds only Minus; then drains only Dense passes; then a fork only Plus takes.
5. **Magnet**: moving charges curve, Plus clockwise and Minus anticlockwise. Rising into the first basin Plus turns out; falling into the second, Minus does.
6. **Chorus**: the pool is a resonator. Swipe between Plus and Minus on its beat while you drift through (a ring round you closes on the beat); four in a row open the gate.
7. **Halo**: radiation flips the charge of a few particles, which then go their own way until you take on their state (and touch the cloud). It reaches the fork, where only Plus leaves: cross as Minus, or shielded as Dense.
8. **Core**: touch the core and a new state opens while you carry it: **Ion**, heavy and Plus at once. Drains run right into a fork: Plus is eaten, Dense is not steered, Ion is neither. Lose the core and you drop to Dense; it goes back home.

What each state does:

| | Plus | Minus | Dense | Ion (Plus + heavy) |
|---|---|---|---|---|
| field | pushed with it | pushed against it | not pushed | pushed with it, half as hard |
| magnet | curves clockwise | curves anticlockwise | goes straight | curves clockwise, wide |
| cloud | wide (like charges keep apart) | wide | tight, a few heavy particles | a few heavy particles, spread |
| drains (default) | swallowed | swallowed | passes over | passes over |
| pads | Plus pads | Minus pads | Dense pads | Plus and Dense pads |
| mass | light: turns with the water | light | heavy: slow to speed up and to stop, swings wide | heavy |
| resonator | swiping Plus ↔ Minus on the beat rings it | | does not ring it | |
| radiation | a few particles flip to Minus | a few flip to Plus | immune | immune |
| next to | Minus, Dense, Ion | Plus, Dense | Plus, Minus, Ion | Plus, Dense |

A state can be open for a whole level, or only while you carry the body that gives it: a **core** you absorb by touching it (it rides in your cloud; lose it to a drain or let it drift off and the state is gone), or a **cargo** with a state of its own (open while it is near you). The state graph shows such a state as `?` until you hold it.

Growing has a cost: a big swarm changes state more slowly and is carried less tightly, and a big charged cloud sheds strays at its edge (Dense holds it together).

The editor has all of it: Ion as a level state, cores, cargo that grants a state, resonators, radiation, bent streams, fields and magnets (optionally tied to a gate), drains (capacity, what they swallow), sources, cargo, pads (latching, hold, or sockets for cargo) and gates (optionally swinging back on a timer).

## The run

You are a packet in **the Lattice**, a quantum processor, and **the Conductor** talks you through it. Chambers join up: you keep the mass and state you finish with, and the read-out (exit) stays open for stragglers until you tap to go on. Losing lets you try that chamber again with what you came in with. Each chamber starts slowly, so you can look around, and near the read-out the view opens onto the next chamber, joined by a channel you flow down. Particles that get lost and stuck fade away after a few seconds. Some exits lead elsewhere.

- **Calibration**: the eight levels above, with the Conductor.
- **The Circuit**: *Bus* (charged plates on every leg, out at the side), *Throw* (tow a + stone as Minus; it rides ahead of you, and one swipe to Plus throws it into the sink), *Sieve* (downhill: sink bank, sieve, P|P plates, P|M plates in six seconds), *Chute* (sideways, plates swapping on the beat over a sink floor), and somewhere off the line, *Leak*.

New pieces: **charged plates** (walls with a charge: red pushes Plus away, blue pushes Minus away; some swap on a beat), the **sieve** (only small particles pass), and **stones that plug drains** (cargo swallowed by a drain shuts it for good; cargo that floats does not).
