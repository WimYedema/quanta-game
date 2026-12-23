---
name: change-level
description: Change, add, review or finish a level of the game (a file in levels/), including a level pull request made with the editor.
---

# Changing a level

A level is `levels/<id>.js`; `levels/index.js` has the order of the run. Fields: `docs/LEVEL_FORMAT.md` (the part you need), and `ITEMS` in `src/builder.js` for a zone's own fields.

1. Edit the file. One element a line, lengths in g (20 px), y down. Leave out fields that have their default.
2. A new level: add its id to a zone in `levels/index.js`.
3. `npm run check -- levels`. If it says the file is not written the way the editor writes it, rewrite it:
   `node -e "const fs=require('fs'),G=require('./src/grammar/play.js'),f='levels/ID.js';const l=G.play.parse(fs.readFileSync(f,'utf8')),id=l.id;delete l.id;fs.writeFileSync(f,G.play.text(id,l))"`
4. The level's `play.plan` must win. Find one when it no longer does:
   `node -e "const L=require('./src/levels.js').zones.flatMap(z=>z.chambers).find(l=>l.id==='ID');console.log(JSON.stringify(require('./src/solver.js').solve(L,{width:60,maxT:90})))"`
   A plan that wins only by luck fails the tests, which replay it on several seeds. If the solver finds nothing, say so: the level may be too hard. Do not make it easier without asking.
5. `npm run ghosts`, then `npm run check -- levels sim`.

**A pull request from the editor** holds only the level file. Finish it on its own branch: steps 2 to 5, then the version (skill `ship`). What the level is like to play is Wim's choice; mention what you notice, change only what is broken.

Some tests in `tests/test_sim.js` are about one level by name ("level River: …"). If a deliberate change breaks what such a test says, change the test and say so in the pull request.
