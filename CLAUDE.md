# Quanta: working notes for Claude

A browser game and its level editor. Plain JS, no build step, no dependencies. Every file in `src/` is a browser script that also loads in node. Wim is the customer: he uses the editor and decides about the game; Claude owns the code.

## Where things are

Read the row for your task, not the whole repository. `npm run outline -- <file> [word]` lists a file's functions with line numbers; read only the part you need (the big files are 10–15k tokens each).

| Task | Read | Check |
|---|---|---|
| A request with more than one part, a new element, a refactoring | skill `architect` first | |
| How anything looks | skill `visual-design`; `docs/VISUAL_GRAMMAR.md` | |
| A level | skill `change-level`; `docs/LEVEL_FORMAT.md` | `engine` |
| Drawing walls, flows, items | `src/grammar/geometry.js`, `render.js`; the script: `script.js`; a rule: `rules.js` | `grammar`, `npm run render` |
| How it plays | `src/engine/sim.js` (the rules, its constants on top), `world.js` (a level → solids, charges) | `engine` |
| The game on screen: input, camera, words | `src/game.js`; sound: `audio.js` | `smoke` |
| How the forces look, tuning them while playing | `src/dev.js` (developer mode, key D); Wim sends its copied values | `smoke` |
| Editor: drawing, dragging, snapping | `src/grammar/edit.js` (operations, no DOM), `editor.js` | `grammar smoke` |
| Editor: the world and its levels, frames, replaying the levels a change reaches | `src/grammar/editor_world.js`, `src/levels.js` | `engine smoke` |
| Editor: settings, winning, proposing | `src/grammar/editor_game.js` | `smoke` |
| The world file; a level as a view on it, its gates, putting it back | `src/levels.js`, `docs/LEVEL_FORMAT.md` | `engine` |
| Does Start reach End; is a level winnable | `src/grammar/route.js`; `src/engine/solver.js` | `grammar`; `engine` |
| What comes next | `docs/IDEAS.md` (the game), `docs/ENGINE.md` (the engine) | |

## Commands

```
npm run check             # the suites your changes need, quiet: a line each, and only the failures
npm run check -- engine   # these ones (grammar, engine: seconds · smoke: 40 s, its parts side by side)
npm run render            # a level → /tmp/quanta-level.png and its findings (add a level's id, `world` for all of it, or a .json level; without: the sample)
npm start                 # the game and the editor on localhost:8000
npm run bump -- 0.13.0    # the version, everywhere it is written
```

`npm run smoke` (parts: editor, world, route, game) leaves screenshots in `/tmp/editor-*.png`: look at the one that shows your change.

## Keep the work cheap

- Use the search tool (ripgrep), not `grep -r`: `.ignore` keeps it out of the generated pages, which are most of the text here. Never print `docs/specimen/*.html`.
- Do the work in one session. A subagent starts cold and reads everything again, so use one only for work that is separate and large, or for a fresh look at a risky change (agent `reviewer`). Give it the files and the question, and ask for a short answer.
- While working run the fast suites; run the slow ones once, before the pull request.
- One subject per pull request. If this page would have saved you a search, add the line; if a line is stale, take it out. Keep it under 80 lines.

## Rules

- **Units:** grid units (g) and seconds everywhere; only `game.js` and `editor.js` know pixels. Constants: `G.C` in `geometry.js`, `S.C` in `sim.js`.
- **A new rule of the look** goes in `rules.js` with a case in `tests/test_grammar.js` and a line in `docs/VISUAL_GRAMMAR.md` marked (checked). `sample.js` stays free of findings.
- **Colours** have one owner each (table in VISUAL_GRAMMAR.md). No glows, no gradients, no new colours in the grammar.
- **Editing operations** go in `edit.js`, without the DOM, with a test; the editor only calls them.
- **The specimen** (`docs/specimen/gen`) is a design sheet, not game code: change the rules first, then the generator, then `npm run specimen`.
- **Physics decides:** the swarm's behaviour follows only from the charge, mass and walls around it. No code for a situation in `src/engine/`; tune the level or a constant (`docs/ENGINE.md`). Changing a rule of play: describe it to Wim first.
- **What the grammar left out** (zones, magnets, switches, streams …) stays out: see the end of VISUAL_GRAMMAR.md.
- **Shipping:** skill `ship`.
- The proof of concept is frozen on the branch `legacy-poc`; nothing here depends on it.
