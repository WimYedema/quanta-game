# Quanta: working notes for Claude

A browser game and its level editor. Plain JS, no build step, no dependencies. Every file in `src/` is a browser script that also loads in node. Wim is the customer: he uses the editor and decides about the game; Claude owns the code.

## Where things are

Read the row for your task, not the whole repository. `npm run outline -- <file> [word]` lists a file's functions with line numbers; read only the part you need (the big files are 15–20k tokens each).

| Task | Read | Check |
|---|---|---|
| A level | skill `change-level`; `docs/LEVEL_FORMAT.md` | `levels sim` |
| Editor: drawing, dragging, snapping | `src/grammar/edit.js` (operations, no DOM), `editor.js` | `grammar smoke` |
| Editor: levels, zones, currents, proposing | `src/grammar/editor_game.js` | `smoke` |
| How walls and flows look | `docs/VISUAL_GRAMMAR.md`, `src/grammar/geometry.js`, `render.js`; a rule: `rules.js` | `grammar`, `npm run render` |
| A level file → the engine | `src/grammar/play.js`, `src/builder.js` (the elements and their fields) | `levels sim` |
| Physics, rules of play | `src/sim.js`; why: `DESIGN.md` (search it, it is long) | `sim` |
| Menu, HUD, drawing the game | `src/game.js` | `smoke` |
| Does Start reach End; is a level winnable | `src/grammar/route.js`; `src/solver.js` | `grammar`; `sim` |
| What comes next | `docs/IDEAS.md` (the game), `docs/ENGINE.md` (the engine) | |

## Commands

```
npm run check               # the suites your changes need, quiet: a line each, and only the failures
npm run check -- sim smoke  # these ones (grammar, levels: 1 s · smoke: 30 s · sim: 2–3 min)
npm run render              # a level → /tmp/quanta-level.png and its findings (add a .json level for another than the sample)
npm run ghosts              # after a level changed: the stored routes (1 min)
npm run bump -- 0.12.0      # the version, everywhere it is written
```

`npm run smoke` leaves screenshots in `/tmp/editor-*.png`: look at the one that shows your change.

## Keep the work cheap

- Use the search tool (ripgrep), not `grep -r`: `.ignore` keeps it out of the generated pages, which are two thirds of the text here. Never print `docs/specimen/*.html` or `src/ghosts.js`.
- Do the work in one session. A subagent starts cold and reads everything again, so use one only for work that is separate and large, or for a fresh look at a risky change (agent `reviewer`). Give it the files and the question, and ask for a short answer.
- While working run the fast suites; run the slow ones once, before the pull request.
- One subject per pull request. If this page would have saved you a search, add the line; if a line is stale, take it out. Keep it under 80 lines.

## Rules

- **Units:** grid units (g) in the grammar and in level files, pixels in the engine (20 to a g). Constants: `G.C` in `geometry.js`.
- **A new rule of the look** goes in `rules.js` with a case in `tests/test_grammar.js` and a line in `docs/VISUAL_GRAMMAR.md` marked (checked). `sample.js` stays free of findings.
- **Colours** have one owner each (table in VISUAL_GRAMMAR.md). No glows, no gradients, no new colours in the grammar.
- **Editing operations** go in `edit.js`, without the DOM, with a test; the editor only calls them.
- **The specimen** (`docs/specimen/gen`) is a design sheet, not game code: change the rules first, then the generator, then `npm run specimen`.
- **Shipping:** skill `ship`.
- The proof of concept is frozen on the branch `legacy-poc`.
