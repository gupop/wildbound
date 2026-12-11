# Wildbound Terrain Tileset V2 — Enchanted Woodland

A first production-oriented, original raster terrain atlas using a muted moss / lavender / teal palette inspired by the approved concept. This pack is terrain only; trees, buildings and characters are separate packs. It does not modify the live Wildbound game.

- `terrain-v2.png`: 512 x 256 PNG, 16 columns x 8 rows, 128 tile slots, 32 x 32 px, no spacing or margins. Opaque ground tiles.
- `terrain-v2.json`: zero-based atlas group IDs, corner masks, animation groups, demo map.
- `demo-map.json`: embedded Tiled tileset definition and 28 x 17 map; GIDs are one-based (atlas index + 1). Water and cliff collision properties are coarse whole-tile flags, to refine during gameplay integration.
- `phaser-demo.html` and `phaser-demo.js`: Phaser 3.90 sample, with animated water and waterfall tiles. Serve directory using an HTTP server (for example `python -m http.server 8000`) and open `http://localhost:8000/phaser-demo.html`. CDN internet access required.
- `preview.html`: self-contained Canvas-based preview, water animation and atlas, no dependencies.
- `terrain-demo.png`: actual static tile assembly.

## Atlas IDs (zero based)
0–7 grass; 8–11 dirt path; 12–15 stone; 16–19 water; 20–23 cultivated soil; 24–27 deep water; 28–31 decorated grass (aliases of grass 4–7); 32–47 shoreline masks; 48–63 path masks; 64–79 stone masks; 80–87 cliff top; 88–95 cliff face / moss; 96–111 waterfall (four groups of four); 112–127 cultivated soil masks.

Corner masks: NW=1, NE=2, SE=4, SW=8. Add mask to the group's starting index. Mask 0 is grass and mask 15 is full target terrain. Animation sequences are 4 frames, 180 ms per frame. Some slots repeat intentionally. Cliffs are straight face/top variants, not yet a complete cliff autotile set.

QA: verified atlas dimensions, Tiled map GIDs, all 512 compatible border comparisons across four corner-mask sets, JS syntax, and visually inspected a static assembled map. Phaser runtime and mobile browser have not been verified. This pack is an initial asset revision, not the final detailed environment art.
