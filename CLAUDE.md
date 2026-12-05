# Miguel's ExfilArea — notes for Claude

Browser FPS extraction shooter, written by Claude with Miguel (the owner).
Open `Miguel's game.html` to play. Live at https://mikecabs-dev.github.io/MiguelsExfilArea/
Repo: https://github.com/MikeCabs-Dev/MiguelsExfilArea (public, GitHub Pages from main / root).

## How the code is built
- Three.js r128 (`js/vendor/three.min.js`), plain classic `<script>` tags, no build step, no modules.
  Everything hangs off the global `G` (e.g. `G.DATA`, `G.Models`, `G.Game`).
- Must be served over http (not opened as file://) when testing — use any small static server.
- Files:
  - `js/data.js` — guns, calibers, armour, loot table, `MATS` (materials needed to buy gear).
  - `js/save.js` — profile, stash, shop buy/sell, save in localStorage (`exfil_save_v1`, settings `exfil_settings_v1`).
    `info()` migrates old saves (removed items are sold for 1 €).
  - `js/ui.js` — menus, shop, inventory, backpack drag-and-drop (64 px grid cells, R / right click rotates).
  - `js/player.js` — movement, shooting, backpack (`bpAdd`, `moveItem`).
  - `js/models.js` — guns and loot models (loot with many parts is merged into one mesh via `mergedLoot`).
  - `js/models2.js` — character models, arm IK (`pose`, `solveArm`).
  - `js/biomes.js`, `world.js`, `buildings.js`, `house.js` — maps, buildings, loot placement (`restOn` lifts loot onto visible surfaces).
  - `js/enemy.js`, `fx.js`, `util.js` (sounds), `intro.js` (intro cutscene), `main.js` (startup, pointer lock).
- Mouse + keyboard only; no touch/phone controls (Miguel decided not to add them for now).

## Game rules worth remembering
- Buying guns/armour needs money AND materials (see `MATS` in data.js):
  handguns: nails · MP5: metal + nails · AK: metal + timber · M4/SCAR/Spear: metal + spray ·
  sniper: metal + phone + tape · light helmet: rope + timber · heavy helmet: metal + hammer ·
  light vest: timber + tape · heavy vest: metal + hammer.
- Main menu has Quit (asks to save first). Credits: "Done by Claude with Miguel's help 🙂 / Thank you for playing."

## How Miguel likes to work
- Rebuild a download zip only when he asks for it. (The zip was removed from GitHub on purpose.)
- Test changes in the browser before saying they're done (check console for errors).
- Keep explanations short and non-technical; Miguel isn't a programmer.
- Git is not installed on the original PC; uploads to GitHub were done through the GitHub website
  ("Add file → Upload files"). After changes, the changed files must be uploaded to GitHub again
  so the live link and other computers get them.
- Work only in a local folder (C:/Desktop), never on JFA network drives (Z:, Y:, U:).
