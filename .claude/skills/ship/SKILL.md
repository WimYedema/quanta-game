---
name: ship
description: Finish a change to this repository and put it up as a pull request - version, docs, checks, description.
---

# Shipping a change

1. Work on a branch with one subject. If it needs work that is not merged yet, branch from that and name the earlier pull request.
2. `npm run bump -- <version>` when anything in `src/`, `levels/` or the two HTML files changed: minor for something Wim can use, patch for a fix.
3. Docs, only where they are now wrong: README (keys, files), `docs/LEVEL_FORMAT.md` (the format), the table in `CLAUDE.md`.
4. `npm run check`, once. Look at the screenshot that shows the change (`/tmp/editor-*.png`).
5. Commit: the first line says what changed for the person using it, with the version.
6. The pull request, for a reader who does not read code: what he can do now, what looks or works differently, what was not tested. Short.
7. Merged by squash, a branch that builds on it needs `git rebase --onto origin/main <old base>` before it can be merged.

Ask Wim about how the game plays or looks, and about anything that cannot be undone. Decide the rest, and say what you decided.
