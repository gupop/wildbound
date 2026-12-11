class BuildingPreview extends Phaser.Scene {
 preload(){ this.load.atlas('building','building-v2.png','building-v2.json'); this.load.image('background','background.png'); this.load.json('placements','placements.json'); this.load.json('buildingMeta','building-meta.json'); }
 create(){ this.add.image(0,0,'background').setOrigin(0); const metadata=this.cache.json.get('buildingMeta'); for(const p of this.cache.json.get('placements')){ const m=metadata[p.name]; this.add.image(p.x,p.y,'building',p.name).setOrigin(m.origin.x,m.origin.y).setDepth(m.category==='floor'?1:10+p.y); } }
}
new Phaser.Game({type:Phaser.AUTO,width:896,height:544,pixelArt:true,roundPixels:true,backgroundColor:'#303344',scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:BuildingPreview});
