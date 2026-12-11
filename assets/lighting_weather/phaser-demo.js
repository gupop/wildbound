/* Phaser 3.90 demo: static camera, same verified canvas renderer as offline preview.
   Load after phaser.min.js and effects.js. Use HTTP rather than file://. */
class LightingScene extends Phaser.Scene {
  preload(){this.load.image('woodland','scene.png');this.load.atlas('weather-particles','particles-v2.png','particles-v2.json');}
  create(){
    this.add.image(0,0,'woodland').setOrigin(0);
    const fx=this.fx=new WildboundFX.WoodlandFX(this.textures.get('weather-particles').getSourceImage(),448,272);
    // CanvasTexture owns its canvas. Copy the transparent overlay each frame.
    this.overlay=this.textures.createCanvas('weather-overlay',448,272);
    this.add.image(0,0,'weather-overlay').setOrigin(0).setDepth(1000).setScrollFactor(0);
    document.querySelectorAll('[data-time]').forEach(b=>b.onclick=()=>{fx.auto=false;document.querySelector('#auto').checked=false;fx.setHour(+b.dataset.time);});
    document.querySelectorAll('[data-weather]').forEach(b=>b.onclick=()=>fx.setWeather(b.dataset.weather));
    for(const key of ['auto','dynamic','particles'])document.querySelector('#'+key).onchange=e=>fx[key]=e.target.checked;
    document.querySelector('#status').textContent='Phaser '+Phaser.VERSION+' · FX ready';
  }
  update(_,delta){if(!this.fx)return;this.fx.update(delta/1000);const ctx=this.overlay.context;ctx.clearRect(0,0,448,272);ctx.drawImage(this.fx.render(),0,0);this.overlay.refresh();}
}
new Phaser.Game({type:Phaser.AUTO,width:448,height:272,parent:'game',pixelArt:true,roundPixels:true,backgroundColor:'#303445',scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},scene:[LightingScene]});
