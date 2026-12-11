# Quanta

A physics puzzle prototype: you are a swarm of circles that moves along a small graph of states, in a world where everything obeys the same conservation rules. See [DESIGN.md](DESIGN.md) for the design.

## Play

Open `index.html` in a browser (no build step, no server needed), or serve the folder with GitHub Pages.

| Input | Action |
|---|---|
| Left / Right arrows | steer (in the scrolling levels the swarm is carried forward automatically) |
| Up / Down arrows | scrolling levels: pull the swarm together / let it spread. Free-roam level: move up / down |
| W A S D | change state; the key sits on each arrow of the state graph in the corner (the graph is a cross, so the direction of the arrow is the key) |
| Space | eject a particle along your aim (aim starts straight up) |
| Q / E | rotate the aim left / right (scrolling levels) |
| mouse click / tap | eject toward the pointer |
| Shift / Z | free-roam level: pull / spread |
| M | relax / challenge (scroll speed) |
| R | restart the level |
| N / Enter | next level after finishing |
| `[` and `]` | previous / next level |

Touch: drag on the left half (left / right steers, up / down pulls and spreads), tap on the right half to eject toward the tap, and use the buttons for state changes. The game is a vertical scroller: the bottom edge sweeps up and removes anything it touches, so do not get stuck against a wall. A level can be picked with `?level=3` in the URL.

## Develop

```
npm test        # conservation laws, interaction rules, scripted bots
```

- `src/sim.js` — rules and physics, no DOM (runs in Node for the tests)
- `src/levels.js` — level data (membranes, force fields and freezing levels are described at the top of the file)
- `src/game.js` — input, camera, rendering
- `tests/test_sim.js` — headless tests

## Deploy

GitHub Pages: Settings → Pages → deploy from branch `main`, folder `/ (root)`.

## Level editor

Open `editor.html` (next to `index.html`). Pick items from the list (wall rows with gaps, sieves, moving gaps, ice, furnace/cold/force zones, turrets, drifters, motes), edit their properties in the sidebar and click or drag on the preview to place them. **Play** opens the level in the game; custom levels follow the built-in ones (`?level=12` and up). Levels are stored in this browser; use *Show this level as text* / *Import* to back up or share one.
