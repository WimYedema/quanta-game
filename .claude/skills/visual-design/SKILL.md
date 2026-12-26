---
name: visual-design
description: Owns how Quanta looks. Use when designing or restyling a level, an element, a game screen or part of the editor's drawing, when proposing a new visual element, or when judging whether something fits the visual grammar.
---

# Designing in the visual grammar

`docs/VISUAL_GRAMMAR.md` is the law: read the sections for the elements you touch, and "Left out on purpose". `docs/specimen/composed.html` is the reference for a whole screen (render it, never read it: it is generated and huge).

## The attitude
Print, not screen: flat ink on paper. The Designers Republic, some art deco, 1984. Three things carry every picture: black walls with weight, bands of charge, and empty paper. Movement is the only light effect there is.

## Composing a screen (a phone shows 32g × about 70g)
1. **One idea a screen.** Decide what the player must see first, and give it the most contrast and the most room.
2. **Tunnel first:** 8g if flows line both walls, else 3 to 8g. Make the two walls differ (weight, or which side is slanted). A place that matters changes width or shape.
3. **Flows next.** They explain themselves by where they come from and where they go: bring them in from an edge and lead them off one. Thin outside (1g), wider where it matters (2g at a crossing).
4. **Open ground last.** Leave most of it empty. At most one poster or one large word with the lead a screen, beside the moment it is about.
5. **Depth:** faint walls on the floor below, running against the direction of the tunnel.

Asymmetry over symmetry; align to the grid, not to the centre. If a screen feels dull, enlarge or remove something. Do not add small things.

## Meaning before decoration
- A colour says who owns something: blue Plus, orange Minus, violet the system, yellow the third, grey mass without charge. Never use one because it looks good.
- Shape says what it does: a pulse has a short dotted head and a tail twice as long, dashed is waiting, solid is happening.
- In the game a state shows on the thing itself: old colour slipping out from behind (changing), a thinning ring (fading), shrinking (being taken).
- No glow, gradient, blur, shadow, soft rounded panel or transparency to soften. A panel is a small chamber: a coloured wall round paper, slanted corners outside, round inside.
- Words: Archivo, wide and heavy for a title, 500–600 to read. A voice shows its script first, then plain English, two short sentences at most.

## A new element
Try to say it with what exists. If that fails: draw it in its allowed and forbidden form, give it one line in VISUAL_GRAMMAR.md, a rule in `rules.js` if it can be checked, then `render.js`. Show Wim the picture before it goes into the engine.

## Look at it
- A level: `npm run render -- <id>` (or `world`: all of it), then view `/tmp/quanta-level.png`, cropped to a screen of 70g.
- The game: `npm run smoke`, then `/tmp/editor-title.png` and `/tmp/editor-game.png`.

Judge at phone size: can you tell in one second where you are, where you will be pulled, and what comes next? Zoom in on every place where two things meet. `rules.check` finds broken rules; it does not find a dull picture. You do.
