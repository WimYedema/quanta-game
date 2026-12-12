# Quanta

A physics puzzle prototype: you are a swarm of charged circles. You cannot steer. Fields push charged particles, momentum carries you, and the one decision is which state to be in. See [DESIGN.md](DESIGN.md).

## Play

Open `index.html` in a browser (no build step, no server needed), or serve the folder with GitHub Pages.

| Input | Action |
|---|---|
| swipe on the screen | change state. The graph in the corner is a cross: swipe the way the arrow points (up = Plus, left = Minus, down = Dense) |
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

1. **Sluice**: you are in a stream; a pad reverses it so it carries you through the gate.
2. **Fork**: the river splits; charge decides the branch.
3. **Sort**: a Minus-only door, then lanes that sort by weight.
4. **Delta**: everything at once: door, charge fork, pad and sluice, weight lanes.
5. **Tug**: a cargo. Tow it out of its bay as Minus, shove it into the socket with Plus (the gate is open only while it sits there), go round the loop and leave as Dense. All bent streams.

The editor has gates (optionally swinging back after a few seconds), switch pads (latching or hold-while-occupied; a pad can flip two gates, or be a socket that wants a cargo), bent streams (`bends through` points with rounded corners), cargo, drains with a capacity, and fields that come and go with a gate.
