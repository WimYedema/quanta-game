# Quanta: working notes for Claude

A browser game (no build step, plain JS, no dependencies) moving from a proof of concept to its next stage. Read before changing things:

- **Direction:** `docs/IDEAS.md` (the game), `docs/VISUAL_GRAMMAR.md` (the look, as rules), `docs/ENGINE.md` (what the engine needs next, in order), `docs/LEVEL_FORMAT.md` (the editor's JSON).
- **The game** (`index.html`, `src/sim.js`, `src/game.js`, `src/run.js`, `src/builder.js`, `src/solver.js`) grew out of a proof of concept; the untouched PoC, with its old editor, is on the `legacy-poc` branch. `DESIGN.md` describes the PoC.
- **Levels** are files in `levels/` (format: `docs/LEVEL_FORMAT.md`), read by `src/grammar/play.js`. Change one with the editor, or by hand and then `npm run test:levels`.
- **The visual grammar** lives in `src/grammar/` and is the source of truth for the look: `geometry.js` (shapes, grid units), `render.js` (SVG), `rules.js` (the checker), `edit.js` (editing operations, no DOM), `route.js` (Start → End check), `sample.js` (a full level), `editor.js` (drawing), `editor_game.js` (levels, zones, currents, proposing) + `editor.html`. Every file is a browser script that also loads in node (`window.QuantaGrammar` / `module.exports`).

## Commands

```
npm run test:grammar   # fast; run after any change in src/grammar
npm run test:levels    # fast; run after any change in levels/ or src/grammar/play.js
npm test               # everything; the simulation tests take a few minutes (bots, a solver)
npm run render         # sample level → /tmp/quanta-level.svg and .png, plus the rule findings; pass a .json level to render that
npm run smoke          # editor.html in headless Chrome (Python Playwright): loads, draws, places, drags, connects; screenshots /tmp/editor-*.png
npm run specimen       # rebuild docs/specimen/*.html from docs/specimen/gen/*.js
```

Look at what you changed: `npm run render` and Read the PNG for geometry; `npm run smoke` and Read the screenshots for the editor. `rsvg-convert` is available for SVG → PNG.

## Conventions

- **Version:** `src/version.js`; `index.html` and `editor.html` load every script with `?v=<version>`. Bump it (and the `?v=`) with every change that ships; `tests/test_sim.js` checks the tags match.
- **Units:** the grammar works in grid units (g). Constants are in `geometry.js` (`G.C`): gap ⅓g, conduit wall ⅓g, radii 2/4/8g, flow widths ½/1/2g, channels 3–8g, chambers ≤ 12g.
- **A new rule** goes in `rules.js` with a case in `tests/test_grammar.js`, and a line in `docs/VISUAL_GRAMMAR.md` marked (checked). Keep `sample.js` free of findings (a test checks it).
- **Colours** have one owner each (see the table in VISUAL_GRAMMAR.md). Don't introduce glows, gradients or new colours.
- **The specimen generators** (`docs/specimen/gen`) are design sheets, not game code; they draw in px at g = 12 and duplicate some geometry. When the grammar changes, update the rule sheet first, then the generator, then `npm run specimen`.
- Keep the README's key table and file list in step with the code.
