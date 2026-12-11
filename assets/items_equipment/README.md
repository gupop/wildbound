# Wildbound — Items & Equipment V2

64 distinct static inventory icons in the Enchanted Woodland direction: muted moss greens, natural browns, blue-gray metal, violet shadows and restrained magical accents.

## Files

- `items-v2.png`: actual 256 × 256, 8-bit RGBA PNG, 8 × 8 grid, 32 × 32 frames.
- `items-v2.json`: Phaser 3 JSON hash atlas with 64 named, untrimmed frames.
- `items-meta.json`: stable identifiers, display names, categories, atlas keys, zero-based grid coordinates and frame dimensions.
- `individual/`: all 64 transparent 32 × 32 PNGs.
- `preview.png`: labeled contact sheet at 3× nearest-neighbor scale; checkerboard is only in the preview.
- `phaser-example.js`: scene integration example.
- `validation.json`: dimensions, alpha, frame count, category count, uniqueness and atlas-coordinate checks.
- `generation-prompt.txt`: full art-generation prompt.

Rows, from top to bottom: weapons, tools, armor, crafting materials, resources, food, recovery potions, magic items. Each row contains eight items. Item IDs match atlas frame names exactly. Index = row × 8 + column.

## Phaser 3 integration

Copy this folder into your game's assets directory. In preload:

```js
this.load.atlas('wildbound-items-v2',
  'assets/wildbound-items-v2/items-v2.png',
  'assets/wildbound-items-v2/items-v2.json');
```

Then create an icon:

```js
this.add.image(100, 100, 'wildbound-items-v2', 'iron_sword');
```

Set `pixelArt: true` in the game config and use integer display scales. Phaser's [render configuration](https://docs.phaser.io/api-documentation/3.90.0/typedef/types-core) documents the pixel-art setting. Frames have a centered origin and at least two transparent pixels of outer padding. No frame rotation or trimming is used.

## Production and verification

Artwork generated with the built-in image generation tool. The full prompt is included. The generated sheet was mechanically sliced into eight rows and columns, exported with nearest-neighbor sampling into 28 × 28 artwork regions, and packed inside 32 × 32 frames. Generated alpha is retained; no checkerboard or flat background was baked into the sprite sheet.

The written direction from the approved conversation was available; its original image attachments were unavailable for direct side-by-side matching. The final labeled preview was visually reviewed for category order and item correspondence. All 64 frames contain nonempty, unique artwork and true transparency. The exact dimensions, category counts, frame coordinates and transparent outer borders were checked programmatically.

These are inventory illustrations, not equipped-character overlays or animations. Metadata contains asset mappings only; gameplay effects, recipes, rarity and balance values remain for the game implementation. JavaScript syntax was checked; Phaser runtime and mobile rendering were not tested. No deployment or game modification was performed.
