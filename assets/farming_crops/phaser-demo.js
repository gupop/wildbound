const crops = ['carrot','tomato','cabbage','wheat','pumpkin','strawberry'];
const stages = ['sprout','young','developing','mature'];
class FarmDemo extends Phaser.Scene {
 preload(){this.load.atlas('farm','farming-v2.png','farming-v2.json');}
 create(){this.cameras.main.setBackgroundColor('#929d78'); crops.forEach((crop,y)=>stages.forEach((stage,x)=>{const px=44+x*68,py=40+y*42; const soil=this.add.image(px,py,'farm',y%2?'soil_wet':'soil_dry').setOrigin(.5,1); const plant=this.add.image(px,py,'farm',`${crop}_${stage}`).setOrigin(.5,1).setInteractive(); plant.on('pointerdown',()=>soil.setFrame(soil.frame.name==='soil_wet'?'soil_dry':'soil_wet'));}));}
}
new Phaser.Game({type:Phaser.AUTO,width:300,height:275,pixelArt:true,roundPixels:true,scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:FarmDemo});
