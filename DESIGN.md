> This document describes the proof of concept. The next stage is in [docs/IDEAS.md](docs/IDEAS.md) and [docs/VISUAL_GRAMMAR.md](docs/VISUAL_GRAMMAR.md).

# Quanta — design brief

*Working title. Status: first playable prototype (5 levels). Decisions below are the current best guess, not law.*

## Pitch

You are a swarm of small circles in a world where everything — walls, objects, enemies — obeys the same few physical rules. You can't always become what the moment needs: you can only move along a small **state graph**, so you have to plan your next transition *before* you need it.

> One law, learned once: **nothing appears or vanishes — it only moves, merges, splits or turns into heat.**

## Pillars

1. **State transition is the core verb.** Match your state to the circumstance, and plan the path through the graph (max 3 transitions out of any state).
2. **Everything interacts with everything.** Walls, objects and enemies carry the same quantities and obey the same rules as you. Doors are not switched from elsewhere: they react to *you*, particle by particle.
3. **Conservation as the rulebook.** Mass, charge and momentum are conserved; kinetic energy lost in a collision becomes heat. Players can predict outcomes from intuition.
4. **Something is always pushing.** Cold drains your heat, hunters close in, Hot decays. Even a puzzle has a clock, but it is a soft one (you lose mass slowly, you don't die instantly).
5. **Minimal art, procedural glow.** Circles, glow, sparks. Colour = state or charge sign, brightness = heat.

## The swarm

- The player is a swarm of circles. **Health = total mass.** Death = almost none left.
- Particle size depends on the state (permeability falls out of this): Hot = many tiny fast circles that squeeze through gaps, Dense = a few heavy ones.
- Losing mass is always visible: a ring pops where it happens, a floating number rises, the mass bar and the screen edge flash (red for impacts, violet when something eats you, blue for freezing, orange for burning).
- Changing state regroups the swarm (merging or splitting) while conserving mass and momentum.
- The swarm can be torn apart by fields; stragglers keep their state. *Planned: deliberate splitting, both halves driven by the same input.*

## State graph (fixed for the whole game; levels unlock nodes, never rewire)

```mermaid
graph LR
  N((Neutral)) --> P((Plus)) & M((Minus)) & D((Dense))
  P --> N
  P --> H((Hot))
  M --> N
  M --> D
  D --> N
  D --> H
  H --> P
  H --> N
```

| State | Particle size | Charge | Traits | Comfort band (heat) |
|---|---|---|---|---|
| Neutral | 1 | 0 | baseline | 0–70 |
| Plus | 1 | + | repelled by +, attracted to − | 0–55, above that excites into Hot |
| Minus | 1 | − | the reverse | 0–55, above that discharges to Neutral |
| Dense | 5 (few, heavy) | 0 | wins mass contests, slow, immune to charge forces | 0–80, above that excites into Hot |
| Hot | 0.5 (many, tiny, fast) | + (weak) | melts ice, slips through gaps, **decays** quickly | 35–100, below that decays to Plus |

Two things make the graph a puzzle: you often can't reach the state you want directly (Minus → Hot takes Dense on the way), and some transitions are forced by heat (excitation and decay), so heat management is path planning.

## Conserved quantities and the one collision rule

Every circle carries mass, charge and velocity. Contacts are resolved from relative speed, mass ratio and charge compatibility:

| Contact | Result |
|---|---|
| Scraping a surface | friction, so heat |
| Gentle, compatible (charges not alike) | **merge**: the heavier body absorbs the lighter |
| Hard | bounce; the lost kinetic energy becomes heat |
| Very hard (above 300 px/s) | the particle takes damage and loses mass |
| Opposite charges merge | they cancel and release a burst of heat |
| Rocks | never merge, only bounce (movable obstacles) |

This applies in both directions: **a heavier enemy will eat your small particles** if you let it touch you gently. Slow means capture, fast means damage.

## Heat is the clock and the fuel

- One number: the swarm's temperature. Collisions raise it, the environment lowers it (it leaks away; furnaces and cold zones push it around).
- Each state has a comfort band and its own leak rate (Dense insulates, Hot burns off quickly). Outside the band you are forced along the graph, or you burn away mass.
- **Freezing levels:** you start warm and the cold keeps draining you. Below a minimum you slowly lose mass (an idle swarm lasts about 48 s). That makes heat a resource: scrape walls on purpose (risking impact damage), park in furnaces, or burst charges together. Furnaces equilibrate at different temperatures for different states, because their leak rates differ.
- Heat flows hot to cold on contact: carry it to ice to melt it. Ice re-freezes, so a trickle of heat never melts it.
- Visible as jitter and a white-hot glow; sparks on scrapes.

## Membranes and fields: the world tests you directly

Playtest lesson: switches and plates felt like a puzzle-game convention that didn't fit. The environment now interacts with the swarm itself, and **Neutral is no longer a safe default**.

- **Membrane doors** are walls that each *particle* either passes or bounces off, based on its own properties: *Plus only*, *Minus only*, *charged only*, *heavy only*, *tiny only*, or the inverse ("no Plus", "no Minus"). Because the test is per particle, a swarm in the wrong state is simply stopped, and a swarm that is only partly right gets torn in two. Each door carries a label, shimmers, and flashes with a message the first time you bump it.
- **Force fields** are areas that put you in a state and hold you there while you stand in them (the Ionizer forces Plus; the plan is also fields that forbid a state, in the spirit of "you cannot enter a negatively charged area while negatively charged").
- Neutral and Dense pass no charge test, so "charged only" doors, ionizing fields and hunters all punish staying Neutral. Neutral still wins against ordinary charged walls and fields, which is its job: the safe way to *walk*, never the way to *pass*.

Legibility: the next safeguard is a "preview" of what a door wants before you touch it. For now the label is always visible.

## Ejecting a particle (the only "weapon")

Fire one unit of mass at 480 px/s. Conservation gives a recoil, so it doubles as emergency thrust and braking. The shot carries your charge and some heat, so it can neutralize charged things, feed a drifter until it goes neutral, or melt ice from a distance. The cost is mass, which is health. Slow shots can be re-absorbed.

## Traits: now and next

| Trait | In the prototype | Next |
|---|---|---|
| Charge (±) | yes | |
| Mass / size | yes (Dense, Hot), gravity wells | orbits and slingshot levels |
| Heat | yes | |
| Radiation | no | emitters that push you along an edge of your graph (the enemy form of "you can't always become what you need") |
| Spin | no | spinning swarms resist splitting; vortex hazards; spinning charge acts magnetic |
| Resonance | no | colour-matched "frequency": feeders only eat circles matching theirs |
| Permeability | as particle size | porous walls |

Anti-matter was considered and left out for now.

## Adversaries (all are ordinary bodies with a state and a few lines of steering)

| Adversary | Behaviour | Counterplay |
|---|---|---|
| Drifter (in prototype) | Charged mine that hunts you; absorbs anything lighter | Be heavier (Dense), repel it, or feed it your charge until it is neutral |
| Rock (in prototype) | Charged, heavy, movable obstacle | Pull it with the opposite charge, push it, or avoid it |
| Titan | Slow, huge body on an orbit | Slingshot off its gravity; don't touch |
| Feeder | Eats only circles matching its resonance | Change frequency, or bait it |
| Pulsar | Fires radiation that forces transitions | Plan your route so the push helps you |
| Turbine | Spinning vanes that fling circles outward | Condense or match the spin |
| Bosses | Another entity with its *own* state graph | Drive it through its transitions to an inert or vulnerable state |

## Vertical scroller: urgency as the rulebook

The world scrolls upward (28–34 px/s). The bottom edge sweeps up and removes any particle it touches (loss colour violet, "swept"); the top edge holds you in; the exit is at the top. An idle swarm is swept away in about 12 s. This turns every puzzle into a shmup-style run: you must decide and move at once, and mass you leave behind is gone, so there is no reason to detour for pickups. Grey motes are drawn toward the swarm within 140 px, so collecting is a by-product of flying the line.

**Sieves.** Gates can be real holes: a wall of three thin layers with funnels narrowing upward, whose throat admits only particles up to a radius. *Tiny* holes (r 5) admit Hot circles (diameter 8.5), *medium* holes (r 7.5) admit normal circles, and Dense circles fit neither. The funnel makes the right circles slip in and the rest bounce; wall collisions are resolved in several passes so a circle wedged between two corners cannot squeeze through.

**Bolts and turrets.** Turrets are fixed, charged (q = ±3) and fire polarity bolts at the swarm. A bolt of opposite polarity is absorbed as mass, the same polarity deflects it, and a Neutral swarm takes the hit (a particle loses the bolt's mass). Shots can neutralise a turret, which then falls silent. Turrets and rocks bounce.

**Playtest round 2.** Scroll and movement were too slow (scroll now 44–54 px/s, acceleration 700). Absorbing bolts made mass free, so a fat swarm now gets sluggish above mass 26. Turrets lead their target, some alternate polarity, and *alpha* bolts are uncharged and fast: charge cannot deflect or absorb them, so you have to dodge. **Relax / Challenge** (key M) halves the sweep speed, in the spirit of Smash Hit's modes. Level 8, *Alternator*, chains Plus-only and Minus-only doors that must be crossed through Neutral, to make state changes the main verb. Open: traits as independent axes (charge x heat x mass) instead of one fixed state graph.

**Pull / spread.** Hold E or Shift (or the Pull button) to multiply swarm cohesion by up to 6 so that stragglers are dragged through narrow gates (about 42 of 45 Hot circles through a tiny sieve in 3 s, against 33 without it); Q or Spread loosens it. The scroll was raised another 25% (55–68 px/s).

**Staggered transitions.** A transition spreads through the swarm one particle after another, in random order. The time depends on heat: about 0.6 s when cold, 0.17 s at heat 90 (Dense, as a target, is 1.5x slower). Not-yet-changed particles are drawn in the old colour and doors judge each particle by its current charge. Mass regroups at once. Switching again before the change has finished is allowed and costs nothing: waiting particles just retarget. (An earlier version threw them out of the swarm; that was self-destructive and not derived from the rules, so it was removed.) Level idea: hot sections where fast switching is possible. Forced changes (fields, overheating, decay) are instant.

**Aiming.** In scrolling levels Space ejects along an aim that starts straight up and is rotated with Q / E (the pointer is ignored, so it is always predictable; clicking or tapping still fires toward the point). A dotted line shows which particle will leave and where it goes.

**Real impacts.** A bolt that hits the swarm knocks a real particle out the far side along the bolt's direction. An absorbed bolt keeps half its mass for you and sends half out; a damaging hit knocks out half of the lost mass (the other half is gone). Knocked-out particles are ordinary ejected particles: recapture them (opposite charge needs a swap), or let the sweep edge have them.

**Loose by default.** Neighbouring particles keep a little air between them (swarm of 22: about 86 px across). Pull squeezes it to about 44 px so you can fit narrow gates; Spread opens it to about 160 px.

**Moving walls with traits.** A wall can carry a `track` (sine or path), exactly like enemies. Bars, doors (membranes) and charged bars move on their own and bounce things in their own frame, so they push particles along. Level 9, *Shutters*, has a sliding gap, sliding Plus-only and Minus-only doors and a charged bar sweeping across.

**Changing things, and being changed.** The world now changes you and you change it:
- *Shootable doors:* an ejected particle that hits one sets its polarity to the particle's charge (a Minus particle makes it Minus-only).
- *Chargeable walls:* a hit adds the particle's charge to the wall.
- *Ion bolts* (`to: state`) push you into a state when they hit, if the graph allows it; *heat bolts* add heat. Neither damages you.
- Level 10, *Catalyst*: a field holds you in Minus, the door wants Plus; eject a Minus particle at it (straight up) so it lets you through. Next: the opposite.

**Compression.** Playtest: it plays better frantic than puzzly, so the vertical distances between challenges in the scrolling levels are compressed to 62% at load (thickness and sieve geometry unchanged; a field still ends at its door). The head start stays at about 8 s. Level data is written in the old, spacious coordinates; `level.mapY` converts.

**Controls (round 3).** In scrolling levels the swarm is carried forward by the scroll and only steers sideways (arrows), so the sweep edge only catches you when you are stuck at a wall. Up / Down arrows pull and spread, W A S D change state, Q / E aim, Space ejects. The state graph is drawn as a cross (N in the middle, P above, M left, D below, H right) so that every transition has a natural direction; each state's transitions are assigned to the closest of W / A / S / D and the key is shown on the arrow. Furnaces are long (about 5 s of flight), because you cannot wait in one any more. Sieves have many holes close together (loose swarm, 36 px pitch) so that a swarm can use several at once; the test autopilots read the next row of walls and pick gap, state and transitions from it.

**Set trajectories.** Any drifter can carry a `track`: a sine sweep or a looping polyline. The track is a soft spring, so charge forces, wells and your ejected particles push the enemy off it and it drifts back. Players learn the pattern and can then exploit it, for example herding a hunter into a wall or another enemy.

## Levels in the prototype

1. **Ascent:** zigzag rows and a Plus-only membrane. Teaches the scroll, motes and what a door is.
2. **Sieve:** medium holes, then a furnace and a row of tiny holes (Neutral → Plus → Hot), with two medium holes at the edges as the slow way.
3. **Ionizer:** a field forces Plus, the next door refuses Plus, then a Minus-only door. Step down the graph in the short gap.
4. **Crossfire:** turrets of alternating polarity; pick the opposite polarity to eat their bolts. Neutral loses a lot of mass.
5. **Heavy:** drifters on sweeping tracks; Dense eats them. The exit door passes heavy particles only.
6. **Excitation:** cold level; ice melts only for Hot. Furnace next to the ice, a second one for the climb.
7. **Chain:** Minus-only, heavy-only, then a tiny sieve: Minus → Dense → Hot.
8. **Playground:** free roaming, no scroll; everything at once, including a patrolling drifter and a turret.

## Progression

Each level introduces one state or interaction, in a safe sandbox, and the graph only grows. Difficulty comes from new interactions and combinations, not bigger mazes. A shop between levels (the Xenon 2 idea) is where states and traits could be unlocked later.

## Open questions

1. **Tempo.** Playtest verdict: more puzzle than frantic, but it needs urgency. Current answer: auto-scroll (the sweep edge) plus the soft clocks (freezing, hunters, decaying Hot, best times). Open: scroll speed, hole tightness and bolt difficulty need playtesting, and whether Neutral is penalised enough.
2. **Mobile controls.** Left-half drag joystick, buttons for transitions, tap to eject toward the tap point. Unvalidated on a real phone.
3. **Legibility.** Players must foresee who absorbs whom. Planned: tint on circles about to be absorbed, a pause-and-inspect mode showing forces.
4. **Per-circle states** (half the swarm Iron, half Ghost): tempting, but multiplies the rules. Park until the single-state game works.
5. **Splitting on purpose** and its controls.
6. **Monetization.** Not a design driver yet. Likeliest fit: web portals / itch.io first, ads or a paid version later.

## Prototype scope

Built: swarm, 5 states, charge, mass, heat with comfort bands and freezing levels, merge / bounce / damage rules, ejection with recoil, ice, charged walls, gravity wells, furnaces and cold zones, drifters (some on set tracks), rocks, turrets and bolts, sieves with real holes, membrane doors, force fields, loss feedback, vertical auto-scroll, 8 levels, timer with best times (stored in the browser), on-screen touch controls.

Not built: radiation, spin, resonance, splitting control, scrolling, sound, level editor, menus, a preview of what a door wants, fields that forbid a state.

Tests (`npm test`) check conservation laws, the interaction rules, membranes, fields, freezing and loss feedback, that scripted bots can finish levels 1–6, that none of them can be finished without changing state, and that an idle swarm freezes only after a while. Level 7 is a sandbox without a bot. Bots show a level is solvable, not that it is fun.

## Camera and the first editor

- In scrolling levels the swarm now starts about 70% down the screen (`SWARM_AT`). The sweep edge is usually below the screen, so a purple glow rises at the bottom when it gets close.
- `src/builder.js` holds the level building blocks (`row`, `sieve`, `movingRow`, ...) and `compile(spec)`, which turns an editable list of items into a level. Custom levels use final coordinates (no compression, `custom: true`). The PoC's editor for these specs (`src/editor.js`, `localStorage` key `quanta.custom`) is on the `legacy-poc` branch; `editor.html` on `main` is the new grammar editor (see README and docs/).
- Gaps the editor makes visible: no per-item "can this be beaten" check yet (the test autopilot could power a button), no trait/state editing beyond which states are allowed, no free-roam levels.
- Editor round 2: items can be dragged directly; vertical walls (solid, or doors with a filter), rows that span only part of the width, and zones with their own x/width make tunnels with different fields side by side. `startX` sets where the swarm begins. Esc/L returns from a custom level to the editor.

## Pivot: Coast (no steering)

The shooter direction needed lots of shooting, which is not what this game is about. New core: **you do not steer.** The level supplies fields; a charged particle is accelerated along a field by its charge-to-mass ratio (Plus with the field, Minus against it, Neutral and Dense not at all). Momentum carries you, and the states differ in how fast it dies:

| state | pushed by fields | drag (1/s) |
|---|---|---|
| Neutral | no | 0.25 |
| Plus | with | 0.25 |
| Minus | against | 0.25 |
| Dense | no | 0.7 (and passes Dense-only doors) |

The state graph stays a cross (N in the middle, P up, M left, D down), so a **swipe** maps onto it: the direction you swipe is the arrow you take. Plus to Minus goes through Neutral, and every change takes about 0.6 s to spread through the swarm plus a 0.6 s cool-down, so you commit early. Holding the pointer (or Shift) slows time and shows dotted predicted paths for each option (`S.predict`, a look-ahead on a cloned sim).

Rules in coast levels (`level.coast`): no input acceleration, per-state drag, `field` zones, no heat (`level.heatless`). The first (only) level, "Coast", teaches in four beats: Plus rides a field and turns up a shaft; a Minus-only door needs a timed Plus -> Neutral -> Minus change while coasting; a long corridor pushes Minus away from the gap; a chimney with a Dense-only door at its top wants a late switch to Dense (brake and heavy) after building speed as Minus.

Design checks (all in `tests/test_sim.js`): a closed-loop bot with blurred thresholds wins most runs, idling / one state / skipping Dense never wins, and the solver (`src/solver.js`, beam search over state changes with a walking-distance heuristic to the exit) finds a solution that uses Plus, Minus and Dense. The same solver powers "Can it be beaten?" in the editor. A quick throttle trick (flicking Neutral and Minus) first made Dense optional, hence the Dense-only door and the cool-down between changes.

Next, in order: playtest this one level; then splitting (a swipe that starts on part of the cloud changes only those particles, so the cloud divides into two states, each with its own heat and mass, merging when they touch in the same state); more rooms and hazards (moving walls) only once the one level is fun.

## Gates, switches and railway points

Coast gets a second verb besides "pick the right charge": **change the track.**

- **Gate**: a wall that is open or shut (`gate:'a'`, `startOpen`). Shut gates block, open ones are skipped by collisions. Drawn as a striped barrier (shut) or a dotted outline (open) in the gate's colour (a amber, b green, c cyan, d pink).
- **Switch (pad)**: a zone that reacts when at least `need` particles of the right kind are on it (`P`, `M`, `D` or `any`). It then opens, closes or toggles one or two gates. It re-arms once the pad has been empty for half a second, so lingering does not flicker it.
- **Railway points** are one pad that toggles two gates, one starting open and one shut. The swarm goes down the open branch, hits the pad, and the points flip, so the way that was shut is open on the way back. Passing the pad in the other direction flips them again.
- **Levels**: 1 Coast (charge navigation), 2 Points (loop out through the open branch, come back through the other), 3 Relay (a Minus pad far from the exit opens the amber gate).
- **Solver**: the guide treats wall cells as impassable and shut gates as blocked. When the goal is unreachable it heads for the nearest unfired pad first, then re-plans.

## Flow: currents, gate flow and ghosts

- **Current** (`kind:'current'`): drags every particle the same way regardless of charge, acceleration `CURRENT_A * strength / mass`. Dense particles (mass 5) resist it, so Dense is also the way to hold still in a current. Fields still act on charge only.
- **Gate flow**: a gate can carry a current that only runs while it is shut (`gate`, `when:'closed'|'open'` on any field or current). A shut gate is no longer a wall to bump into: the swarm is carried back to where it came from. Open it and the flow stops. In the editor, set "while shut, a current pushes you" on a gate item.
- **The flow**: wavy ribbons streaming along precomputed routes. Nothing is simulated while you play. `tools/make_ghosts.js` solves each level once per gate configuration (all gates open/shut combinations) and records the centroid path and state every 0.2 s (`src/ghosts.js`). At runtime `src/flow.js` moves marks along the route in route time. They follow the state of the game: a shut gate on the route stops them (they pile up, then are carried back and begin again), an open one lets them through, and new marks take the route made for the current gate configuration (so after you flip the points they go straight up). About one in five makes a mistake at a state change and is carried back. A ribbon is its last second of route, shifted sideways by a slow wave and coloured by the state at each point, so the colour changes show where to change. Ribbons are clearest near you and faint far away. Only you work pads. G hides the flow.
- **Exact ghost** (`Ghost.make`, `Ghost.check`): replays the plan without mistakes; used by the tests and to record the routes, not shown in the game.
- (Earlier version, replaced:) a muted swarm replays the solver's plan alongside you (G toggles). Plans are generated by `node tools/make_ghosts.js` into `src/ghosts.js`; `tests` replay each one to a win, so a level change that breaks a plan fails the tests. Re-run the tool after changing a built-in level.

## Saving at the exit (lemmings)

Every particle that reaches the exit leaves the swarm and is **saved** (its mass counts). The level is won once the saved mass reaches the level's `needMass`. If the mass still in play plus the mass already saved can no longer reach it, the level is lost. This replaced "half the particles inside the exit at the same moment", which was flaky when the swarm was spread out or mostly Dense. The HUD shows `saved N / need`. Coast has a slow draught under the Dense door so that Dense particles (which fields cannot move) creep through instead of stalling.

## Stream and charge

Currents are the natural flow: they carry everything, so Neutral travels on them. Charge only nudges you off the stream (a field against a weak current lets Plus creep against it, Minus runs with it). Relay now works like that: a gentle stream carries you along the corridor to the pad, the pad reacts to any particles, and Plus is for the run through the open gate. The flow of ribbons shows up to 150 marks at once.

## Streams (the river)

You are part of a stream. `kind:'stream'` is a river along a centre line (`x1,y1 → x2,y2`, `width`, `speed`), fastest in the middle. It pulls every particle towards the water's velocity (`STREAM_K * w / mass^0.3`, `w` = 1 at the centre down to 0.3 at the edge), which gives a top speed and carries a swarm round bends, and heavy particles are pulled less, so they lag and run wide. Where streams overlap, the one whose centre line is nearer wins, so a fork really divides the swarm. A stream can depend on a gate (`gate`, `when`), so a gate does not just block: it re-routes the water (Relay: shut, the corridor flows to the pad; open, it flows through the gate). Charge fields still act on top, and steer you across the stream. `drain` zones remove what reaches them.

Levels: 3 Relay (the sluice), 4 Fork (the river splits; the left branch is the exit, the right one a drain; a field in the junction pushes Plus left and Minus right, Neutral splits half and half, so Plus reliably wins and the rest do not). Not done yet: the ribbons are still the solver routes, not tracers carried by the stream field, and there is no level where mass decides a split.

### Ribbons are tracers; lanes sort by weight

On levels with streams the ribbons are specks of dye carried by the very same water the swarm feels (`Sim.streamVelocity`), so they always agree with the physics: they split at a fork, run back when a gate re-routes the water, end in the drain, and the heavy ones take the heavy lane. They appear at the sources (streams that start where no other stream is) and are coloured by the state the solver's route has at that spot, which is the hint. Levels without streams still use the route ribbons.

A stream can be the lane of heavy (Dense) or light particles (`for`): particles of the other kind get only 40% of its pull, so at a fork they choose the other stream, but nobody is stranded in a channel with no water. Level 5 Sort uses it: a Minus-only door, then a fork where Dense goes right (exit) and light particles go left (drain). The solver cannot find the Sort route (its beam loses the late Dense change), so `level.hintPlan` is a hand-made plan that the flow follows; tests replay it.

## Old levels removed, finale added

The Coast and Points levels were dropped: they were built for steering by charge alone and did not fit the flow idea. The levels are now Sluice, Fork, Sort and Delta, all streams. Delta combines the lot: a Minus-only door, a charge fork (Plus goes left into the pad pool), a pad that opens the gate and reverses the water, then weight lanes (heavy and light) so that a late switch to Dense is needed. Its `hintPlan` is `M, N, P, N, D`; the solver cannot find it by itself yet (as with Sort). Gate-flow currents are still supported but no level uses them.

Ribbon fix: the sideways wave of a route ribbon takes its direction from a wide window of the route and fades out over the last 1.5 s, so a swarm standing at the exit no longer makes the ribbons fan out.

## No Neutral, drains are small

Neutral is gone from the levels: you start as Plus or Minus (`level.startState`) and the three states Plus, Minus and Dense are all connected to each other (swipe up = Plus, down = Minus, left = Dense). Because a field always pushes Plus or Minus, doing nothing is now a choice with consequences. Neutral and Hot still exist in the engine (editor, tests), but no built-in level unlocks them.

Drains used to end the wrong branch, which made a direction in which you always lose. Now every lane ends at the exit and the drains are small pockets along the way: the bad lane has more of them, so a wrong choice costs particles (and may cost the level when the mass left cannot reach `needMass`), but it is never a certain death. Delta's two pools each have a pad.

## Charged walls

The tall solid walls (tunnel sides) are split into segments of alternating charge (`chargeWalls` in `levels.js`, drawn red for + and blue for −, with a glow and marks). A positive wall repels Plus and attracts Minus (the existing wall Coulomb force), so inside a tunnel you can steer a little towards or away from a side by choosing Plus or Minus, and the pattern alternates along the way. Dense is unaffected. Strength is 1 (0.55 in Delta, where 1 made a Minus swarm cling to a positive wall for good). The level editor's vertical wall has a `charge` field. Drains were moved to the lane edges, as a swarm that is centred on a drain loses nearly half of itself to it. `tools/make_ghosts.js` now asks the solver for a plan that wins on four seeds, since a plan that wins only on its own seed is fragile.

## Drains fill up, strays get lost, cargo, bent rivers

Playtest notes: the levels felt square, drains were all-or-nothing (a swarm pressed against a wall went into a wall drain whole), a particle could return to the cloud from any distance, and there was nothing to move but yourself.

- **Drains fill up.** A drain holds `cap` mass (default 6) and then eats nothing until it has emptied (`leak`, 0.25/s). It keeps the charge it swallowed, which nudges like charges aside (capped below what a stream can push through, so it deflects and never holds you in front of it). One Dense particle (mass 5) plugs a drain at once. `cap: 0` is the old bottomless drain. A drain now costs a share of the swarm, so it can sit in the middle of a lane: in Sort the light lane's two drains (cap 3) take 6–8 particles, not the level.
- **Strays.** The cloud's pull on a particle fades from 110 px to nothing at 240 px from the main cloud. Neighbours still hold together, so a torn-off group stays a group, but a lone particle far out only comes back if the water brings it. The centre of the swarm (camera, solver, pads) follows the main cloud, not the mean of everything; strays are drawn faint. Dense regrouping only merges neighbours, so a stray is never pulled across the map. Side effect worth knowing: a charged wall that alternates sign can hold an attracted swarm where two segments meet (Sort's divider holds an idle Minus swarm); charged walls are now slippery (`mu` 0.05) so a swarm drawn onto one slides on with the water, but at a sign change it still stops. Switching state frees it.
- **Cargo** (`kind: 'cargo'`, editor item): a body with mass and charge that obeys the same rules as you: streams carry it, fields push it by its charge-to-mass ratio, charged walls and drains act on it, it passes membranes by its own charge and mass, and your particles act on it by charge (Plus pushes a + cargo, Minus tows it) and by contact (Dense bumps). It never merges. A `chargeable` cargo takes up the charge of what touches it (charge moves, it is not made). In still water a cargo is a barge (`drag` 1.2): it stops soon, so a shove that lands it in a pocket leaves it there.
- **Sockets and hold pads.** A switch with `needs: 'cargo'` counts cargo (optionally only the one with a `tag`). Any switch can be `hold`: it moves its gates while enough is on it and moves them back 0.35 s after it is left. A gate with `closeAfter` swings back on its own.
- **Bent streams.** A stream with `pts` (editor: "bends through x,y x,y", with a corner radius) is a polyline with rounded corners; its pieces are joined, so a bend has no pocket of still water (the square corners of straight segments had one, where a Dense swarm stalled for good). Every stream now also steers what it carries gently back towards its centre line (`STREAM_CENTER`), so a swarm no longer hugs the outer wall after each bend. A lane's `other` sets how much pull the other weight still gets (default 0.4).
- **Fields can depend on a gate** (as streams already could), now also in the editor.
- **Solver**: every state change costs a little in the beam's score (`changeCost`, 40 px), so plans stay clean; with a socket it brings the swarm to the cargo and the cargo to the socket. Cargo levels are still hard for it (it finds fragile plans), so Tug has a `hintPlan`; a test plays it with a reactive policy instead (fetch, shove when the cargo drifts ahead to the right, Dense once the gate is open), which wins 8/8, two of them after an extra lap.
- **Tug** (level 5): tow, shove, loop, Dense. The loop is the retry: a missed shove costs a lap (and a few particles to the small drains), not the level. The socket is the still water by the right wall, where the loop's water bends away from it.
- The hint is drawn in a box near the top and goes away a few seconds after your first state change; H shows it again.

## States matter: charge shapes the cloud, mass is inertia, magnets, choosy drains, sources

The idea from the start: the swarm has states, each a combination of traits, and you cannot always go from any state to any other. This round gives the three states more to do without new controls (one swipe, three states):

- **Charge shapes the cloud.** Like-charged neighbours keep more air between them (`CHARGE_GAP`), so a Plus or Minus cloud is about 1.45x as wide as a neutral one and Dense is tight. (A real pairwise Coulomb repulsion was tried first: it either changed nothing at rest or ran away once the edge passed the cloud's reach.) A charged swarm above about 50 mass sheds strays at its edge; Dense holds a big swarm together. That is the cost of growing, falling out of rules that already existed.
- **Mass is inertia, not gravity.** The water's pull falls with mass^0.5 (was 0.3) and Dense has little drag in still water (0.12, was 0.7: it used to be the brake, now it is the one that keeps going). So heavy particles are slow to speed up and to stop, and swing wide in a bend (in a test bend Dense reaches 0.94 of the way to the edge, Plus 0.49). A swarm above `BIG_M` (30) is carried less tightly and changes state more slowly.
- **Magnets** (`kind: 'magnet'`): the Lorentz force, a = w * q/m * v turned a quarter. Plus curves clockwise (for strength > 0), Minus anticlockwise, Dense straight; the faster you go the harder you turn, and the turn depends on which way you are moving (rising into a basin Plus turns right, falling into one it turns left). Cargo feels it too.
- **Drains choose** (`eats`): by default they swallow only small particles, so Dense passes over them (this was a side effect of capacity before; now it is a rule you can read). Also `plus`, `minus`, `charged`, `all`.
- **Sources** (`kind: 'source'`, `feeds`): a reservoir that gives particles, in your state and next to your particles, while you pass it in the state it feeds (not to strays). It holds `amount`, gives `rate` per second, refills at `regen`. What it still holds counts as mass you can still save.
- **Levels**: the square ones (Sluice, Fork, Sort, Delta) are gone (git history); the set is River, Gauntlet, Tug, Spring, Magnet, all bent streams, one idea each, with loops back to the start instead of dead ends. Each has a `hintPlan`; tests play each with a reactive policy and check that the obvious wrong plans lose.

Next, as discussed: **resonance and music** (a gate that opens for alternating charge at its beat, so switching is the skill and the level has a rhythm), and **radiation that hits a few particles**: they change state alone and leave the cloud as strays, to be recaptured. Possibly, later, more states that combine traits (a heavy charged state, say), each reachable only from some others.

## Music with meaning: resonators; radiation and rogue particles

- **Sound** (`src/audio.js`, WebAudio, M mutes): the simulation emits events (`sim.events`: switch, beat, reso, open, gate, hit, recapture, drain, source, won, lost) and the sound plays them; nothing in the sound decides anything. Every state is a note in A minor pentatonic (Plus E5, Minus A3, Dense a soft thud), so your swipes are a melody. Resonators tick on their beat when you are near; a swipe on the beat climbs a chord (A C E A C), one off the beat buzzes; radiation clicks like a counter, drains gulp, sources bubble.
- **Resonators** (`kind: 'resonator'`): a zone with a beat (tick k at k * beat seconds, the level's clock). A swipe that flips the charge (Plus to Minus or back) while the cloud is inside counts if it lands within `tol` of a tick; `need` of them in a row (gaps of up to `maxGap` beats) open its gates. Off the beat resets the count; Dense has no charge, so it neither rings nor breaks it. Judged at the swipe, not when the change has spread through the swarm, so it feels like playing a note. While you are inside, a ring round the cloud closes exactly on the beat, in the colour to swipe to. Switching becomes the skill, and the level gets a rhythm.
- **Radiation** (`kind: 'radiation'`): hits `rate` charged particles per second inside it and flips their charge. A hit particle is a **rogue**: it keeps its own state (ignores your swipes, is not regrouped), the cloud does not pull it back (it only holds on to rogues like itself), and fields, magnets, drains and pads treat it by its own charge, so at a fork it goes its own way. It comes back when the swarm takes on its state while it is within reach. Dense has nothing to flip: immune. Its hits come from a hash of a hit counter rather than the sim's random generator, so copies of the sim (preview, solver, replays) agree with the real one.
- **Levels**: Chorus (a slow pool that is a resonator; miss and the water takes you round) and Halo (radiation before a fork only Plus takes; the elegant way is to cross as the opposite of what you need, so the hit particles already have the state you will switch to).

Next: states that combine traits (a heavy charged state, say, reachable only from some others), perhaps radiation that charges Dense into heavy charged particles, and more music (levels with a tempo, resonators that want a melody rather than alternation).

## States that combine traits, and bodies that carry them

- **Ion** (`I`): heavy (unit 5: drains pass it, slow to turn, 1.5x ramp) and charged + (q/m 0.5: fields and magnets act on it half as hard as on Plus). Counts as Plus and as Dense on pads; radiation only flips light particles, so it is immune. On the graph it sits right of the centre, next to Plus (drop the weight) and Dense (drop the charge) only: from Minus you must go through one of them. Fallback `D`: if the body that gave you Ion is gone, you drop to Dense.
- **Bodies that grant states**: one rule for two kinds of body. A **core** (`kind: 'core'`, `grants`) is fixed until a particle touches it; then it joins the cloud as a particle of its own (light, no charge, never regrouped, does not listen to swipes). While it is in the cloud and not a stray, its states are open. A drain can swallow it (it is small), and a swallowed core goes back home after 3 s. A **cargo** with `grants` opens its states while it is within `reach` (140) of the cloud's centre: the thing you move can be what makes you able to do something. `availableEdges` = level states ∪ granted states; the graph shows grantable-but-not-held states as `?`.
- **Feedback fixes**: recapturing a rogue needs it to touch the cloud (not just be within reach), and Halo's radiation runs up to the fork, so crossing as Plus and toggling afterwards no longer works. The resonator now says which state to swipe to: a sign above the closing ring, "on the beat: Minus (S)" under the swarm, and the matching state button glowing on the beat.
- **Level 8, Core**: the core floats in the river; drains line the edges of a channel that runs into a fork. Ion wins; Plus is eaten, Dense goes round, Dense-then-Plus meets the drain in the fork.

Open: more combined states (a heavy Minus; a light neutral that could be the "spin" state), states only reachable while carrying something specific, and cargo levels that use `grants` (towing the thing that lets you pass).

## The Lattice: one story, one connected run

**The world.** You are a *packet*: a cloud of quanta loaded into **the Lattice**, a quantum processor. Everything you meet is a part of it, so the mechanics need no other excuse:

| Mechanic | In the Lattice |
|---|---|
| streams | bus lines and channels carrying packets between stages |
| charged plates (± walls, P\|M, P\|P, flipping on the beat) | capacitor plates, clocked registers |
| drains | sinks / ground taps; a plugged drain is a blown sink |
| sieve | a filter stage: only small quanta fit |
| fields, magnets | deflection stages, coils |
| resonators, the beat | the Lattice's clock |
| radiation, rogues | decoherence noise |
| cores, Ion | ancilla qubits: borrowed extra state |
| sources | spilt charge, leaks you can feed on |
| read-out (the exit) | where a packet is measured |

**The narrators: two Conductors.** *(Revised: this replaces the single, secretly unreliable Conductor.)* The Lattice is run by two of them, one for each charge, and both want your packet:

- **ANODE** (Plus, red): warm, bright, impatient; talks about speed, pressure, pushing through. "Up and out, packet. Nothing is in your way that you can't push."
- **CATHODE** (Minus, blue): cool, patient, a collector; talks about holding, pulling, keeping. "Hold on to what you carry. Everything heavy is worth keeping."

Neither is the villain. Both are likeable, both are self-serving, and both get aggressive as the stakes rise. Measurement collapses a packet into one state, so each wants you to be *theirs* when you are read out.

**The arc.**

1. *Calibration*: they agree. Both want packets delivered, so they share the teaching, finish each other's sentences and joke about each other a little. Lines alternate.
2. *The Circuit*: they start to compete. Each praises the moments you spend in its state and comments on the other's ("Minus again? CATHODE will be pleased. I am not."). Areas of a chamber begin to *belong* to one of them (below).
3. *Later zones*: the closer you get to measurement, the more fanatical they get. They interrupt each other, take over the bottom band, and their guide ribbons fork: each shows the route where its state wins, not where you survive. Their advice becomes unreliable in opposite directions, and you learn to read between them.
4. *Measurement*: the ending is the state you are in when you are read out: collapse as Plus (ANODE's), as Minus (CATHODE's). The third ending, **escape** (refusing measurement altogether), is never offered: it is found by players who paid attention. The cracks and side ports that neither Conductor mentions lead there; Leak is the first.

**Territory.** Parts of a chamber belong to one Conductor: their plates, their colour on the walls, their sector labels (ANODE SECTOR 02-A), their band at the bottom. In its own territory a Conductor speaks; crossing into the other's, the other one takes over. That spreads the text out (one voice at a time, alternating by place as well as by time) and makes the level layout tell the story. Data: a `territory` zone (`who: 'P' | 'M'`) and `who` on each line.

**Loyalty.** The Lattice counts the time you spend in each state (and Dense: neither). The Conductors react to it ("You were Minus for most of the Circuit. I noticed."), and the ending remembers it. It colours the experience; it does not cost particles. If loyalty earns anything, it is small: an extra source, a side exit that opens.

**Neutral states.** Dense has no charge: neither Conductor can claim it. It is the state of not taking sides, and the hidden escape route leans on it. Ion (heavy and Plus) is the compromise: ANODE approves, CATHODE distrusts it.

**Off the map.** In Leak and places like it, neither Conductor can see you: both go quiet, then both come looking ("Packet? You are not on my map." / "Nor mine."). The bottom band turns to terminal text.

**Bottom band by stage.** Calibration: one shared slogan band (the Lattice's). Circuit: the band is contested, red and blue slogans splitting the width by your loyalty. Later: the band is a fight, interrupted and glitching. Off the map: terminal text, no slogans.

**Floors.** Later on, some exits go up or down a floor of the Lattice (a chip has layers): a side port in one chamber can lead to a whole different level of the machine, which is how the escape route can run underneath the Conductors' map.

**Seeing other channels.** The camera is wide enough (`VIEW` 860 world px, chambers up to 4000 wide) to glimpse channels beside yours. That is how an escape route can be shown before it can be taken: a lit side channel running parallel, a crack in a floor, a port the Conductor never mentions.

## The run: chambers in a row (Smash Hit style)

- With no `?level=` the game starts **the run**: zones of chambers (`levels/index.js`, `src/run.js`). Zone 1 is *Calibration* (the training levels plus Conductor lines); zone 2 is *the Circuit* (`src/chambers.js`). `?run=2.3` starts at zone 2, chamber 3.
- **You keep what you finish with.** A chamber starts with the mass and the state you left the last one with (`createSim(level, seed, {mass, state, hold})`). Its need scales with what you bring: `max(4, round(mass × needMass / startMass))`.
- **The read-out stays open.** Once enough is in, the chamber is *ready*: a panel counts who is in and who is still on the way. Tap (or Enter / Space) to go on, or wait for stragglers; it goes on by itself when everyone is in, when only strays remain (after 4 s), or after 12 s. `closePort` picks the exit that took the most mass.
- **Branches.** An exit can name the chamber it leads to (`to`) and has a name of its own (`label`). A chamber marked `hidden` is skipped by the normal order: only an exit that names it leads there.
- **Checkpoints.** Losing a chamber ("Reclaimed") sends you back to the last checkpoint (`checkpoint: true`; every calibration chamber, and Bus and Sieve in the Circuit), with the mass and state you had there.
- **Two directions.** Chambers can be wide (`width`) and start anywhere (`startY`); streams bend any way; the camera always points north and leans the way the water takes you. Exits sit on the side or at the bottom as often as at the top.
- **Arriving in any state.** Since you bring your state with you, each chamber's plan must win from every state you could arrive in (a test checks this). Plans start by setting their state.
- **Attrition.** Mass only goes down between chambers unless a chamber feeds you. Leak is the first such reward. Later zones need more sources (or rewards for clean play) so a long run does not starve.

## Plates, sieve, plugs, fast switching

- **Charged plates.** A wall with `charge` (`plate: ±1`) pushes like charges away and pulls opposite ones in, falling off over 190 px (`PLATE_K`, `PLATE_R`). The walls cause the fields: P\|M sorts a cloud across a channel (Plus to the − side), P\|P holds a like charge in the middle and spreads it out, and a single plate sorts against a plain wall. `flips` makes a plate swap its sign on a beat; it pulses just before a swap. Plates are slippery (`mu` 0.05).
- **Sieve.** A membrane that only lets small things through (`fits`, value 9): Plus and Minus pass, Dense and Ion do not; cargo is judged by its radius.
- **Stones that plug.** A cargo that drifts into a drain is swallowed and plugs it for good (`plugged`). Cargo with `floats` passes over drains (Tug's buoy).
- **Fast is fun.** The cool-down between swipes is gone (`COAST_TCD` 0.1 s) and converting is quicker (`RAMP` 0.35 s, 1.5× for heavy targets). Core gained a drain in its fork, because a nimble Dense-then-Plus could otherwise win.

## Zone 1: the Circuit

1. **Bus**: up the left, along the top, down the right, out at the side. Every leg has plates the other way round: Minus going up (sinks on the + side), Plus along the top and down the middle.
2. **Throw**: a + stone waits in a pocket. Minus pulls it out and tows it; one swipe to Plus throws it ahead, and the P\|P plates aim it into a sink that spans the channel. Throw too early and the stone drifts off; too late and the cloud meets the sink first.
3. **Sieve**: downhill and quick. A sink bank (Dense), a sieve (not Dense), P\|P plates with sinks on both edges (Plus), then P\|M plates with the way out on the Minus side: Dense, Plus, Minus in about six seconds.
4. **Chute**: sideways, only Plus and Minus, under plates that swap on the beat over a sink floor. Be what the floor pushes away. Just before the turn up to the read-out, **a crack** in the floor: go against the beat there and the cloud falls through.
5. **Leak** (hidden): below the Circuit. Quiet water and spilt charge that feeds you. The Conductor loses track of you, and is not pleased when you turn up again.

Not yet built from the Rapids sketches: the magnet bowl with a risky route (core → Ion) and a safe one, and a resonator gate at the end of the chute.

## Smoothness

The game was jumpy because of the path preview: it simulated 4 s ahead for every option in one go, 80–250 ms of work, twice a second (more often while deciding). It is now worked out a little each frame (at most 4 ms) and drawn from where the cloud is now. Stream look-ups keep each bent stream's pieces and a bounding box. The swarm is drawn between the last two physics steps, so 90/120/144 Hz screens do not judder. Measured in headless Chrome: before, frames of up to 233 ms; after, a steady 16.7 ms on every chamber, with or without the preview.

The GPU is not the bottleneck: drawing with Canvas 2D is already GPU-accelerated in every current browser, and the frame cost was the CPU-side preview. If particle counts grow a lot (hundreds of particles, heavy glow effects), WebGL drawing is the next step. It is supported on essentially every browser and phone today (WebGL 1 everywhere, WebGL 2 on all current ones), with Canvas 2D kept as a fallback. Moving the physics itself to the GPU would not pay off at this size, and it would make the Node tests, the solver and the replays harder.

## Open

- Endless "overclock" mode after the story: chambers shuffled and sped up, mass carried until it runs out. Undecided.
- Later zones: the Conductor's ribbons lying; drains turning into alternate exits; parallel channels you can see before you can reach them; the measurement you can avoid.

## A menu, and a version on screen

The run used to start at Calibration, the eight familiar levels, so the new zone was eight chambers away. The game now opens on a menu: a zone to start the run at (zones you have not reached yet are marked *new*; the furthest reached is remembered), or single levels (your editor levels included). Esc or a tap on the title brings it back; the game is paused under it. The version (`src/version.js`) shows on the menu and in a corner, and every script tag carries `?v=<version>`, so you can see whether a change has arrived and a cached page cannot mix old and new files.

## Feel: bearings, continuation, kinder failure, strays that fade (0.7.0)

- **Bearings.** Every level starts slowly: time runs at 30 % and comes up to full speed over 2.2 s (ease-in).
- **Continuation.** The next chamber is drawn beyond the read-out, dimmed, and labelled *NEXT*. Chambers are not made to tile, so it is put beside the current one on whichever side a short channel can join the read-out to its way in without crossing either chamber (an L-shaped route; the cheapest of four placements). Approaching the read-out, the view widens (zoom out 25 %) and leans towards it. Going on, the swarm flows down the channel (0.6–1.6 s) and the camera carries on into the next chamber without a cut. The read-out stays open at least 1.5 s, even when everyone is in. Hidden chambers are not shown (the crack in the Chute stays a secret).
- **Kinder failure.** Losing restarts the chamber you lost, with the mass and state you came in with (it used to go back to the last checkpoint, often a chamber earlier).
- **Strays fade.** The cloud lets go of a particle at 200 px (was 240). A stray that sits still (stuck in a corner, pinned to a plate) fades away after 3 s; one the water still carries lasts 10 times longer (it may yet reach the exit); a rogue fades at a third of the rate. It dims as it fades, and coming back to the cloud undoes it. `sim.decayed` counts them.
- **Throw, fixed.** The towed stone used to trail the cloud (it joins from behind), so "Plus pushes it away" pushed it backwards and blew the particles in front into the sink. Cargo can now have a `sail` (the water carries it harder and up to that much faster): the stone (sail 1.5) rides at the front of a towing Minus cloud, and the swipe throws it forward. The throw window grew from about half a second to two (throw anywhere from y 1000 to 600), and a good throw keeps 17–22 of 22. Need 13.
- **On an eject button for objects** (asked): not for now. It would be a second kind of input next to the swipe, and the game's one decision is which state to be in; Throw now does what an eject would, through the states. Worth revisiting if objects become central (several to place), perhaps as a state (a neutral "let go") rather than a button.

## Reloading (0.7.1)

The menu swallowed every key, so Ctrl-Shift-R and F5 never reached the browser while it was open (and in play, Ctrl-R also restarted the chamber). Keys with Ctrl, Cmd or Alt are now left to the browser, and the menu only takes the keys it uses. The menu also checks `src/version.js` on the server (no cache); if it is newer than the running version, it offers a reload that skips the cache (tap, or U), and the corner shows it too (checked every 90 s in play).
