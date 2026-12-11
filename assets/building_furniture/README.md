# Wildbound Building & Furniture V2
18 PNG frames (16 original sprites, two mirrored floor variants); 32px grid; 512x512 JSON hash atlas.
Load with `this.load.atlas('building','building-v2.png','building-v2.json')`. Use `setOrigin(0.5,1)`, depth by world Y, and ground tiles at lower depth. The collision rectangles are suggested relative to origin; closed door blocks passage until the game implements state.
Run `python -m http.server 8000` here, then open phaser-demo.html. Demo needs internet for Phaser CDN. No physics, building editor, roof hiding or door toggling implemented. Modular front wall/window/door and floor pieces provided; side/corner walls, vertical fence, roof join/end pieces and a seamless tile system are not yet complete. Cottage is a separate prebuilt sprite, not a modular assembly. Campfire and furnace are static art.
Actual art generated with AI, alpha thresholded, fitted and exported; small details can be lost and edges may need manual cleanup. Runtime not verified.
