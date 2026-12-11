# Quanta

A physics puzzle prototype: you are a swarm of circles that moves along a small graph of states, in a world where everything obeys the same conservation rules. See [DESIGN.md](DESIGN.md) for the design.

## Play

Open `index.html` in a browser (no build step, no server needed), or serve the folder with GitHub Pages.

| Input | Action |
|---|---|
| WASD / arrows | move |
| 1 2 3 | change to one of the states shown on the buttons (the graph in the corner shows where you can go) |
| Space | eject a particle along your aim (scrolling levels: aim starts straight up) |
| Q / E | rotate the aim left / right (scrolling levels) |
| mouse click / tap | eject toward the pointer |
| Shift (or X) / Z (or Ctrl) | pull the swarm together / let it spread |
| M | relax / challenge (scroll speed) |
| R | restart the level |
| N / Enter | next level after finishing |
| `[` and `]` | previous / next level |

Touch: drag on the left half to move, tap on the right half to eject toward the tap, and use the buttons for state changes. The game is a vertical scroller: the bottom edge sweeps up and removes anything it touches, so keep moving up. A level can be picked with `?level=3` in the URL.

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
