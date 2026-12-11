/* Phaser 3.90 — terrain-only demo. Serve the folder via HTTP(S). */
const TILE = 32;
class TerrainDemo extends Phaser.Scene {
  preload() {
    this.load.image('terrain', 'terrain-v2.png');
    this.load.tilemapTiledJSON('world', 'demo-map.json');
    this.load.json('meta', 'terrain-v2.json');
  }
  create() {
    const map = this.make.tilemap({key:'world'});
    const set = map.addTilesetImage('terrain-v2', 'terrain');
    const layer = map.createLayer('Terrain', set, 0, 0);
    layer.setCollisionByProperty({blocked:true});
    this.cameras.main.setBounds(0,0,map.widthInPixels,map.heightInPixels);
    this.cameras.main.centerOn(map.widthInPixels/2,map.heightInPixels/2);
    const animations=this.cache.json.get('meta').animationGroups;
    const animated=[];
    layer.forEachTile(tile=>{
      const frames=Object.values(animations).find(seq=>seq.includes(tile.index-1));
      if(frames) animated.push({tile,frames});
    });
    let phase=0;
    this.time.addEvent({delay:180,loop:true,callback:()=>{
      phase=(phase+1)%4;
      // Tiled GID = atlas index + 1. All animation frames share collision state.
      animated.forEach(({tile,frames})=>{tile.index=frames[phase]+1;});
    }});
    this.input.on('pointerdown',p=>{this.dragX=p.x;this.dragY=p.y;});
    this.input.on('pointermove',p=>{if(!p.isDown)return;const c=this.cameras.main;c.scrollX-=(p.x-this.dragX)/c.zoom;c.scrollY-=(p.y-this.dragY)/c.zoom;this.dragX=p.x;this.dragY=p.y;});
  }
}
new Phaser.Game({type:Phaser.AUTO,parent:'game',width:896,height:544,pixelArt:true,antialias:false,backgroundColor:'#31364e',scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:TerrainDemo});
