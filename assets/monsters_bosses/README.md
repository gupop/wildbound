# Wildbound Monsters & Bosses V2
Enchanted Woodland prototype art. Six monsters, 5 sequences x 4 frames each (120).
- Atlas: 2048 x 1024, fixed 128 x 128 cells; 8 unused cells. Transparent RGBA.
- Individual sheets: 512 x 640, rows idle/move/attack/hurt/death; 4 columns.
- Load via `this.load.atlas('monsters','monsters-v2.png','monsters-v2.json')`; metadata supplies names, FPS, repeat, suggested body and anchor. Frame origin (0.5, 0.9375), based on ground at y=120. Use depth based on world foot position.
- Animal sprites face left; flipX for right, no north/south art. Other monsters are front-facing.
- Source artwork has four poses per species; animations reuse poses and procedural scaling, tint and fade. Hurt/death are not hand-drawn. Some attack effects are baked in. Collision, AI, combat timing and HP are not implemented.
- Preview HTML is offline; Phaser demo uses CDN and must be served via HTTP (e.g. GitHub Pages or local static server). Phaser runtime and mobile not tested.
- No game deployment.
