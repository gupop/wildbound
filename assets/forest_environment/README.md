# Wildbound Forest & Environment V2
Enchanted Woodland art direction. 16 transparent RGBA sprites, derived from generated concept artwork by cropping, removing the baked checkerboard, and nearest-neighbor resizing. The world uses a 32×32 tile grid; environmental props have variable dimensions to allow large canopies and ruins.

- `sprites/`: individual transparent PNG files.
- `forest-v2.png` + `forest-v2.json`: 512×512 Phaser 3 JSON hash texture atlas, 16 named frames, 4px gaps between packed rectangles.
- `environment-meta.json`: size, category, origin, candidate collision footprint and harvesting flag. Collision values are suggestions only; notably the ruin arch needs two separate pillar bodies if traversal is desired. No gameplay integration yet.
- `asset-preview.png`: individual sprites at native scale.
- `scene-preview.png`: composed using actual sprites, approved Terrain V2 example and Character V2 idle frame. No post-processing lighting. The included terrain and character preview images are existing project assets for this demo, not new atlases.
- `phaser-demo.html` / `.js`: depth sorting test with keyboard arrows or tap-to-move. It uses a static terrain background and static idle character, not the full game. No collision or harvesting in demo.

## Loading the atlas
```js
this.load.atlas('forest', 'forest-v2.png', 'forest-v2.json');
// create():
this.add.image(x, y, 'forest', 'pine_teal').setOrigin(0.5, 1).setDepth(y);
```
Set `pixelArt: true` in Phaser configuration; depth-sort objects and character using their foot y coordinates. Use smaller trunk-only collision shapes rather than entire canopy.

## Running the demo
Serve this folder using an HTTP server (for example `python3 -m http.server 8000`) and open `http://localhost:8000/phaser-demo.html`. Internet access is required to load Phaser CDN. All sprite frames have been validated for alpha transparency, atlas extraction and dimensions. Phaser runtime and mobile interaction have not been tested. The background was removed automatically; fine edge pixels may need manual cleanup for production use.
