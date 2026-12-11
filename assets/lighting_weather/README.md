# Wildbound — Lighting & Weather V2

Enchanted Woodland, procedural particle art and a shared Canvas 2D effects renderer. The preview uses the previously approved Building V2 scene (resampled to 448×272); it is not a playable game.

## Files
- `particles-v2.png`: RGBA 256×32 atlas; 8 named 32×32 cells: rain, fog, firefly, leaf, ember, flame, glow, sunbeam. The flame icon is supplied separately; the demo animates glow and embers over the existing campfire sprite.
- `particles-v2.json`: Phaser hash atlas.
- `effects.js`: WoodlandFX class with transparent overlay, interpolated 24-hour ambient color, particle simulation, rain/fog transitions, light cutouts and flicker.
- `preview.html`: self-contained offline Canvas demo with interactive controls. No CDN needed. Open in a regular browser (some file viewers block scripts).
- `phaser-demo.html`, `phaser-demo.js`: Phaser 3.90.0 sample that loads the atlas and uploads the Canvas overlay to a CanvasTexture; requires HTTP server and access to CDN. The Phaser version itself was not available for runtime testing in the creation environment.
- `scene.png` and six rendered state images, `mobile-preview.png`: real preview captures.

## Integration
Serve the folder via an HTTP server (e.g. `python -m http.server 8000`), open `phaser-demo.html`. Or use `preview.html` directly in a browser. The Phaser demo uses a fixed camera. In the actual scrolling game, transform world light positions to viewport coordinates each frame (account for zoom, scroll and camera viewport), keep UI above the overlay, and decide whether particles are world- or screen-space. No occlusion, normal maps, or shadow casting is implemented. This is ambient tint + radial glow, not Phaser Light2D. For mobile production, profile per-frame CanvasTexture uploads and consider lower update rates or Phaser-native particles.

Example: `fx.setHour(18.5); fx.setWeather('rain'); fx.auto = true; fx.dynamic = true; fx.particles = true;` Call `fx.update(deltaMs / 1000)` and `fx.render()` each frame. `fx.lights` accepts objects `{x,y,r,type}` in overlay pixels. `type` may be campfire, furnace, lantern or window. Adjust source positions to match placed world objects. The demo uses four fixed light sources. The demo's automatic time runs at 0.16 in-game hours per real second (a full cycle is 150 seconds); tune in production. Rain is cosmetic and does not water crops yet. Fog, rain and clear are mutually exclusive weather selections; time is independent. No deployment or changes to GitHub made.

## QA
PNG mode and dimensions, eight nonempty frames with transparent pixels, JSON frame bounds and alignment, Node syntax checks. Offline demo tested in headless Chromium by injecting the self-contained HTML (local file navigation was restricted); six distinct renders captured and night, rain, dynamic toggle, automatic time tested at 390×844 viewport. No JS page errors. Phaser runtime and physical device testing remain pending; CDN DNS resolution failed. Images are preview renders, not screenshots of the live GitHub game.
