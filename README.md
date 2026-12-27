# Quanta

You are a swarm of charges. You cannot steer. You can only choose which side you are on: Plus or Minus. Charge pulls its opposite and pushes its own; what touches its opposite is taken.

## Play

It is on GitHub Pages; on your own computer run `npm start` and open the address it gives (the levels are files, so the game needs a web server).

| Input | Action |
|---|---|
| tap, click, Space or Enter | change sides (and begin, or go again) |
| ↑ / ↓ (W / S) | become Plus / Minus |
| R, M, Esc | start again, sound on or off, back to the title |
| D | developer mode (or `?dev=1`): see the pull of the charges, change decay, strength and pulses while you play; your values stay when you close it |

`?level=<id>` opens a level.

## Make a level

Open `editor.html`. You see the whole world and can change anything in it. A level is a view on that world: a frame, a chamber to start from and one to reach. The tabs at the top choose what you have in hand: a level, or the **World** itself. A frame drags by its sides; a click on open ground in another frame takes you to that level (in the World: a double-click). A chamber shows all its exits; those that a level does not go through are shut. When a change comes near another level, the panel says whether that one still wins as easily. **+ level** begins a new one at the last stop. **Play** plays the level in hand, **Propose change** checks the levels you changed, saves the world and takes you to the page on GitHub to drop it on. With nothing selected the panel has the level's settings: what you start as, the voices, the camera, and a way to win, which it can try or look for. **Current** draws what carries the swarm, **Slogan** puts a large word in a banner on the ground, and a selected chamber has a button for the black ground round it.

A long route, step by step: choose **World**, draw the walls of a tunnel and a **Current** through its middle, as long as you like. Put checkpoints on it with **Check**: each cuts the tunnel there, with an exit on each side. The panel lists the stretches between them; click one and press *Make it a level* for a frame, a start, an end and a time window, then change those as you like. A checkpoint put in the middle of a level makes two levels of it. A second current drawn out of a chamber opens an exit there: another route.

Walls are drawn on the grid at 0°, 45° and 90°; drag a part to move it, a round end to make it longer, the cross handle to move all of it. Double-click a part to add a point. Walls connect: ends snap to other walls and to checkpoint openings, stay connected, and share a corner. Flows are bands of charge in a conduit; one that is open (**Conduit: open**) acts on the swarm, through walls too. The rules of the look are checked on every change, and the panel says whether Start can reach End.

| Key | Tool |
|---|---|
| V / H | select / pan (or two-finger slide, Space-drag, middle-drag); pinch or Ctrl+wheel zooms |
| W / F / M | wall / flow / mass: click points, Enter or double-click finishes, Esc cancels, Backspace removes the last point; a flow snaps to a ⅓g gap from the wall or grate beside it and its end to a grate's end (hold Alt not to) |
| P D S I G | pipe, drain, source, via, grate |
| O E K | observer, the third's emitter, checkpoint |
| T A R B N | stone, cargo, core, start, end (the exit) |
| X U | text in the script, a halftone poster |
| Shift-drag / Alt-drag | move a whole wall or flow / no snapping, and connected walls stay behind |
| ? | help on the current tool (also the **Help** button) |
| Delete, Ctrl-Z | delete the picked point or the selection, undo |

## Develop

Plain JavaScript, no build step, no dependencies. `npm run check` runs the tests your changes need (GitHub runs them all on a pull request), `npm run render` draws a level to a picture.

- `levels/world.json`: one world, and the levels as views on it, in their order ([format](docs/LEVEL_FORMAT.md))
- `src/engine/`: the rules of play, without drawing ([what it plays](docs/ENGINE.md))
- `src/grammar/`: how it looks, and the editor ([the rules of the look](docs/VISUAL_GRAMMAR.md), [specimen sheet](docs/specimen/specimen.html), [one composed screen](docs/specimen/composed.html), [the script](docs/specimen/voices.html))
- `src/game.js`, `src/audio.js`: the game on screen, its sound
- [Where the game is heading](docs/IDEAS.md). `CLAUDE.md` and `.claude/skills/`: how Claude works on this

The proof of concept this grew out of is on the branch `legacy-poc`.
