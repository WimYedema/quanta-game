# Quanta

A physics puzzle prototype: you are a swarm of charged circles. You cannot steer. Fields push charged particles, momentum carries you, and the one decision is which state to be in. See [DESIGN.md](DESIGN.md).

## Play

Open `index.html` in a browser (no build step, no server needed), or serve the folder with GitHub Pages.

| Input | Action |
|---|---|
| swipe on the screen | change state. The graph in the corner is a cross: swipe the way the arrow points (up = Plus, left = Minus, down = Dense) |
| M | sound on / off (every state is a note; resonators keep time) |
| hold the pointer / Shift | slow time while you decide. Dotted lines preview where each option takes you |
| W A S D | the same state changes from the keyboard (the key sits on each arrow of the graph) |
| H | show the level hint again |
| buttons (bottom right) | the same, for a mouse or a touch screen |
| R | restart |
| N / Enter | play again after finishing |
| `[` and `]` | previous / next level (custom levels follow the built-in one) |

Plus follows a field's red arrows, Minus goes against them (blue arrows), Dense is not pushed and is heavy, so it brakes hard. There is no Neutral: you are always one of the three, so you always have to choose. Changing state takes a moment (the swarm converts particle by particle) and there is a short cool-down between changes.  The three states are connected in a triangle; Plus is up, Minus down, Dense left.

## Level editor

Open `editor.html`. Drag walls, gaps, fields and the exit directly on the preview; the faint cloud at the pointer is your swarm to scale. **Can it be beaten?** runs a solver on the real simulation and tells you one way through. **Play** opens the level (custom levels start after the built-in ones); **Esc** in the game returns to the editor. Levels are stored in this browser, and "Show this level as text" / "Import" lets you back one up or share it.

## Develop

```
npm test        # conservation laws, rules, coast mechanics, the level (bots and a solver), the editor's compiler
```

- `src/sim.js` — rules and physics, no DOM (runs in Node for the tests)
- `src/levels.js` — the level (built from the helpers in `src/builder.js`)
- `src/builder.js` — walls, doors, fields and `compile(spec)` for editor levels
- `src/solver.js` — beam search over state changes, with a walking-distance heuristic
- `src/game.js` — input, camera, rendering; `src/editor.js` + `editor.html` — the editor
- `tests/test_sim.js` — headless tests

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
