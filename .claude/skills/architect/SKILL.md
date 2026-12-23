---
name: architect
description: Turn a request from Wim into a design before building - use for anything that adds an element, changes how the game plays, touches more than one part of the code, or asks for several things at once. Also decides when and how to refactor.
---

# From a request to a design

Wim says what he wants to experience; you decide what that means for the game, the grammar and the code. A small, clear change (a fix, a colour, a number in a level) needs none of this: do it.

## 1. What is he asking for?
- Write his request as things a player or an editor user can see or do. Keep his reasons: they settle the details later.
- Look for the decision behind it in `docs/IDEAS.md` (search it) and in "Left out on purpose" in `docs/VISUAL_GRAMMAR.md`. If it contradicts one, say so.
- Ask only what he alone can decide (how it should play or feel, what may be thrown away), at most three questions, each with your recommendation. If he said to go ahead, choose, and tell him what you chose.

## 2. Which parts does it need?
- **Grammar first.** Can the elements that exist do it? A new element needs one meaning, one look and one owner of its colour. No element for a single level.
- Then follow it through, naming the file for each step: rule and look (`docs/VISUAL_GRAMMAR.md`, `rules.js`, `render.js`) → format (`docs/LEVEL_FORMAT.md`) → engine (`engine/world.js` reads it, `engine/sim.js` plays it) → editor → a level that uses it. Leave out the steps it does not need.
- The engine learns an element when a level needs it, not before, and only as charge, mass or a wall: how it plays must follow from the rules at the top of `engine/sim.js`. If a design needs "when the swarm is at …", the design is wrong. A change to those rules goes to Wim first, with what you measured.
- Say how you will know that it works: the test, or what to look at.

## 3. Cut it into pull requests
- One subject each, every one leaves `main` working. Put what is most uncertain first, usually how it plays: try that with a script on `engine/sim.js` before building anything round it.
- Prefer branches from `main` over branches on branches.
- Do the work yourself in this session. A subagent only for something separate and large, or `reviewer` for a risky change.

Give Wim the design in ten lines or fewer: what he will get, what you chose, what you leave out.

## When to refactor
Refactor when the change in hand is hard *because of* the structure, in the pull request before it, without changing behaviour. Signs:
- the same knowledge must change in two places (the second time, take it apart; not the first);
- a file mixes two rows of the table in `CLAUDE.md`, or is over about 700 lines and you keep needing only one part;
- a test needs the DOM to check a rule.

Not a reason: it could be nicer, it may be needed one day, the lines are long.
How: tests green → move or rename only → tests still green, unchanged → then the new thing. Delete what nothing uses any more, in the same pull request that makes it unused; git remembers. Update the table in `CLAUDE.md`.
