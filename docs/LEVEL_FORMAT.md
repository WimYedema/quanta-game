# Level format: `quanta-grammar/1`

What the editor saves and the game plays. JSON, all lengths in grid units (g); in the game 1g is 20 px. `src/grammar/play.js` reads it for the engine. The sample (`src/grammar/sample.js`) shows the look, `levels/tug.js` a level of the game.

## The levels of the game

`levels/<id>.js` holds one level: `QuantaLevels.add("<id>", { …the JSON… });`. `levels/index.js` lists them by zone, in the order of the run; a level that is not listed is not in the game. Write a file with `G.play.text(id, level)` (the editor does): one element a line, so a change reads well as a diff. `npm run test:levels` checks every file.

```js
{
  "format": "quanta-grammar/1",
  "name": "Composed screen",
  "box": [0, 0, 32.5, 70],          // the area shown in the editor: x0, y0, x1, y1
  "floors": [ { "id": "F1", "walls": [], "flows": [], "items": [] }, … ]   // floors[i + 1] lies below floors[i]
}
```

`play` (optional) is what the game needs to know: `hint`, `states` (`["P", "M", "D"]`, `I` for Ion), `startState`, `startMass`, `needMass` (what must reach the exit), `lines` (what the Conductor says: `{ "t": seconds, "text" }` or `{ "at": "ready", "text" }`), `plan` (a way to win, `[[seconds, "P"], …]`: the tests replay it, so update it when a change makes it fail), `checkpoint`, `hidden` (only reached through an exit that names it).

A floor may have `"plain": true`: walls end square and the rules of the look are not checked. The levels that came from the proof of concept have it.

## Walls

```js
{ "id": "a-out", "pts": [[0, 4], [28, 4], [28, 35]], "weight": "heavy", "side": -1,
  "corners": [ { "R": 4, "face": "S", "back": "R" } ], "chamber": "C1" }
```

- `pts`: the face line, on the half grid, segments at 0°, 45° or 90°.
- `weight`: `razor` | `thin` | `std` | `heavy` (0.1, ⅓, 1, 2 g), or a number (g).
- `charge` (optional): `P` or `M`, the wall pushes that charge away; `flips`: it changes over every so many seconds. A `mass` may have both too.
- `side`: where the back goes, `1` = right of the direction of travel, `-1` = left (y points down).
- `corners`: one per interior point. `R` radius (2, 4, 8). `face` and `back`: `R` round, `S` slant, `C` cove; they must differ.
- `joinStart`, `joinEnd` (optional): the corner (`R`, `face`, `back`) where this end meets the end of another wall. Connections themselves are not stored: walls are connected when their points touch (an end on an end, or on another wall's side).
- `chamber` (optional): walls with the same group close one chamber; widths up to 12g are allowed between them.

## Flows

```js
{ "id": "door", "colour": "M", "side": -1, "pts": [[0, 2.67], [13, 2.67], [13, 10.33]],
  "widths": [1, 2], "corners": [ { "R": 2, "inner": "R", "outer": "S" } ],
  "conduit": ["outer", "none"], "period": 12, "dead": false }
```

- `colour`: `P` | `M` | `A` (alternating; `period` = block length in g).
- `pts`: the inner edge; the band lies `widths[i]` away on `side`. Widths ½, 1, 2; one step at every 90° bend.
- `corners`: `inner` / `outer` edge treatments, which must differ.
- `conduit`, per segment: `both` | `outer` | `inner` | `none` (open: the flow acts here, e.g. a membrane).
- `dead`: drawn as an outline (a stopped flow).

## Currents

`floors[].currents`: the water that carries the swarm.

```js
{ "id": "current-1", "pts": [[16, 119.5], [16, 72]], "width": 10, "speed": 8, "round": 7,
  "for": "light", "other": 0.4, "gate": "a", "when": "closed" }
```

- `pts`: the centre line, at any angle; `round`: how wide the bends are. `width` in g, `speed` in g per second.
- `for` (optional): `light` or `heavy` particles prefer it at a fork; `other`: how strongly it still carries the rest (0–1).
- `gate`, `when` (optional): runs only while that gate is `closed` or `open`.

## Zones

Items of type `zone`: a rectangle (`x`, `y`, `w`, `h`) that does something in the game. `as` says what: `field`, `current` (a push), `magnet`, `radiation`, `drain`, `source`, `switch`, `gate`, `resonator`, `membrane`, `exit`. Their other fields are those of `ITEMS` in `src/builder.js`, left out where they have the default; a gate has `gate` (its letter), a switch or resonator `moves` (the gate it moves), a membrane `filter`.

## Items

Every item has `id`, `type`, and (except `mass`) `x`, `y`.

| type | fields |
|---|---|
| `start` | the swarm's start |
| `end` | the level's end, for testing: the editor checks that `start` can reach it, and it is the exit if the level has no `exit` zone. Not part of the visual grammar; one per level |
| `mass` | `pts`: a black polygon |
| `pipe` | `d`: 2 or 4 |
| `drain`, `source` | `d`: 3 or 4, `colour` |
| `via` | `to`: floor id, `hidden`: unmarked (an escape) |
| `grate` | `dir`: `h` or `v`, `len`, `depth` (the wall weight), `lean`: 1 drain / -1 source, `colour`; (x, y) is its start on the wall's back |
| `observer` | `dir` (degrees, 90 = down), `sweep` (degrees), `reach` |
| `emitter` | the third's radiation |
| `checkpoint` | `d`: 12, `entries`: list of angles (degrees) where the ring opens |
| `stone` | — |
| `cargo` | `charge`: `P` or `M`; for the game also `q`, `m`, `r`, `floats`, `sail`, `chargeable`, `tag`, `grants` |
| `core` | `grants`: the state it opens |
| `text` | `text`, `size`, `colour`: `X` graffiti, `P`, `M`, `T` (the third) |
