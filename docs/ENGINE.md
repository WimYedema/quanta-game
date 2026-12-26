# The engine

`src/engine/`: `world.js` turns a level into solids and charges; `sim.js` has the rules; `solver.js` looks for a way to win. All in grid units, without drawing. It learns an element of the [visual grammar](VISUAL_GRAMMAR.md) when a level needs it.

## The principle

What happens to the swarm follows from what is around it: charge, mass, walls and the current, under the same few rules everywhere (they are at the top of `sim.js`). There is no code for a situation. A new element adds charge, mass or a wall, or changes one of those; if a level plays badly, change the level, then a constant, never add a case. A test guards this. The swarm and its numbers come from the proof of concept, whose feel is the reference.

Worth knowing when making a level (with the charge Wim tuned, and pulses of 12g on, 42g off, 16 g/s, 2g wide, behind the walls):

- **Its own charge surfs a wave:** there is a place some 20 to 25g ahead of the pulse where push and drag balance, and it is stable. Fall back and the push grows. It swings around that place for half a minute or so before it settles: slippery walls hardly damp it.
- **The opposite charge does not:** behind the pulse the balance is unstable. It catches up with the charge, and beside the charge the pull goes sideways, into the wall. Good for a start from rest or a short pull, not for a long ride.
- From rest, a wave rolls over its own charge. So: be pulled off, then change and surf.
- A swarm that gets faster than the pulses overtakes one, and is then pulled or pushed back by it. Heavier particles do so less.
- What counts from a distance is the charge of the whole pulse: longer pulses need less strength (or a narrower flow).
- A crossing in the path of the same pulse is mostly paper, so the opposite charge can slip through a gap. A crossing that must stop it is a steady flow of its own, with the waves turned away some 9g before it: its own charge still has the speed to get through.

There is no constant for the mass of a particle: twice the mass is half of `CHARGE` and half of `DRAG` (the swarm's hold stays as it is).

Tune in developer mode (key D in the game): decay, strength and reach are constants of the whole game (`S.C`), pulses belong to a level (`pulse`, `speed` of a flow). A gentle decay and a soft close range make one long wave of a pulse; a steep decay lets the nearest wall win.

**Plays now:** walls of any outline with their connections, mass, pipes, checkpoints (as a chamber and an exit), flows in conduits, open charge with or without pulses, the count of what passes a flow, strays, impacts. Two states: Plus and Minus.

**From level to level:** those who arrive go on, from where they lie. A level whose start lies in a checkpoint begins in the last chamber of the level before (`world.from`), on the next bar, and the clock runs on (`sim.began`; plans and the time taken count from there). So make waves that last a whole bar (36g at 16 g/s), or a level plays differently each time; lose, and you start there again with as many as you came with.

Worth knowing for a relay (one colour's waves hand you over to the other's): the waves beyond a crossing push back whoever is not yet in the other colour, so a thin crossing leaves a swarm that does nothing hanging before it. At 2g wide it takes them.

Bends need no charge. Walls are slippery, so a swarm that glides in at 16 g/s comes out of a 45° bend, a square one or a U-turn at some 11 g/s (`KEEP` in `sim.js`); only what hits a wall nearly straight on stops.

**The current** (rule 5) keeps a swarm going: some 10 g/s on a straight and 8 through a square bend, without any charge. It kicks on the beat (`TEMPO`), four times as hard just in front of a line as far away, and turns the swarm about two thirds of the way along a bend: the rest is up to the walls. Wim chose these values in a trial. Both levels can be won with the current alone, only slower, so waves are what makes a run fast. Everything runs on the one tempo; plans are in seconds, so after a change of `TEMPO` they need looking for again.

**The clock** (rule 6) gives a level a window from its start to its stop, in bars. The pace that is in time does the whole current in the window less two beats (`HEAD`). A particle with 1.5 beats to spare (`FULL`) is full, one that is a beat short (`LATE`) is gone on the next beat. A chamber is safe. A tunnel back may only lead to an earlier chamber, never round in a loop: so what is left of the way is always one number, and a swarm that comes back gets a new window on the next bar, in the colour it began in. Split swarms: enough in the stop and nobody still coming wins; those who went back are left behind.

Time the waves for those who come from the level before (they lie some 3g behind the start), not only for a fresh swarm, and at the game's own step: at half the steps the same level can seem to run without a stall.

**Not yet**, roughly in the order the levels will want them:

1. **Dense**, the third state: no charge, so nothing carries or stops it. Needs a way to choose between three (a swipe).
2. **Doors:** grates (drains and sources), and a stop that travels along a flow one grid step per beat; a stone that plugs a drain.
3. **Alternating flows** and one clock for everything that changes.
4. **The record** carried along from level to level (the particles are). Then floors and vias.
5. **Valves, flips, pockets, latches.**
6. **Observers** and being chosen; the record that makes them alert.
7. Razor walls that let fast particles tunnel through, sieves, cargo.
8. **The third:** emitters, rogues. **Ion** and heavy Minus; later molecules.

## The editor next

- Valves (cusps) and flip nodes as items, pockets.
- Multi-select, copy/paste. Flows that follow when the wall beside them moves.
