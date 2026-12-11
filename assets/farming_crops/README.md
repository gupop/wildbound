# Wildbound Farming & Crops V2

36 named frames, 4 columns x 9 rows, 32x32 px. Crops are sprout/young/developing/mature. The crop overlay retains a small illustrated soil mound; dry/wet soil is a separate base tile. Props were extracted from concept art; six seed bags have distinct pixel emblems. Scarecrow is a compact 32px sprite, not a full-height object.

Use `this.load.atlas('farm','farming-v2.png','farming-v2.json')` or load as a spritesheet with frameWidth/frameHeight 32. Render the soil first, then crop at identical coordinates with origin (0.5,1). `farming-meta.json` has the named index mapping. Run `python -m http.server 8000` inside this folder and open `phaser-demo.html` from localhost. Internet is needed for Phaser CDN. Tap crop to toggle demo soil; growth/game logic is not implemented.

QA: frame dimensions, alpha, index order, PNG round-trip and JS syntax checked. Phaser runtime and mobile not tested. The asset preview is actual sprites composited onto existing assets, not a screenshot of the live game.
