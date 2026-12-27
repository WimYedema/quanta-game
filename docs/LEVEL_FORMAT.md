# The world and its levels

JSON; lengths in grid units (g), y down. There is one world, `levels/world.json` (`quanta-world/2`), with everything in it: walls, flows, currents, words, black ground, checkpoints. Nothing belongs to a level. A level is a view on the world: `src/levels.js` makes it, and the game, the rules and the editor get a level of their own (`quanta-grammar/1`, below). `npm run check -- engine` checks the world and every level in it.

```js
{
  "format": "quanta-world/2",
  "levels": [                         // in the order of play
    { "id": "slant", "name": "Slant",
      "box": [0, -240, 71, -99.333333],                // its frame: x0, y0, x1, y1. The paper of the world is the frames of all levels together
      "from": { "stop": "stop-1", "way": 270 },        // the checkpoint it begins in, and the exit it leaves by; or a place: { "x": 16, "y": -10 }
      "to": { "stop": "stop-2", "way": 135 },          // the checkpoint it ends in, and the exit it arrives by
      "play": { … } }                                  // as below
  ],
  "floors": [ { "id": "F1", "walls": [], "flows": [], "currents": [], "items": [] }, … ]   // floors[i + 1] lies below floors[i]
}
```

- **What you see acts on you:** every flow of the world acts in every level, as far as its charge reaches. Where two tunnels cross a flow, it is open in both.
- **Exits and gates:** a checkpoint lists all its exits (`entries`). In a level only the ones it goes through are open, the others are shut gates. Several levels, or several routes, can use one checkpoint.
- `back` (optional): earlier stops that a tunnel of this level leads back to, `[{ "stop": "stop-1", "way": 180 }]`, also the one it began in. That gate opens once the swarm has left the chamber. Give each such tunnel a current that ends in that chamber: that is how the game knows where it leads. Who comes back there starts again on the next bar, with a new window (`play.window`).
- **One clock:** it runs on from level to level, and each begins on a bar. A pulse in it lasts a whole number of bars (36g at 16 g/s), so a level plays the same whenever you get there.
- Black ground keeps out of the tunnels, flows do not run through each other, and through a tunnel only where they are open (all checked). Every element has a name (`id`) of its own in the whole world.
- The editor edits the world as one level sees it (`Q.levels.view`: with a `start` and an `end`, and with `shut` and `back` on every checkpoint); after every change it goes back (`Q.levels.put`). With no level in hand it is the same without those (`view(world, null)`). `Q.levels.stretches` finds what lies between the chambers (a current from one place to another; a branch is none), `make` makes a level of one, and `cut` divides the levels whose tunnel got a chamber (`E.cutTunnel` in `edit.js` cuts the walls and the current). A change reaches the levels it lies near (28g round their frames), and the editor replays those: as they are, and with each change of sides 0.2 s early and late.
- What you change stays in your browser. When the game's world has changed since, the two are put together (`Q.levels.merge`); where both changed the same element, yours stays. A world of version 0.27 or before (`quanta-world/1`) is read as one of these.

# One level: `quanta-grammar/1`

What the editor works on and the game plays.

```js
{
  "format": "quanta-grammar/1",
  "name": "Composed screen",
  "box": [0, 0, 32.5, 70],          // its frame: x0, y0, x1, y1. One from the world has `sheets` as well, the frames of all levels
  "floors": [ { "id": "F1", "walls": [], "flows": [], "items": [] }, … ]   // floors[i + 1] lies below floors[i]
}
```

`play` is what the game needs to know:

- `startState` (`M` or `P`), `startMass` (particles), `needMass` (how many must reach the exit).
- `window` (optional): the time for the way from start to stop, in bars (a bar is four beats, 2.25 s). Who falls behind the pace gets emptier and swells, and is lost when too late. The pace comes from the length of the current that ends in the stop, so that current has to run the whole way. Without it there is no hurry. A good clean run needs about a bar less than the window.
- `lines`: the voices. `{ "t": seconds }` or `{ "y": height the swarm passes }`, with `voice` (`P`, `M`, or `T` the third), `script` (syllables, as in a text item) and `text` (what it means).
- `shots`: the camera, `[{ "y": 122, "zoom": 1.3, "x": 12 }, …]` in the order you pass them: how near it is (1: the level fills the width, or 32g of it when it is wider) and which x it looks at (the middle; in a wider level, where the swarm goes) when the swarm is at that height. Between two shots it moves along. Without shots it stays at 1.
- `lost`: what to say when too few are left.
- `plan`: a way to win, `[[seconds, "P"], …]`. The tests replay it on four seeds.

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
- `conduit`, per segment: `both` | `outer` | `inner` | `none` (open: the flow acts here, e.g. a membrane) | `outer-open` | `inner-open` (a wall on that side, and it acts on the other).
- `pulse` (optional): `{ "on": 6, "off": 3 }`, blocks of charge that long with that much between them (the dotted head and tail are drawn in the gap). `speed`: g per second (14), in the direction of `pts`, at 106.67 beats a minute (one beat is 9g at 16 g/s); it goes along with the tempo of the game (`S.C.TEMPO`).
- `dead`: drawn as an outline (a stopped flow).

## Currents

```js
{ "id": "current", "pts": [[16, 125], [16, 60], [58, 18]], "widths": [6], "corners": [ { "R": 8 } ] }
```

`floors[i].currents` (optional): what carries the swarm, whatever its charge. A level without one has still water.

- `pts`: the middle of the tunnel, in the direction it runs, segments at 0°, 45° or 90°. Begin it behind where the swarm lies (a swarm behind its start is not carried) and end it inside the last chamber.
- `widths`: the width of the tunnel, one for all or one per segment. `corners`: `R` 2, 4 or 8 (8 if left out).
- Its lines start at the first point: one there at 0 s, one every 12g, 6g further on every beat. How hard it kicks is the same in every level (`S.C` in `sim.js`).
- `glide` (optional): the speed the kicks bring a slow swarm back to, in g/s (8). What is faster is left alone.
- A level may have several: a particle follows the nearest one it is in. Where the way splits or comes together, let them run along the same line for a while.
- In the editor: the tool Current (C). It does not follow when you move a tunnel's walls: select it and press *To the middle of the tunnel*.

## Items

Every item has `id`, `type`, and (except `mass`) `x`, `y`.

| type | fields |
|---|---|
| `start` | the swarm's start. In a checkpoint: the level goes on from the chamber where the one before ended |
| `end` | the exit. In a checkpoint the whole chamber is the exit. The mark itself is not drawn in the game; one per level |
| `mass` | `pts`: a black polygon |
| `pipe` | `d`: 2 or 4 |
| `drain`, `source` | `d`: 3 or 4, `colour` |
| `via` | `to`: floor id; at the end of a flow it is where the flow comes up or goes down, `hidden`: unmarked (an escape) |
| `grate` | `dir`: `h` or `v`, `len`, `depth` (the wall weight), `lean`: 1 drain / -1 source, `colour`; (x, y) is its start on the wall's back |
| `observer` | `dir` (degrees, 90 = down), `sweep` (degrees), `reach` |
| `emitter` | the third's radiation |
| `checkpoint` | `d`: 12, `entries`: list of angles (degrees) where the ring opens, `shut`: those that are closed in this level, `back`: those that open once the swarm is out (both follow from the world), `entry`: how wide (3; the width of the tunnel), `count`: a circle for each particle round it, filled as they arrive (it needs black ground) |
| `cargo` | `charge`: `P` or `M` |
| `stone`, `core` | — |
| `text` | script: `text` (syllables split by spaces, words by ` · `: `KA RE · SU`), `size`, `colour`: `X` graffiti, `P`, `M`, `T` (the third); `down`: one syllable under the other, `bold`: heavy strokes, `banner`: `colour` | `frame` | `black`, a sheet round it, `caption`: what it says in English, small and in ink under it, `turn`: degrees clockwise round (x, y), 45 in a slanted tunnel |
| `poster` | a halftone picture of a charge: `charge`, `size` |

The engine does not play everything yet: `Quanta.world(level).unplayed` lists what it leaves out.
