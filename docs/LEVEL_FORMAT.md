# Level format: `quanta-grammar/1`

What the editor (`editor.html`) saves and exports. JSON, all lengths in grid units (g). The sample (`src/grammar/sample.js`) is a full example. The game does not read this format yet (see [ENGINE.md](ENGINE.md)).

```js
{
  "format": "quanta-grammar/1",
  "name": "Composed screen",
  "box": [0, 0, 32.5, 70],          // the area shown in the editor: x0, y0, x1, y1
  "floors": [ { "id": "F1", "walls": [], "flows": [], "items": [] }, … ]   // floors[i + 1] lies below floors[i]
}
```

## Walls

```js
{ "id": "a-out", "pts": [[0, 4], [28, 4], [28, 35]], "weight": "heavy", "side": -1,
  "corners": [ { "R": 4, "face": "S", "back": "R" } ], "chamber": "C1" }
```

- `pts`: the face line, on the half grid, segments at 0°, 45° or 90°.
- `weight`: `razor` | `thin` | `std` | `heavy` (0.1, ⅓, 1, 2 g).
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

## Items

Every item has `id`, `type`, and (except `mass`) `x`, `y`.

| type | fields |
|---|---|
| `start` | the swarm's start |
| `end` | the level's end, for testing only: the editor checks that `start` can reach it. Not part of the visual grammar; one per level |
| `mass` | `pts`: a black polygon |
| `pipe` | `d`: 2 or 4 |
| `drain`, `source` | `d`: 3 or 4, `colour` |
| `via` | `to`: floor id, `hidden`: unmarked (an escape) |
| `grate` | `dir`: `h` or `v`, `len`, `depth` (the wall weight), `lean`: 1 drain / -1 source, `colour`; (x, y) is its start on the wall's back |
| `observer` | `dir` (degrees, 90 = down), `sweep` (degrees), `reach` |
| `emitter` | the third's radiation |
| `checkpoint` | `d`: 12, `entries`: list of angles (degrees) where the ring opens |
| `stone`, `core` | — |
| `cargo` | `charge`: `P` or `M` |
| `text` | `text`, `size`, `colour`: `X` graffiti, `P`, `M`, `T` (the third) |
