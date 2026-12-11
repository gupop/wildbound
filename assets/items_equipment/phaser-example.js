/* Phaser 3 scene. Put this pack in assets/wildbound-items-v2/.
   Use pixelArt: true in your Phaser.Game config. */
class WildboundItemsPreview extends Phaser.Scene {
  constructor() { super('WildboundItemsPreview'); }
  preload() {
    const base = 'assets/wildbound-items-v2/';
    this.load.atlas('wildbound-items-v2', base + 'items-v2.png', base + 'items-v2.json');
    this.load.json('wildbound-items-meta', base + 'items-meta.json');
  }
  create() {
    const { items } = this.cache.json.get('wildbound-items-meta');
    for (const item of items) {
      this.add.image(48 + item.column * 72, 48 + item.row * 72,
        item.texture, item.frame).setOrigin(0.5).setScale(2);
    }
  }
}
// Example single icon inside any scene after preload:
// this.add.image(100, 100, 'wildbound-items-v2', 'iron_sword');
