---
name: change-level
description: Change, add, review or finish a level of the game (a file in levels/), including a level pull request made with the editor.
---

# Changing a level

A level is `levels/<id>.json`; `levels/index.json` lists them in the order of play. Fields: `docs/LEVEL_FORMAT.md`. How it looks: skill `visual-design`.

1. Edit the file. One element a line, lengths in g, y down; you travel up. A new level: add its id to `levels/index.json`.
2. `npm run check -- engine` says what is wrong. If the file is not written the way the editor writes it:
   `node -e "const fs=require('fs'),L=require('./src/levels.js'),f='levels/ID.json';fs.writeFileSync(f,L.text(L.parse(fs.readFileSync(f,'utf8'))))"`
3. `play.plan` must win on all four seeds. To look for one:
   `node -e "const fs=require('fs'),L=require('./src/levels.js');require('./src/engine/world.js');const S=require('./src/engine/solver.js'),l=L.parse(fs.readFileSync('levels/ID.json','utf8')),j=S.start(l,Quanta.world(l));while(!j.done)j.step(1e3);console.log(JSON.stringify(j.plan))"`
   If nothing is found, say so; do not make the level easier without asking.
4. How forgiving is it? Replay the plan with its last change 0.2 s and 0.5 s earlier and later (`Quanta.sim.replay(world, plan, seed)`: `status`, `home`, `taken`). Early levels should survive 0.5 s, and a mistake should cost a try, not the level.
5. Look at it: `npm run render -- levels/ID.json`.

**A pull request from the editor** holds only the level file. Finish it on its own branch: steps 1 to 5, then skill `ship`. What the level is like to play is Wim's choice; mention what you notice, change only what is broken.
