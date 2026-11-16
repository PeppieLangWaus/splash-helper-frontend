# Changelog

All notable changes to this project are documented in this file.

Everything below [0.23.1] was reconstructed retroactively from the git log on 2026-08-15 — no
version was ever actually tagged or released for those entries. The numbers simulate what each
past commit would have bumped to had this file existed from the start (patch for fix/chore-ish
changes, minor for feat-shaped changes, per the version-bump convention below). [0.23.1] and
every version after it are real.

## [Unreleased]

## [0.55.2] - 2026-11-16
### Fixed
- Fix gaps and uneven corners on gear slot tiles at fractional display scales

## [0.55.1] - 2026-11-16
### Changed
- Gear Picker: item icons in inventory slots are drawn 20% larger.

## [0.55.0] - 2026-11-16
### Added
- Solo setup guide: each variant (Bind, Dragon spear, No requirements) has a "Guide Sim" section with an embedded simulator scene and the Tile Packs import buttons.
- Guides: a catalog section for advanced guides (NPC movement mechanics, Pickpocketing markers).

### Changed
- Guides: section headings now have a divider line under them.
- Solo setup guide: the static map is replaced by the Guide Sim.

## [0.54.0] - 2026-11-16
### Added
- NPC walk simulator: a scene can be embedded in a guide as a read-only view with playback controls, the current step, a Reset view button and a Fullscreen link to the full viewer. Guides can show it with a copy button for Tile Packs imports.

### Changed
- NPC walk simulator: the simulator now lives at `/tools/simulator` (the nav button reads Simulator). Old `/tools/npc-walk` links keep working.
- Guide pages now show the site navigation bar, and the Discord Bot link is hidden for now.
- The Gear Picker page has an intro describing the tool.

## [0.53.0] - 2026-11-16
### Added
- NPC walk simulator: step descriptions can be styled. `[1]` or `[NE]` shows a tile marker, and `**bold**`, `*italic*` and `__underline__` format the text, in the step picker and the read-only view. The Steps panel's help explains the syntax.

### Changed
- NPC walk simulator: a step description can now be up to 200 characters long (was 120).

## [0.52.0] - 2026-11-10
### Added
- NPC walk simulator: player actions in the sequence are drawn as red (interactable) or yellow (ground) click markers, binding spells show their Bind, Snare and Entangle icons, NPCs have Static, Default and Knight presets, there is a sequencer menu for ordering actions, and NPCs and players now turn to face where they are heading and move smoothly between tiles.
- NPC walk simulator: an Import walls from map button in the Display panel (shown with the Map icons switch) reads the walls, doors, diagonal walls, diagonal doors and pillars the game's map draws and adds them to the scene. Drag over the tiles to import, and it adds only what is not already there, so hand-placed obstacles, walls and doors stay. The map cannot show whether a wall is low or how a door swings, so walls come in full height unless Import walls as low barriers is on, and doors are closed with the default swing. It reads the icon-free tiles, so it only works on the ground floor around Ardougne. The whole import is one undo step.
- NPC walk simulator: a Map icons switch in the View panel hides the bank, stall and water icons the game's map draws, which cover some walls and doors. It needs `VITE_TILE_NO_ICONS_BASE_URL` to point at the icon-free tile set (plane 0 around Ardougne, from the `osrs_map_tiles` repo's `noicons/` folder) and is hidden without it; outside that area the icons stay. The choice is kept in this browser only.
- NPC walk simulator: the right-click menu has a Copy coordinates option that copies the clicked tile as `(x, y)`.
- NPC walk simulator: each guide step can set its own camera view (fit the scene, follow a player, or fixed tiles) in the Steps panel. The read-only view glides (pans and zooms, eased) to a step's view when the step starts; a step with no view keeps the previous one, and the old scene-wide view is now the "Starting view" used before the first step that sets one. Step views are saved with the scene and share link; older links still open as before. Panning or zooming by hand holds until the view next changes or Reset view is pressed. Reduced-motion settings skip the glide.

### Changed
- NPC walk simulator: the time controls in the read-only view have more padding around them, and the control column along the left is a little wider (380 px) so the extra step buttons fit inside it.
- NPC walk simulator: the time controls have Previous step and Next step buttons (Ctrl + Left and Ctrl + Right) that jump to where the previous or next guide step starts. Previous step goes to the start of the current step when the run is partway through it. They are disabled when there is no step to jump to.
- NPC walk simulator: the playback speed slider has two slower steps, 0.5× and 0.25×, for watching a run tick by tick.
- NPC walk simulator: walls and edge doors are now drawn inside their tile, a little off the tile edge, so they sit on top of the white and red lines of the game's map instead of between the tiles. Imported walls and doors stand in the tile the map draws them in. When placing by hand, a click near any of a tile's four sides puts the wall inside that tile, a dragged line stands in the row or column of tiles the pointer is on, and placing a wall again from the other side of its edge moves it into the other tile. Walls now have the map's shape and size too: a bar a quarter of a tile thick with square ends (a low barrier is solid too, just a darker grey), diagonal walls are steps of quarter-tile squares like the map's, and a closed edge door's line is the same thickness and now red like the map's doors. Which tile a piece stands in is saved with the scene and share link; older links open as before.
- NPC walk simulator: the read-only view now has its step picker and time controls on one bar along the bottom, with a see-through background so the scene shows behind it; the scene is fitted above the bar. The step picker shows the current step with one neighbour on each side.
- NPC walk simulator: the View panel's Block flags and Player paths switches and each NPC's overlay switches are now saved with the scene and share link, and the read-only view of a scene shows them as the author had them. Scenes saved before this still open read-only with them all hidden.
- NPC walk simulator: the Game map switch is now saved with the scene and share link too, and the read-only view shows the map unless the author switched it off.

### Fixed
- NPC walk simulator: the read-only step picker no longer starts on a blank row before the first step begins; it shows the first step.

## [0.51.2] - 2026-11-06
### Added
- NPC walk simulator: the scene canvas gets a `simulator-canvas--game-map` class while the Game map is on, and obstacles take their fill from the `--simulator-obstacle-fill` and `--simulator-obstacle-preview-fill` custom properties in `SimulatorCanvas.css`, so their look can be changed from CSS.

## [0.51.1] - 2026-11-06
### Fixed
- NPC walk simulator: with the Game map on, the area around each NPC is no longer tinted (overlapping NPCs used to darken the map more and more), and the obstacle preview is drawn solid instead of see-through.

## [0.51.0] - 2026-11-06
### Added
- NPC walk simulator: a Game map switch in the View panel draws the game's own map under the scene, lined up tile for tile with the simulator's grid (it follows zooming and the compass rotation). Map x, y and plane say which game tile the scene's tile (0, 0) sits on, to move a scene onto the right spot. The setting is kept in this browser only and is not part of share links or saved scenes yet. Map images come from Explv's map tiles (`VITE_TILE_BASE_URL` can point at your own copy).

## [0.50.2] - 2026-11-06
### Changed
- NPC walk simulator: the right-click menu now closes when the pointer moves away from it.

## [0.50.1] - 2026-11-06
### Fixed
- NPC walk simulator: the floating panels on the left now stack in a scrollable column instead of running off the screen when several are open.

## [0.50.0] - 2026-11-05
### Added
- NPC walk simulator: right-clicking the scene opens a menu with Set label / Edit label and Remove label (depending on whether the tile or NPC already has one), Walk here (when a player or NPC is selected; it follows the Path tool's tick and Walk now settings), Remove (the clicked object, or the selection when it is part of it) and Open door / Close door. Right-dragging still pans.
- NPC walk simulator: Ctrl + Shift + click removes just what is under the pointer, leaving the rest of the selection alone.
- NPC walk simulator: a label's border can be recoloured from the label editor in that menu, using a colour picker with an editable hex field and the five most recently used colours. Label colours are part of share links and saved scenes.

### Changed
- NPC walk simulator: Delete and the new remove actions no longer restart the run when nothing was removed (for example the last NPC, which cannot be removed).

## [0.49.0] - 2026-11-03
### Added
- NPC walk simulator: tiles and NPCs can have labels. The new Label tool (Ctrl + 6) gives the clicked tile, or the NPC on it, the text from its settings; Shift + click labels the tile under an NPC. A tile label can be empty, which draws a plain bordered tile marker; clicking a tile again with the same text removes its label (so does the context menu or the Remove button in the Label settings). The NPC settings also have a Label field. Labels of one or two characters are always shown inside their own tile (the text shrinks to fit, and an NPC's label sits along the bottom of its tile), longer ones (up to 40 characters) appear when you hover the tile or NPC. Labels are part of share links and saved scenes, and are shown in the view-only pages too.
- NPC walk simulator: a scene chooses what its view-only page shows, set under View-only camera in the Guide steps and view panel: Fit the whole scene (the default), Follow a player (the player and how many tiles to show around them are configurable, 2 to 30) or Fixed tiles (typed in, or taken from what the editor shows with Use the tiles in view now). The choice is saved in share links and saved scenes. Dragging or scrolling in the view-only page overrides it, and a Reset view button brings it back. The editor itself still keeps the whole scene in view.
- NPC walk simulator: saved scenes have a name and can be public or private (private by default), with a My scenes list to open, update or delete them. Admins can publish a scene as a guide scene, which opens at the fixed address /tools/npc-walk/guide-scene/<name>. Saving needs a login.

## [0.48.0] - 2026-10-31
### Changed
- The NPC walk simulator no longer puts the scene in the address bar. The Share panel creates a short link on demand: the scene is stored by the backend (`POST /simulator-scenes`) and shortened through the URL shortener, so scene size is no longer limited by URL length. Opening a `?scene=` link loads it from the backend; old `?s=` links still work.
- NPC walk simulator: the bottom bar is split into Scene tools, Time controls and a Tool settings panel (bottom-left, under the compass). Scene tools are Selection (Select, Move), Wall (Full wall, Low wall, Door), Obstacle (Obstacle, Pillar), NPC (Add / Move NPC, Add / Move Spawn, Target, Path) and Player (Player, Splasher, Blocker, Target, Path); hovering a tool lists its variants. Ctrl + 1 to 5 pick a tool, Tab / Shift + Tab cycle its options and R rotates doors. Scene tools are labelled with their names and Ctrl + number. Time controls are a tick counter, round icon buttons (Material Symbols) labelled with their keys (Left / Right arrows step, Space plays, pauses or resumes, Ctrl + Space resets) and a speed slider with a vertical thumb and 1x, 2x, 5x, 10x and 25x steps. Tool settings only appears for tools that have settings, with help text behind small ? icons.
- NPC walk simulator: the compass letters are now buttons that put that direction at the top, replacing the dropdown, and Fit view moved into the compass. A keyboard button on the right (or ?) opens a Keyboard shortcuts panel like the other menus.
- NPC walk simulator: the selected NPC's wander, max and aggression range, always-targets, respawn delay and the per-NPC range and destination display toggles moved from the Rules and Display panels into the NPC tool's settings. On/off settings are now animated Toggle On / Toggle Off icons.
- NPC walk simulator: Space no longer pans (right or middle drag still does) and Ctrl + click selects instead of erasing; Delete removes the selection. Ctrl + Z undoes and Ctrl + Y (or Ctrl + Shift + Z) redoes scene edits, up to 100 steps; dragging a piece with Move counts as one step.

### Added
- NPC walk simulator: the Select tool picks players, NPCs, spawns, walls, doors, pillars and obstacles with a draggable box or Ctrl + click, and the Move tool drags any of them to another tile, edge or corner. The Player tools switch to the type of the player you click, the NPC and Player Path tools add walk orders on a chosen tick, and the Player Target tool makes the selected player splash the NPC you click, and the NPC Target tool (click an NPC, then a player) makes that NPC continually chase the player. The heatmap target tile is now picked from the Heatmap run panel.

## [0.47.0] - 2026-10-26
### Changed
- NPC walk simulator: edge doors are now wall pieces that swing open 90 degrees about a hinge, one way only. Closed, a door blocks its own edge; open, it lies along the perpendicular edge at the hinge and blocks that instead (for movement, melee and line of sight). The bar has Hinge and Opens toward buttons for new doors, and the placement preview and placed doors show the hinge, the swing arc and the open position. Diagonal doors block a whole tile and swing 90 degrees into the tile above, below, left or right of where they closed (chosen with the Diagonal opens button), turning to the perpendicular diagonal about the matching corner. Open, they block that neighbouring tile instead.
- NPC walk simulator: a splasher that is out of range or has no line of sight now paths toward the knight's tile and only checks its range at the start of each tick, so a running splasher (2 tiles a tick) can overshoot the edge of its range. Clicked and sequenced walks still end exactly on their tile.

### Fixed
- NPC walk simulator: a chasing NPC that stands beside its target with a wall or door between them now stays where it is (keeping its aggro) instead of shuffling back and forth between two tiles. It counts as arrived once it is orthogonally next to the target as if nothing were in the way.
- NPC walk simulator: a binding spell now takes one tick to cast instead of keeping the player busy for its 5-tick casting speed. The player can walk, click doors or sequence an attack right after; the casting speed only delays the next spell or attack. Shoves still keep the player busy for 5 ticks.
- NPC walk simulator: a chasing NPC now chooses its destination the way the wiki describes for walking to an entity, but as if nothing were in the way: every tile beside the target is requested and the one with the shortest path across open ground wins, with ties going to the first found in the order west, east, south, north, south-west, south-east, north-west, north-east. It then walks there with the simple diagonal-then-straight steps, so walls and obstacles can still leave it stuck, and the chase line on the map shows that destination.
- NPC walk simulator: an NPC chasing a player now follows them onto the aggression range tiles just past its max range instead of getting stuck at the edge. The NPC keeps its aggro for as long as that player stays inside the aggression range, even without being hit again (until another player attacks it), and loses it the moment the player steps out, so it stops chasing and goes back to wandering (once it has stood still for the usual few ticks).
- NPC walk simulator: a walk, door click, shove or attack sequenced on the tick a binding spell would land no longer cancels the spell; it lands first, then the player carries on (as for autocast attacks).
- NPC walk simulator: a player who walks onto the tile a diagonal door is about to fill (the door's old tile when closing it) now triggers the door on the tick they arrive and stays on that tile, then steps off diagonally on the next tick. Orders sequenced while a door click is in progress (including that step-off) now wait until it has finished instead of cancelling it, and start on the tick after. A player who was already standing on that tile when the door was clicked still steps off it on the tick the door toggles.

### Added
- NPC walk simulator: the event log now lists every tile a player passes through on a tick, for example "Player 0 moves (17, 0) → (18, 0)", and the map draws that path as a dashed line with a dot on each tile before the one the player ends on, so a running player's steps are visible.
- NPC walk simulator: a Step back button next to Step goes back one tick, as far as the last 1000 ticks, and the bottom bar now shows the current tick. Stepping back also takes the undone ticks out of the event log and pauses playback; resetting or editing the scene clears the history.
- NPC walk simulator: a compass in the top-left lets you choose which compass direction is at the top of the map (north, east, south or west), for scenes modelled on a place that is turned in the game. It only turns the view; walls, doors, movement rules and share links are unchanged, so scenes keep their meaning. The choice is remembered in your browser, the map refits when it changes, and the numbers on players and NPCs stay upright.
- NPC walk simulator: players can be given an action sequence in the new Action sequence menu. Each action runs on its own tick, either an attack on an NPC or a walk to a tile. An attack stops the player, the first spell lands the next tick, and it autocasts until the player walks, so a second attack can't be sequenced while one is going; walking cancels the autocast (a spell due that tick still lands). Players can also shove an NPC with the dragon spear special: they walk next to it, push it one tile straight back (slipping diagonally past a single obstacle when pushed east or west) and stun it for 5 ticks. The player is busy for 5 ticks, and a stunned, still-immune or larger-than-one-tile NPC can't be shoved. Players can also cast Bind, Snare and Entangle, freezing the NPC in place for 8, 16 or 24 ticks (14, 22 or 30 with the new per-player swampbark toggle). A frozen NPC can't be frozen again, can't be bound for 5 ticks after a shove stun wears off, and the freeze shows as a blue ring. Players can also be told to open or close a door, edge or diagonal (pick it on the map). A diagonal door is used from the four tiles around the tile it currently stands in, which changes when it swings open, and otherwise follows the same timing. A player standing on the tile the door will fill (the tile it swings into when opening, its own tile when closing) steps off to a diagonal tile on the tick the door toggles. From the door's tile or beside it, or across it, the door toggles the tick after the click; from a diagonal or the tile behind the open door the player first walks a tile and the door toggles a tick later; from straight behind a closed door it opens the tick after the click and the player arrives a tick after that. NPCs can be sequenced too: each walk order sends the NPC to a tile by its usual simple pathing and is ignored while it is in combat or despawned. Sequences are saved in the share link, and the event log shows each action as it happens.

## [0.46.0] - 2026-10-26
### Added
- NPC walk simulator: splashers now walk to the nearest tile that has range and line of sight to their target knight, and keep following it as it moves or retreats. They finish a clicked route first, and blockers and paused attacks never move.
- NPC walk simulator: attacks are drawn on the tick they fire, as a bolt from the splasher to the knight with a burst that fades over the next tick.

## [0.45.3] - 2026-10-26
### Fixed
- NPC walk simulator: an NPC that starts (or is pulled) outside its max range can now retreat. It moves away from the attacker and diagonally back toward the range first, then straight, and never steps further outside the range.

## [0.45.2] - 2026-10-26
### Fixed
- NPC walk simulator: the shareable link and address-bar URL no longer stop working once a scene has a few hundred walls or obstacles. Links now store runs of adjacent tiles compactly, so large rooms and long walls fit; older links still open.

## [0.45.1] - 2026-10-25
### Fixed
- Gear picker: signed-in users can keep multiple saved loadouts. A "Your loadouts" dropdown switches between them or starts a new one, instead of every Save overwriting the last loadout the picker reopened on.

## [0.45.0] - 2026-10-25
### Added
- NPC walk simulator: a Target tile tool marks a tile, and a heatmap run reports how often the NPC reaches it and how long it takes (median, mean and 90th percentile).
- NPC walk simulator: heatmap runs now also report the tiles used, the most visited tile and its share of time, time spent in combat, runs that despawn and the time to the first despawn, with a legend for the heatmap colours.
- NPC walk simulator: the tile under the pointer is shown above the bottom bar, with its visit count and share of time after a heatmap run.

## [0.44.0] - 2026-10-25
### Added
- NPC walk simulator: the grid is now infinite, so you can draw and zoom out in any direction. Only the area around the NPC's ranges and the things you place is simulated.
- NPC walk simulator: the tool bar, play controls and Fit view now sit in a bar at the bottom, and the menus are floating circles on the right that stay in place and open into panels.
- NPC walk simulator: scroll to zoom toward the cursor, pan with a right or middle drag or Space + drag, and hold Ctrl while clicking to erase.
- NPC walk simulator: dragging with the Wall tool draws one straight wall with a live preview.
- NPC walk simulator: Display toggles for the wander, max and aggression ranges, and a "What is this?" tile under the nav bar like the other pages.
### Changed
- NPC walk simulator: the aggression range is a plus shape centred on the NPC's spawn, and attacks need line of sight.
- NPC walk simulator: the page fills the screen below the nav bar and no longer scrolls.

## [0.43.0] - 2026-10-25
### Added
- NPC random walk simulator at /tools/npc-walk (NPC Walk in the nav): place an NPC, walls between tiles, obstacles, players, blockers and splashers on a resizable grid, then step or play the walk tick by tick.
- The simulator follows the documented rules: wandering inside the wander range, tile blocking by players and NPCs, stuck NPCs despawning and respawning, splashers needing line of sight, and NPCs chasing or retreating from attackers depending on the aggression range.
- Simulator heatmap runs simulate thousands of ticks and report time spent blocked, despawns and the farthest distance from spawn.

## [0.42.0] - 2026-10-25
### Added
- Gear picker: admins can assign a saved loadout to a guide (Normal Knight, Optimal setup) or unassign it.
### Changed
- Guides now load their gear and inventory display from the setup assigned to the guide, instead of a hardcoded loadout slug. Requires the backend's `/guide-loadouts` routes; until a setup is assigned, the guide shows an error in place of the gear panel.

## [0.41.2] - 2026-10-24
### Changed
- Gear picker: nudged the equipment grid spacing and the gap above the inventory toolbar.

## [0.41.1] - 2026-10-24
### Changed
- Guides: the Solo setup guide is listed under pickpocketing setup, the section labels use the accent colour, and link previews show runelite.net/plugin-hub as their link label.

## [0.41.0] - 2026-10-24
### Added
- Guides: requirement items, highlighted code block lists and a tile style for guide content.
### Changed
- Reworked the Normal Knight and Solo setup guides, with smaller wording updates to the Sticky Knight and Optimal setup guides.

## [0.40.0] - 2026-10-24
### Added
- Explv map embed: guides can now draw filled polygon overlays on the map.

## [0.39.0] - 2026-10-24
### Added
- Gear picker: stackable items in the inventory now have a quantity (default 1), shown in the OSRS style — yellow up to 99999, white as `100K`, green as `10M` — and set from the right-click "Set quantity" option (accepts `500`, `10k`, `2.5m`). Non-stackable items show no number.
- Quantities are saved and shared with the loadout and restored when it is opened.
### Changed
- Guide gear panels now load the equipment and inventory from a saved loadout slug, including the inventory's quantities, instead of a hard-coded item list.

## [0.38.0] - 2026-10-23
### Added
- Gear picker: sharing while signed in now creates the loadout once, moves the URL to its `/gear/<slug>`, and replaces the Share button with a Save button that updates that same loadout.
- Gear picker: the inventory is now saved and shared with the loadout and restored when a slug is opened.
### Fixed
- Gear picker: pressing Share repeatedly on an unchanged anonymous loadout no longer creates a new link each time.

## [0.37.0] - 2026-10-21
### Added
- Replace the equipment and inventory screenshots in the optimal setup guide with read-only gear picker panels (`GuideGearPanel`) that match the spellbook image's size.
### Changed
- Make the equipment guide card show only the equipment diamond (no name link or GE cost) and the inventory guide card drop the toolbar spacing, so both sit at a 240px width and the spellbook image's height.

## [0.36.0] - 2026-10-21
### Added
- Merge the `content/guides` branch: a guides hub (`/guides`) with pickpocketing, normal-knight, sticky-knight, RuneLite plugin, optimal/mobile/solo setup and chat-commands guides, plus the `LinkPreview` (OSRS Wiki, Discord invite and RuneLite Plugin Hub previews), `ExplvMap`, `Faq` and `GuideFigure` components and a `findDaxPath` pathfinder API client.
- Add a collapsible "What is this?" `InfoCorner` under the nav bar on every logged-in view, SEO metadata (`index.html`, `robots.txt`, `sitemap.xml`) and a per-domain nav brand name (`getBrandName`, "Ardy Hosts" on ardy.host).
### Changed
- Reorganize the file structure: colocate views with their own panels and hooks, split `components/chatbox/` into `hooks/`, `utils/` and `data/`, and split `views/guides/` into `content/`, `components/`, `style/`, `hooks/` and `data/`.
### Fixed
- Scope the main nav styling to `.main-nav` so it stops leaking onto guide tables of contents, bold guide ordered-list markers, fix link-preview tooltip positioning and thumbnail sizing, and clear the outstanding ESLint problems (including `setState` inside effects).

## [0.35.3] - 2026-10-21
### Changed
- Make the gear picker's mode button show the icon of the panel it switches to: the inventory icon on the equipment panel and the equipment icon on the inventory panel, instead of glowing while inventory mode is on.

## [0.35.2] - 2026-10-21
### Removed
- Remove the optional title from the read-only inventory guide panel, so it shows only the slots and items.

## [0.35.1] - 2026-10-21
### Added
- Show an item's name in a styled tooltip that follows the cursor when hovering a slot in the read-only equipment and inventory panels.

## [0.35.0] - 2026-10-21
### Added
- Add a read-only `GuideGearPanel` for guide content: `mode="equipment"` shows a shared loadout's equipment panel, and `mode="inventory"` shows a 4×7 inventory panel with its contents configured inline (item ids and names, no quantities).
### Changed
- Let the gear picker's inventory grid render read-only, with no hover box or click handling when no click handler is given.

## [0.34.0] - 2026-10-21
### Added
- Add an inventory mode to the gear picker: a button under the equipment panel switches it to a 4×7 grid of 28 invisible slots (shown on hover) that you fill with any item from the item picker; the inventory is kept in your local draft, and the Bonuses panel slides out of the way behind the middle panel while it's on.
- Ctrl+click adds slots to the selection in both modes so one pick fills them all, clicking away from the slot grid and item picker deselects inventory slots, and the item picker's header shows how many slots are selected.
- Add a right-click menu to the middle panel: Select, Clear, Clear all and Cancel for equipment, and Select/Unselect, Select all, Remove, Remove all and Cancel for the inventory.
### Fixed
- Stop the item picker equipping a shield while a two-handed weapon is equipped.

## [0.33.1] - 2026-10-21
### Changed
- Shorten the fade at the bottom of the gear picker's item list and stop it running under the scrollbar.

## [0.33.0] - 2026-10-21
### Added
- Make the gear picker's Stats button a toggle that marks each item in the item picker with one to three green + or red - signs, showing how much better or worse its biggest stat change is than the other items in the list; Melee STR, Ranged STR and Magic DMG are each compared only against themselves.
### Changed
- Move the Clear all button to the end of the gear picker's toolbar.

## [0.32.0] - 2026-10-21
### Added
- Navigate the gear picker's item list with the arrow keys and press Enter to equip the highlighted item, with its stat difference previewed as you move.

## [0.31.0] - 2026-10-21
### Added
- Make the gear picker's search button a toggle between searching items for the selected slot and searching every slot, equipping a picked item into its own slot.

## [0.30.0] - 2026-10-21
### Added
- Let the gear picker's item list scroll through every item for a slot instead of stopping at the first 30, rendering only the rows on screen so long lists stay fast.
### Changed
- Scroll the item list back to the top whenever the search text changes.

## [0.29.0] - 2026-10-21
### Added
- Add a row of square, pixel-art buttons under the gear picker's equipment grid: Stats, Clear all, Value and Search, with a hover look and an accent-coloured glow on the icons that toggle.
- Toggle the gear picker's total cost between the full amount (29.300.000) and an abbreviated one (29.3M) with the Value button.
### Changed
- Show the gear picker's full total cost with dot-separated thousands instead of commas.

## [0.28.0] - 2026-10-20
### Added
- Preview an item's effect on the gear picker's bonuses by hovering it in the item picker, with each stat's change shown in green, red or unchanged.
- Keep the item picker's search text when switching equipment slots, and select it so the next keystroke replaces it.

## [0.27.0] - 2026-10-20
### Added
- Draw the gear picker's panels, bonuses, safety indicator and cost in the game's pixel font, with a remove-item button in the item picker.
- Keep the item picker open after choosing or removing an item, and remember the in-progress loadout across page refreshes.

## [0.26.7] - 2026-10-20
### Changed
- Move the pixel-font text renderer out of the chatbox folder so other pages can share it, and let it draw bold text and keep a consistent baseline across strings.
## [0.26.7] - 2026-09-04
### Fixed
- Stop the chat feed from opening a WebSocket for every one of `useChatFeeds`' fixed slots regardless of use — a slot with no linked community now opens no socket at all until one is actually linked, instead of sitting connected-but-idle. Cuts a typical page load (2 linked communities today) from up to 10 sockets down to ~2.

## [0.26.6] - 2026-09-04
### Fixed
- Send a lightweight `HELLO` message the instant the chat-feed WebSocket opens, even before a community/channel is selected — the backend now closes any connection that stays silent for a few seconds (to cut off scanner traffic), which was also closing legitimate idle chat viewers and forcing a reconnect loop.

## [0.26.5] - 2026-08-31
### Fixed
- Reconnect the live chat feed's WebSocket with exponential backoff and jitter instead of a flat 3-second retry, so a socket that keeps closing right away (e.g. a proxy idle timeout) doesn't hammer the server with a new connection every 3 seconds forever.

## [0.26.4] - 2026-08-31
### Fixed
- Update the community settings page's live-chat panel to register Friends Chat by its owner's RSN instead of its in-game name, matching splash-helper-backend's updated chat-relay contract — the old "Friends Chat name" field was silently ignored by the backend, so saving it never actually registered anything.

## [0.26.3] - 2026-08-19
### Fixed
- Normalize spell names before looking up their icon, so real session data's "Fire Strike" (space-separated, as sent by the RuneLite plugin) resolves the same icon as dev/fake data's "FIRE_STRIKE" — previously only the latter shape matched, which is why the icon only ever appeared to be missing in production.

## [0.26.2] - 2026-08-19
### Fixed
- Surface the "Missing icon" console warning in production builds too, not just dev — a name/spell that fails to resolve renders nothing with no failed network request to spot, so the warning was the only trace and it was being stripped exactly where nobody has devtools open.

## [0.26.1] - 2026-08-19
### Fixed
- Register the skulled knight icon paths in `icons.ts` so `knight.skull.normal`/`knight.skull.sticky` actually resolve instead of silently rendering nothing.

## [0.26.0] - 2026-08-19
### Added
- Extract the splasher card into its own SessionPanel component, and redesign its stat tiles with pixel-font labels/values, per-tile icon placement (start/end/label), and wrapped two-line labels (e.g. "Session / Start time").

## [0.25.0] - 2026-08-19
### Added
- Redraw the knight-type, session-start, and last-update icons at a larger, sharper 18x18, and add skulled knight icon variants (normal + sticky).

## [0.24.1] - 2026-08-19
### Fixed
- Drop the stray space before the AM/PM suffix in relative time labels (e.g. "2:30PM" instead of "2:30 PM").

## [0.24.0] - 2026-08-19
### Added
- Support multi-line labels in PixelText (split on `\n`), with every line sharing a consistent row height based on the font's full ink bounds rather than each line's own glyphs.

## [0.23.2] - 2026-08-19
### Changed
- Wrap Tile's decorative corner/edge/background layers in their own container, so content can layer above them predictably.

## [0.23.1] - 2026-08-15
### Added
- Add this retroactive CHANGELOG.md documenting the full project history.

## [0.23.0] - 2026-08-15
### Added
- Add an option in the dev view to pin fake sessions so the inactivity sweep won't auto-clear them.

## [0.22.2] - 2026-08-12
### Changed
- Make the vote ratio bar resizable via 3 CSS variables.

## [0.22.1] - 2026-08-12
### Fixed
- Correct vote ratio bar colors against the exact SVG reference.

## [0.22.0] - 2026-08-12
### Added
- Pixel-match the vote ratio bar to the reference asset.

## [0.21.0] - 2026-08-12
### Added
- Add a like/dislike ratio bar to the vote section.

## [0.20.0] - 2026-08-12
### Added
- Add anonymous like/dislike voting to splasher cards.

## [0.19.0] - 2026-08-12
### Added
- Add like/dislike button icon assets.

## [0.18.2] - 2026-08-12
### Fixed
- Show the live nearby player count instead of the cumulative unique pickpocketer count.

## [0.18.1] - 2026-08-12
### Fixed
- Fix duplicate archive messages.

## [0.18.0] - 2026-08-12
### Added
- Parse mod/ironman status icons from the chatbox sender name.

## [0.17.0] - 2026-08-12
### Added
- Add OSRS clan rank title icons to the chatbox.

## [0.16.1] - 2026-08-11
### Fixed
- Remove an incorrect info message.

## [0.16.0] - 2026-08-10
### Added
- Add multi-community Friends/Clan Chat linking, filtered tabs, and chat commands to the chatbox.

## [0.15.0] - 2026-08-09
### Added
- Add real tab filtering, live Friends/Clan Chat feeds, and local persistence to the chatbox.

## [0.14.0] - 2026-08-07
### Added
- Add an OSRS-style chatbox component to the active worlds view.

## [0.13.3] - 2026-08-07
### Changed
- Update the contact email address.

## [0.13.2] - 2026-08-07
### Changed
- Update the Discord bot invite URL.

## [0.13.1] - 2026-08-07
### Changed
- Update the site title and favicon.

## [0.13.0] - 2026-08-06
### Added
- Add a Discord bot invite page with Terms of Service and Privacy Policy.

## [0.12.1] - 2026-08-06
### Fixed
- Fix an inaccurate player count.

## [0.12.0] - 2026-08-05
### Changed
- Rework the overall UI.

## [0.11.0] - 2026-08-05
### Changed
- Redesign the live-sessions tiles and icons.

## [0.10.1] - 2026-08-02
### Fixed
- Restore icons and fonts lost from an earlier WIP commit.

## [0.10.0] - 2026-08-01
### Added
- Add community config options.

## [0.9.0] - 2026-07-31
### Added
- Show splasher API tokens in the admin users table.

## [0.8.0] - 2026-07-31
### Added
- Add the Account Settings view, community ranks/invite UI, and a rank-linked splasher feed.

## [0.7.0] - 2026-07-29
### Added
- Add a password reset feature.

## [0.6.1] - 2026-07-27
### Fixed
- Restore admin community-eligibility controls that were lost in a rebase.

## [0.6.0] - 2026-07-27
### Added
- Add per-community and per-splasher Discord webhook settings UI.

## [0.5.0] - 2026-07-11
### Added
- Auto-login as the dev admin locally, and link usernames to their session history.

## [0.4.0] - 2026-07-11
### Changed
- Redesign My Sessions as a commit-log-style list with an activity heatmap.

## [0.3.0] - 2026-07-11
### Added
- Add a dev-only panel for managing fake active sessions locally.

## [0.2.4] - 2026-07-11
### Fixed
- Fix a hardcoded URL.

## [0.2.3] - 2026-07-10
### Changed
- Add an environment variable for the API base URL and update the proxy configuration.

## [0.2.2] - 2026-07-10
### Changed
- Update the base URL.

## [0.2.1] - 2026-07-10
### Changed
- Adjust the Dockerfile for the deployment platform.

## [0.2.0] - 2026-07-10
### Added
- Add the basic site shell and initial pages.

## [0.1.0] - 2026-04-03
### Added
- Initial project scaffold (Vite + React + TypeScript).
