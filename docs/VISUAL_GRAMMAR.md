# Visual grammar

The rules every screen of Quanta is drawn by. The specimen sheet ([specimen/specimen.html](specimen/specimen.html)) shows each rule as allowed and forbidden cells; [specimen/composed.html](specimen/composed.html) is one phone screen built only from these parts. The editor checks the rules marked **(checked)** as you build (`src/grammar/rules.js`, tests in `tests/test_grammar.js`).

Style: print, not glow. Flat ink on paper, two charge colours, information overload kept to the paper layer. References: The Designers Republic, a little art deco, a 1984 mood.

## Units and colour

- **g** is the grid unit. Everything sits on the grid: wall points on the half grid **(checked)**, elements on the half grid.
- Colours, each with one owner:

| Colour | Hex | Belongs to |
|---|---|---|
| Ink | `#16130F` | walls, mass, the current's scanlines, the frame |
| Paper | `#EEE5D3` | open ground, channel floors, every gap |
| Blue | `#1F4FD8` | Plus: particles, flows, shells, propaganda |
| Orange | `#E2571E` | Minus: the same |
| Grey | `#5B544C` | mass without charge: Dense, nuclei, stones, cargo |
| Yellow | `#C4A600` | the hidden third: radiation, rogues, a radioactive nucleus |
| Violet | `#7B2D9B` | the system: observers' rays, being watched, being taken |

## Walls

- **The wall is the building element.** A wall is a polyline: its face on the line, its back a weight away on one side. Channels are the space between walls.
- **Weights:** razor (hairline, ≤ 4g long **(checked)**), thin ⅓g (a conduit's skin only), standard 1g, heavy 2g.
- **Directions:** 0°, 45° and 90° only **(checked)**. **Turns:** 45° or 90° **(checked)**.
- **Corners: face and back differ.** At every corner the face and the back get different treatments **(checked)**: round (centred inside the turn), 45° slant, or cove (a quarter circle the wrong way, centred on the corner). Round face + slanted back is the default; the black mass gathers between them.
- **Connections:** walls that touch without being one wall are finished like corners. Two ends that meet at 45° or 90° (backs on the same side) share one corner: face and back differ. A wall ending on another's side gets one round and one slanted inside corner. In line with another weight, the back steps by a slant. With little room the corner gets smaller. Backs on opposite sides cannot share a corner: turn one of them round.
- **Radii:** 2g, 4g, 8g **(checked)**. A round that would collapse becomes a slant: never a square corner **(checked)**. Square corners exist only in the frame.
- **Thickness changes:** one side stays aligned; the other steps by a 45° slant or a quarter circle (out or in). Never a square step, never both sides moving.
- **Black mass** fills where walls come close; it is never decoration-free space and carries the ledger texture.

## Channels and chambers

- A **channel** is 3g to 8g wide **(checked)**. Under 3g is not a channel; 8–12g only as a closed chamber **(checked)**.
- A **chamber** is closed by walls, up to 12g across **(checked)**. Over 12g a room stops reading as a room.
- **Halls** are 8g: room for both flows; the camera pulls back there.
- **Checkpoints** are round chambers, Ø 12g, entered at the tunnel's own width (no funnel: tunnel and circle make a keyhole), blind: no rays, no ribbons, plain paper (the grid stops), the third's writing on the wall.
- **From level to level:** a checkpoint is the end of one level and the start of the next, and the world round it is one picture: what you see of the next level is really there. No frame, no cut.
- **Gates:** every exit of a checkpoint shows, and is shut unless the level goes through it: two ink halves that slide out of the sides of the opening, a hairline of paper between them (`G.render.gate`). A moment after the last arrival, on a bar and without a panel, the way you came slides shut and the way ahead slides open. A way back into a chamber opens once the swarm has left it.
- **Pipes** stand in channels and chambers: black circles Ø 2g or 4g with a paper ring; never touching a wall **(checked)**.

## Flows (charge)

- A flow is a **solid band** of one colour (or alternating) along a wall's back, ½g, 1g or 2g wide **(checked)**.
- **A flow keeps a ⅓g gap** from the walls and grates beside it, never less **(checked)**; the editor snaps a straight stretch to it, and its end flush with a grate's end.
- **Conduit:** a gap (⅓g) and a thin wall (⅓g) on each side. Against a main wall the main wall is the inner side. Where a flow leaves the tunnel it gets walls on both sides. **Open only where it acts on you**: membranes, valve points, grates, linings. A flow that acts through the wall beside it (as along the first tunnel) still has its outer wall: it is open on one side. The skin's near side follows the flow's edge a gap away; at a bend its far side gets the other treatment, round against slanted, as on every wall, so the black gathers in the corner. Beside an open stretch it wraps the bend and stops where the open straight begins; where the flow crosses a main wall into a tunnel (usually right after a bend), the skin runs on through the wall and ends flush with its inner face, so the flow is open inside. Where a walled flow ends, the skin closes round the band's end a gap away (an end cap), spanning only the walled sides; beside a wall the cap runs into it, so the conduit is sealed. On an open side the cap stops at the band's edge, unless a wall or grate lies a gap beyond it (a flow open toward a grate): then it runs on across the gap into it.
- **Bends follow the same rule as walls:** the two edges of a flow get different treatments **(checked)**.
- **Source and sink:** every flow comes from somewhere and goes somewhere **(checked)**: over the edge of the picture, up from and down to another floor through a via (no floor name beside it there), or from a source to a drain or grate of its colour. It turns away from the wall to get there, a width step narrower, so the via stands clear.
- **Width changes only at bends:** one step at every 90° bend **(checked: no change is forbidden, skipping a step is forbidden)**; optional at 45°. Default: the outside of a bend widens, the inside narrows; a U-turn widens into the turn and narrows out of it.
- **Alternating flows:** long blocks of blue and orange; every change is a thin dark tick with a paper gap either side, square across the band; blocks follow the band round its bends. Two or three ticks on screen at most.
- **Pulsed flow:** blocks of one charge that fill the band and empty it again, in the direction the flow was drawn. Where there is no charge it is a dead flow, its outline: a conduit is never empty. Pulses are at least 3g long, gaps at least 1g **(checked)**.
- **Head and tail of a pulse:** halftone in the flow's colour. The dots stay in place, ½g apart along the band and across it, and only change size: they grow until the charge reaches them, and shrink once it has passed. The head is 3g long on a 2g band and 2g on a 1g band, the tail twice that, so a still picture shows the direction; between two pulses with little room both are shorter. The edge of the solid band is always a row of whole dots. A ½g band has a semicircle for a head and a flat tail. Only the solid band is charge: the dots neither pull nor take.
- **Holes:** a steady flow shows that it moves with paper dots, on the same places as a pulse's dots. They stay in place, and open and close as a wave comes by: over 2g at its front, over 7g behind it. A wave keeps to one row beside the middle, on a 2g band sometimes with a fainter row outside it; about one wave every 30g. A hole is at most 0.4g across, so holes never merge. It may sit on the band's edge, cut off to a semicircle at most (on a ½g band all do). The waves travel at 6 g/s in every steady flow: at a pulse's speed the holes would flicker. Alternating and dead flows have none. A hole is only drawing: the charge is as strong there.
- **Dead flow:** a stopped flow keeps its shape as an outline in its colour. Nothing vanishes without trace.
- Flows are never particle lattices (tried, rejected: weaker doors, lost cusps). Holes and a pulse's dotted head and tail are no lattice: short, sparse, and inside the conduit.

## Where flows act

- **One law:** open charge pulls the opposite charge and pushes its own, less with distance, through walls too; what touches the opposite charge is taken. Lining, crossing and the rest below are shapes that make use of that law, not rules of their own.
- **Lining:** the flow crosses its wall at 45° and lines the face for a stretch. Pulsed, it carries the opposite charge along, and takes what touches it.
- **Behind the wall:** an open flow along a wall's back works through the wall: it carries, and cannot be touched. The gentle form of a lining.
- **Both faces lined in one colour:** the stretch abhors that state.
- **Membrane (a crossing):** takes the opposite charge, turns its own charge back unless it comes fast enough or between two pulses. The flow crosses the channel and does not carry on along its own wall: it turns back or runs on along the other wall. Its own colour is pushed back; everything else passes. Crosses at 90° or 45°.
- **Grate:** a stretch of wall turned into 45° teeth. The lean says the direction: teeth lean the way particles travel. Into the wall = drain; out of the wall = source (particles hang in the grate; hit it and they come loose). Straight stretches only, one lean per grate. A grate joins the flow of its colour that runs along the wall's back: its colour fills the wall and the gap, so band and grate touch. The band covers the grate's whole length (a drain takes the band to its end).
- **Valve (the transistor):** the band dips toward the channel on two arcs that meet in a sharp point at the face, like the middle of a 3. The one sanctioned exception to the bend rules. Its reach is a dashed arc on the floor; a swarm of the band's colour inside it pinches the flow, the arc goes solid, and the stop travels downstream one grid step per beat.
- **Flip:** a flow that forks; it runs one branch at a time and jumps branch when pinched. Preferably the fork happens inside the channel at a node (a pipe) with a pocket.
- **Pocket (capture):** a cove in a wall face that holds particles for a few beats. Its arc is the timer: one segment goes out per beat.
- **Latch:** a pocket at a valve's point: caught particles keep the valve pinched until the timer runs out. **Razor latch:** a sealed pocket behind a razor skin; particles that slam in can never leave: permanent (∞).
- **Doors** are made of flows: source → band → membrane → drain. Plug the drain with a stone and the flow stops; the membrane goes dead.
- **Reach arcs** are one language for anything that reacts to you: dashed = waiting, solid = triggered, segmented = held for a while, solid with ∞ = permanent.
- At most **three elements on one anchor point** **(checked)**.

## The current

- The current (what carries the swarm) is drawn as **scanlines**: one thin straight ink line across the tunnel, stopping short of both walls. On every beat it starts quickly, stops a little softer and waits for the next: the current kicks, hardest just in front of a line, like waves on a shore. A chamber has none. Two or three on screen at most. The line of a current keeps clear of walls and mass **(checked)**. A scanline may carry a count (beats to the next tick, sweep, door) — only real counts.
- Speed is how fast the lines travel, never how they look. Still water has no line.
- Rejected: barcodes of curved lines, moiré, ribbons (too busy).

## The swarm and things

- **Behind time** (levels with a window): a hole opens in the disc and it swells, to 1.8 times its size, more the later it is; catching up or reaching a chamber fills it again. Only then: who is in time is a plain full disc. Too late, on the beat, it goes **nova**: eight short strokes in its colour fly a little way out and are gone in 0.4 s. Strokes, because rings are radiation.
- **Size is mass, colour is charge.** Plus and Minus: filled ½g discs. Dense: a 1g grey nucleus. **Ion:** the nucleus, a gap, a charge shell; shells stack for higher charge (Ion ++). A heavy Minus has an orange shell.
- **Changing state:** print misregistration — the old colour offset behind the new, sliding into register.
- **Reach:** the swarm's own dashed circle; outside it a particle is a stray. **Fading:** a stray wears away like print (disc, ring, hairline, gone), never a soft fade.
- **Energy** (if it returns) is vibration, not a mark.
- **Rogue:** flipped by the third; the third's dashed yellow ring. **Seen:** a small violet registration cross.
- **Molecules:** two heavy particles with opposite shells share one shell (stadium shape); a third nucleus can be either charge and tips the whole. Like never binds. Too big for sieves and pockets; radiation breaks bonds.
- **Things are bigger and rimless:** stone plain grey; cargo grey with a coloured dot; core an ink ring with a dot. Shells and rims belong only to particles.
- No glows, no gradients, no blur.

## The third, the system, the paper

- **Radiation (the third):** a few growing rings from an emitter set in mass, thick near the source, thinning out. Rings ignore walls. Never a filled or hatched field.
- **Observers (the system):** an eye in a wall casting **one** thin violet ray that sweeps on the beat across a marked arc. Walls stop rays; razor walls do not.
- **The frame:** being chosen. The only square corners in the grammar, with crop marks. The swarm snaps to the grid in one state. A mixed swarm makes a dashed, unresolved frame (the hidden ending).
- **Vias** go to another floor: a pipe with a plated ring (ink, paper, ink) and no teeth; floor named beside it. Lower floors show faintly through the paper, only where they help the picture and cannot be taken for something on your own floor (a flow drawn in lines was tried: it was).
- **Counting:** every membrane (and a charged sieve of pipes) is a read-out: a small tally in the Minus (record) face beside it.
- **The paper layer:** the grid, plus sparse technical marks. Propaganda in the charge colours as static **halftone** on open ground (dots that vary in size; flows are solid and walled, with halftone only in a pulse's head and tail, inside the band, so the two never mix). The third's graffiti in its upright hand, now and then.

## The voices (script)

See [specimen/voices.html](specimen/voices.html): a syllabary evolved from cuneiform into print. Plus speaks in the Sweep face, Minus in the Mincho face (the record face). Consonant = shape on a right-hand leg; vowel = how the leg ends; voicing = a slant joined into the top of the leg. Middle dot between words, stacked dots at a sentence end. Voices appear in script, then translate to English. The hidden third writes upright, without dots, each word starting with a single syllable; it is never translated, only transliterable.

**Words on the ground.** A word can be the largest thing in the picture: a poster in heavy strokes, one syllable under the other, 6 to 8g each on open ground and 4g or less in the tunnel, where it is a hint and not the picture, in the colour of the voice that says it. One word a screen has the lead. A word on the floor of the tunnel stands where it is about: SWITCH is a warning sign, seen a second ahead, just before the flow you have to be blue for. In a slanted tunnel the word turns 45° with it. It leaves room to react: whoever changes 0.6 s after reaching it still gets through. For now every word has its English under it, small and in ink (paper on black), from the same left edge; the third's too.

## The picture and the camera

- **Black ground** is a shape in the composition, never a filling: it gives a side its weight, points the way with a 45° edge, or makes the one light place stand out (the chamber at the end). It meets a flow or a frame, or ends in a slant.
- **A panel is a small chamber:** a wall round paper, slanted corners outside and round ones inside, in the colour of who speaks (at the end: the side you are on). In a level whose words are on the ground, no panels while you play.
- **A banner** makes a word propaganda: a sheet with two opposite corners cut at 45°. In the voice's colour with paper letters (the loudest), a thin border, or black. It stands on open ground, clear of walls and flows **(checked)**, and always carries a word, so it is never taken for charge. A hint in the tunnel has none.
- **A particle is a disc,** never with a tail or a streak behind it, at any speed: a tail makes the swarm look alive in the wrong way. The ground moving past shows how fast it goes.
- **Circles count.** The swarm, the halftone and the exit are circles, so a circle on the ground has to mean something. Round the exit stands one blank circle for each particle; it takes the particle's colour on arrival.
- **Black gathers where something happens:** at the corners where flows turn away, and under the foot of a tunnel, round on the side you travel to and slanted on the other. Straight walls keep their weight: a heavier one would push the flow beside it away, and change how it plays.
- **The swarm has a thin paper edge**, so it never sinks into type or a band of its own colour.
- **The camera** makes few, long moves, each for a reason: the whole level as a poster on the title; down to the swarm when you begin; near and off the middle while you wait; back as you gather speed, with the room ahead of you; near again on arrival. A level wider than 32g is not shown whole while you play: the camera goes along sideways. No shaking, no cuts, no zoom while you have to decide.

## Left out on purpose

The proof of concept had these; they have no place in the grammar and do not come back in another shape. What does their work instead:

| Left out | Instead |
|---|---|
| Fields (an area that pushes charge) | linings and crossings: charge acts from a wall or a band, never from open ground |
| Charged walls, plates that flip | linings, with an alternating flow |
| Magnets | nothing |
| Drains and sources as areas on the floor | grates and drain pipes |
| Switches, gates, sockets | doors made of flows; valves, latches |
| Doors that only let some states through | membranes, sieves of pipes |
| Resonators | an alternating flow through a valve |
| Radiation as an area | the third's emitter and its rings |
| Streams with lanes for light and heavy | flows that carry you; the current as scanlines when a level needs it |
| An exit area | a checkpoint |
| Walls of any thickness, with square ends | the four weights, and corners where walls meet |
