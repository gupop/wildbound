// Phaser 3 adapter: draws the approved static scene behind the reusable HTML UI.
// In a real gameplay scene, replace the demo bridge with game-owned state/actions.
class WoodlandUIDemo extends Phaser.Scene {
 constructor(){super('WoodlandUIDemo')}
 preload(){this.load.image('woodland-scene','scene.png');this.load.atlas('ui-icons','ui-atlas.png','ui-atlas.json')}
 create(){const background=this.add.image(0,0,'woodland-scene').setOrigin(.5);const layout=()=>{const w=this.scale.width,h=this.scale.height; background.setPosition(w/2,h/2).setScale(Math.max(w/background.width,h/background.height))};layout();this.scale.on('resize',layout);const handle=e=>{this.registry.set('lastUIEvent',e.detail)};window.addEventListener('wildbound:ui',handle);this.events.once('shutdown',()=>window.removeEventListener('wildbound:ui',handle));}
}
new Phaser.Game({type:Phaser.AUTO,parent:'phaser-host',width:document.getElementById('game').clientWidth,height:document.getElementById('game').clientHeight,pixelArt:true,scale:{mode:Phaser.Scale.RESIZE},scene:WoodlandUIDemo,transparent:true});
