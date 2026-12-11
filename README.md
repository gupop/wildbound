# Wildbound V0.2 Alpha 2 — Enchanted Woodland Edition

Playable Phaser 3.90 survival game built on the preserved Alpha 1 simulation.

Run with `python3 -m http.server 8000`, then open http://localhost:8000/.
No installation or external CDN is required. All runtime assets and Phaser are local.

Controls: WASD/arrows or virtual joystick to move; E/Space to use a tool; 1–8 to select; F to eat. Tap the map to walk or use the selected tool. Craft equipment from the Craft menu and equip it from the inventory. Select structures or crops in their menus, then tap nearby vacant ground. Bed restores health; chest opens inventory; workbench/furnace open crafting when used from an adjacent tile. Menus pause gameplay. Save/load and automatic saves use a separate Alpha 2 storage key.

Integrated original approved packs: Character, Terrain, Forest Environment, Building & Furniture, Farming & Crops, Monsters & Bosses, Items & Equipment, Lighting & Weather, Game UI & HUD. Original pack files and ZIP SHA256 provenance are in assets/manifest.json.

Playable systems: 128×128 world; native Phaser tilemap, sprite animations and camera; collision; gathering; 16 construction choices; six crops/four stages; six monster species; hunger, stamina, combat and respawn; 64 craftable item icons/recipes; 24 inventory slots (five reserved resource stacks); weapons/armor/magic equipment; quest rewards; day/night, rain, fog, fireflies and local light sources; responsive touch controls; persistent save/load.

Alpha limitations: crops share a food inventory stack and seed pool; crafting recipes and equipment effects are grouped by category; monsters share basic pursuit AI with a stronger golem. These are functional Alpha systems, not individually balanced finished content. Original asset animations include prototype poses as documented in the packs.

Validation: tests/runtime.html executes 20 functional/runtime checks in the actual Phaser browser engine. Evidence under tests/evidence covers desktop 1280×720, portrait 390×844 and landscape 844×390. All passed. Manual pointer hold also moved the character. Viewport tests are not physical phone/device tests. The test page restores gameplay state and uses a separate temporary save key.

Preserved Alpha 1: alpha1/index.html is byte-identical to baseline commit 927fe1adca9d746b4bc3e98004360ea43ac06321; remote backup branch backup/alpha1-2026-12-11 remains unchanged. Alpha 1 storage is never migrated or overwritten.

Phaser MIT license: vendor/phaser-LICENSE.md.
