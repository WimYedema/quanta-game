# Quanta — design brief

*Working title. Status: first playable prototype (5 levels). Decisions below are the current best guess, not law.*

## Pitch

You are a swarm of small circles in a world where everything — walls, objects, enemies — obeys the same few physical rules. You can't always become what the moment needs: you can only move along a small **state graph**, so you have to plan your next transition *before* you need it.

> One law, learned once: **nothing appears or vanishes — it only moves, merges, splits or turns into heat.**

## Pillars

1. **State transition is the core verb.** Match your state to the circumstance, and plan the path through the graph (max 3 transitions out of any state).
2. **Everything interacts with everything.** Walls, objects and enemies carry the same quantities and obey the same rules as you. Levels are arenas of fields and bodies, not corridors with scripted gates.
3. **Conservation as the rulebook.** Mass, charge and momentum are conserved; kinetic energy lost in a collision becomes heat. Players can predict outcomes from intuition.
4. **Something is always pushing.** Cold drains your heat, hunters close in, Hot decays. Even a puzzle has a clock, but it is a soft one (you lose mass slowly, you don't die instantly).
5. **Minimal art, procedural glow.** Circles, glow, sparks. Colour = state or charge sign, brightness = heat.

## The swarm

- The player is a swarm of circles. **Health = total mass.** Death = almost none left.
- Particle size depends on the state (permeability falls out of this): Hot = many tiny fast circles that squeeze through gaps, Dense = a few heavy ones.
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

## Plates and doors: tests on the swarm

A pressure plate opens a door for good once the swarm has satisfied a test for a moment. The tests look at *properties*, not at the state label:

| Plate | Needs |
|---|---|
| plus / minus | net charge of the swarm on the plate |
| heavy | one particle above a mass threshold (Dense) |
| tiny | tiny particles on the plate (Hot) |
| heat | temperature at or above a value |
| rock | a rock resting on it |

Plates are what forces transitions: a level can demand a sequence of states, and because the graph limits your moves, getting from one demanded state to the next is the puzzle (Minus cannot become Plus directly; Dense is the only way to Hot after Minus).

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

## Levels in the prototype

1. **Doors:** a Plus plate opens the exit. Teaches state, plate and door.
2. **Opposites:** cold level. Minus opens door 1, Plus opens door 2 (via Neutral).
3. **Heavy:** drifters hunt you; a heavy-particle plate opens the exit. Dense also eats them.
4. **Excitation:** cold level. Ice only melts for Hot. Heat in the furnace, Neutral → Plus → Hot, and reach the ice before Hot decays.
5. **Chain:** Minus → Dense → Hot across three doors, with one furnace on the way.
6. **Playground:** everything at once, no bot, no clock.

## Progression

Each level introduces one state or interaction, in a safe sandbox, and the graph only grows. Difficulty comes from new interactions and combinations, not bigger mazes. A shop between levels (the Xenon 2 idea) is where states and traits could be unlocked later.

## Open questions

1. **Tempo.** Playtest verdict: more puzzle than frantic, but it needs urgency. Current answer: soft clocks (freezing, hunters, decaying Hot, a level timer with best times). Auto-scroll is not built and may not be needed.
2. **Mobile controls.** Left-half drag joystick, buttons for transitions, tap to eject toward the tap point. Unvalidated on a real phone.
3. **Legibility.** Players must foresee who absorbs whom. Planned: tint on circles about to be absorbed, a pause-and-inspect mode showing forces.
4. **Per-circle states** (half the swarm Iron, half Ghost): tempting, but multiplies the rules. Park until the single-state game works.
5. **Splitting on purpose** and its controls.
6. **Monetization.** Not a design driver yet. Likeliest fit: web portals / itch.io first, ads or a paid version later.

## Prototype scope

Built: swarm, 5 states, charge, mass, heat with comfort bands and freezing levels, merge / bounce / damage rules, ejection with recoil, ice, charged walls, gravity wells, furnaces and cold zones, drifters, rocks, plates and doors, 6 levels, timer with best times (stored in the browser), on-screen touch controls.

Not built: radiation, spin, resonance, splitting control, scrolling, sound, level editor, menus.

Tests (`npm test`) check conservation laws, the interaction rules, plates and freezing, that scripted bots can finish levels 1–5, that none of them can be finished without changing state, and that an idle swarm freezes only after a while. Level 6 is a sandbox without a bot. Bots show a level is solvable, not that it is fun.
