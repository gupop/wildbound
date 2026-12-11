/* Phaser 3 demo: run via HTTP(S), with the files in this directory. */
const config = {
  type: Phaser.AUTO, parent: 'game', width: 896, height: 544,
  pixelArt: true, roundPixels: true, backgroundColor: '#292c3d',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: {
    preload() {
      this.load.atlas('forest', 'forest-v2.png', 'forest-v2.json');
      this.load.image('terrain', 'terrain-demo.png');
      this.load.image('traveler', 'character-preview.png');
      this.load.json('placement', 'scene.json');
      this.load.json('environment-meta', 'environment-meta.json');
    },
    create() {
      this.add.image(0, 0, 'terrain').setOrigin(0, 0).setDepth(-1);
      for (const {name, x, y} of this.cache.json.get('placement')) {
        this.add.image(x, y, 'forest', name).setOrigin(0.5, 1).setDepth(y);
      }
      this.traveler = this.add.image(250,306,'traveler').setOrigin(0.5,1).setDepth(306);
      this.keys = this.input.keyboard.createCursorKeys();
      this.input.on('pointerdown', p => {
        this.target = {x: p.worldX, y: p.worldY};
      });
    },
    update(_time, dt) {
      const p = this.traveler; const k = this.keys;
      let x = Number(k.right.isDown)-Number(k.left.isDown), y = Number(k.down.isDown)-Number(k.up.isDown);
      if (x || y) this.target = null;
      if (this.target) {
        x = this.target.x-p.x; y = this.target.y-p.y;
        if (Math.hypot(x,y)<3) {this.target=null; x=y=0;}
      }
      const len = Math.hypot(x,y);
      if (len) {const step = Math.min(dt,50)*0.09; p.x = Phaser.Math.Clamp(p.x+x/len*step,0,896); p.y=Phaser.Math.Clamp(p.y+y/len*step,48,544);}
      p.setDepth(p.y);
    }
  }
};
new Phaser.Game(config);
