# Wildbound Game UI & HUD V2
Enchanted Woodland / mobile-first UI prototype (English labels).

## Start
- `preview.html` is a self-contained offline HTML preview. Open in a browser that executes JavaScript. Use landscape on mobile.
- To try the Phaser adapter, serve the extracted directory with a local/static web server, then open `phaser-demo.html`. Phaser 3.90.0 is loaded from jsDelivr; network access is required. Without Phaser, the HTML preview remains visible.
- This package is not deployed to the Wildbound GitHub repository.

## Components
HUD: HP, stamina, hunger, portrait, time, minimap, joystick, hotbar (8 slots), Use and Eat. Panels: 24-slot inventory, crafting, building, equipment, quest journal, settings and main menu. UI icon atlas: 32 named RGBA frames of 32 × 32 px in a 256 × 128 px atlas. Individual PNGs in icons/. CSS includes responsive panels and reusable button/slot/track treatments.

## Phaser integration
`ui.js` currently owns simulated demo state. It emits `wildbound:ui` CustomEvents on window, with detail.type of move/select/use/eat/assign/craft/place/equip/unequip/setting/open/close. The Phaser demo loads the approved static scene and atlas, and records the most recent UI event in the scene registry (`lastUIEvent`). Replace the mock state mutations with the game inventory, physics, combat, save and settings systems when integrating. The joystick moves a preview cursor/minimap dot, not the baked-in player. The minimap is a scene thumbnail and the building action only simulates placement. No real save, audio, camera, or collision. Some icons are placeholder designs because the separate Items V2 pack was unavailable in the current workspace. Settings are state-only. Some compact mobile controls are 38–40 px rather than the preferred 44 px; review touch spacing before release.

```js
this.load.atlas('ui-icons', 'ui-atlas.png', 'ui-atlas.json');
// after preload:
this.add.image(32, 32, 'ui-icons', 'heart');
```

## QA
Chromium: preview HTML executed with all assets embedded, tested HUD and 7 panels, use/eat, crafting and resource deductions, placement counter, inventory assign, equipment, settings, keyboard and joystick pointer drag, 844 × 390 landscape and 390 × 844 portrait; no JavaScript errors in tested flows. Node syntax checks passed. Atlas dimensions, frame bounds and transparency checked. Phaser runtime and actual mobile touch devices not tested. `preview-board.png` is made from actual browser screenshots. Not a complete gameplay build.
