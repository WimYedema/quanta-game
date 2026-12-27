# Ideas for the next stage

Where the game is heading, from the design sessions that produced the visual grammar (December 2026). The proof of concept and its DESIGN.md are on the `legacy-poc` branch; this file is the direction for what comes next. Decided items are marked **decided**; the rest are proposals.

## The story frame

- **Being chosen is the end (decided).** The run ends when the swarm is chosen (framed, measured). It is not a failure screen but a portrait: you are filed as what you are when the frame closes, with your distance and your record. The score is the distance covered. You want to stretch the run as long as possible. The first frame should come early and be explained by the voices.
- **Chosen as …** the ending varies by your state at that moment. A mixed swarm (rogues, radioactive) cannot be resolved: the hidden ending, the third's.
- **Failure is not the end (decided):** losing too much mass sends you back to the last checkpoint.
- **Politics:** Plus and Minus are sides; the hidden third does not want to choose. Great external flows (currents you cannot change) are the forces of society; everything influences everything, but your pull is negligible.
- **Your record:** every membrane (and every charged sieve) counts what passes, by charge. The counts add up to your record. A thick record makes observers sweep faster and fills the attention meter sooner. Dense has no charge to count; tunnelling and escapes leave no record. Staying off the record is a play style.

## The world

- **Huge chambers with checkpoint areas (decided)**, rather than small chambers with frequent exits. One large connected world.
- **The world first (decided):** walls, flows and currents belong to the world, a level is only a view on it. Built in the game and the file (0.28), and in the editor (0.29): draw a long route without choosing a level, put checkpoints on it and make a level of each stretch. Next: several routes in the game (where a chamber leads on to more than one level), a level tried from any checkpoint, and every stretch checked after a change.
- **Floors and vias (decided):** levels stack on floors; vias (plated holes, as on a circuit board) connect them. Lower floors show faintly through.
- **Checkpoints are blind spots:** round chambers no ray or ribbon reaches; they belong to the third (its writing on the wall).
- **Escapes** are just unexpected or hard-to-reach places: behind razor walls, through cracks a heavy swarm can break, down unmarked vias, into drains entered on purpose. No special mark.
- **Ribbons are dropped (decided):** hints come from the voices (a phrase in the Plus face before a stretch that wants Plus); the current shows where you are carried. The Conductor's lies become speech that contradicts the current.

## Mechanics from the grammar

- **Doors from flows (decided):** source → band → membrane → drain. Plug the drain with a stone: the flow stops, the membrane is gone. The stop travels along the flow one grid step per beat.
- **One clock:** everything changes on the beat; ticks on alternating flows and scanlines in the current make the beat visible. Observers sweep on the beat.
- **Valves (transistors):** a swarm of a flow's own colour on its cusp pinches it (like charge pinches; opposite charge and Dense do nothing). **Flips:** a forked flow that jumps branch when pinched, preferably a node in the channel. **Pockets** capture particles for a while; **latches** keep a valve pinched; **razor latches** do it forever at the cost of the particles left behind.
- **Resonator, derived:** an alternating flow through a valve; to keep it pinched, swap state as each tick passes. Replaces the PoC's resonator zone. Flipping plates become linings fed by an alternating flow.
- **Sources on walls, not floors:** particles hang in a source grate (or on a source pipe) and come loose when hit. Drains are grates leaning into the wall, or drain pipes standing in the channel.
- **Razor walls:** fast, light particles sometimes slam through (tunnelling windows); Dense never. Heavy swarms or molecules can break a razor wall (a crack).
- **Sieves** are rows of pipes; charged pipes make them sort by charge and count.
- **Magnets are dropped** from the base grammar (charge does that work now).

## The swarm

- **Heavy Minus** (an Ion with an orange shell) is the first new state the grammar asks for; it makes the graph symmetric (Ion+ by Plus, Ion− by Minus, Dense between).
- **Molecules:** two heavy particles with opposite shells bind into one body; a third nucleus can be either charge and tips the whole (a subtle hint at the hidden third). Heavy, hard to steer, too big for sieves; a bloc is strong but the biggest thing on the observers' screens. Bonds form at a world element (no new control), break on radiation or hard impact. A later-zone mechanic.
- **Radioactive Ion:** an Ion that lingers in the third's radiation turns radioactive and emits small rings: it flips light particles near it (your own too) until it decays to Dense. Useful as well: it flips flows (a membrane that held Plus back now holds Minus back) and brings rogues home.
- **Energy as vibration**, if heat returns.

## The third, the system

- **Radiation belongs to the third:** it makes you change sides. Rings ignore walls; Dense and Ion are immune (but Ion can become radioactive).
- **Observers belong to the system:** one sweeping ray; mass hides you, razor walls do not. Being seen marks particles; too much attention and you are chosen.
- **Propaganda:** halftone posters in the charge colours on open ground, with slogans in the voices' faces. **Graffiti:** the third's upright hand, now and then.

## Open

- Motion timings relative to the beat; the size of g on a phone; the in-game interface (state controls, attention meter, record, distance, voices and translations); propaganda content; whether the specimen's "speech in the current" stays.
