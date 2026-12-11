/* Wildbound FX V2: shared canvas overlay renderer. Phaser adapter in phaser-demo.js. */
(function(root){
'use strict';
const PALETTES={morning:{rgb:[245,188,112],a:.06,light:.32},day:{rgb:[255,244,214],a:0,light:.15},sunset:{rgb:[162,72,96],a:.24,light:.74},night:{rgb:[18,26,64],a:.64,light:1}};
const NAMES=Object.keys(PALETTES), W=448,H=272;
const DEFAULT_LIGHTS=[{x:172,y:113,r:37,type:'lantern'},{x:188,y:120,r:33,type:'window'},{x:151,y:160,r:48,type:'campfire'},{x:202,y:162,r:37,type:'furnace'}];
const FRAME={rain:0,fog:1,firefly:2,leaf:3,ember:4,flame:5,glow:6,sunbeam:7};
function makeCanvas(w,h){let c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function rng(seed){return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};}
const mix=(a,b,t)=>a+(b-a)*t;
function paletteAt(h){h=((h%24)+24)%24;let stops=[[0,'night'],[5,'night'],[7,'morning'],[11,'day'],[16,'day'],[18.5,'sunset'],[21,'night'],[24,'night']];for(let i=1;i<stops.length;i++)if(h<=stops[i][0]){let a=PALETTES[stops[i-1][1]],b=PALETTES[stops[i][1]],t=(h-stops[i-1][0])/(stops[i][0]-stops[i-1][0]);t=t*t*(3-2*t);return {rgb:a.rgb.map((v,j)=>mix(v,b.rgb[j],t)),a:mix(a.a,b.a,t),light:mix(a.light,b.light,t)};}return PALETTES.night;}
class WoodlandFX{
 constructor(atlas,w=W,h=H){this.atlas=atlas;this.width=w;this.height=h;this.canvas=makeCanvas(w,h);this.ctx=this.canvas.getContext('2d');this.shade=makeCanvas(w,h);this.s=this.shade.getContext('2d');this.rng=rng(1927);this.lights=DEFAULT_LIGHTS.map(o=>({...o}));this.indoorRects=[];this.hour=12;this.weather='clear';this.auto=false;this.elapsed=0;this.particles=true;this.dynamic=true;this.weatherOpacity={rain:0,fog:0};this.rain=Array.from({length:100},()=>this.particle());this.leaves=Array.from({length:12},()=>this.particle());this.flies=Array.from({length:23},()=>this.particle());}
 particle(){return {x:this.rng()*this.width,y:this.rng()*this.height,v:.5+this.rng(),phase:this.rng()*Math.PI*2};}
 setHour(h){this.hour=((h%24)+24)%24;}
 setWeather(v){if(['clear','rain','fog'].includes(v))this.weather=v;}
 sprite(ctx,key,x,y,w,h,alpha=1,angle=0){ctx.save();ctx.globalAlpha=Math.max(0,Math.min(1,alpha));ctx.translate(Math.round(x),Math.round(y));if(angle)ctx.rotate(angle);ctx.drawImage(this.atlas,FRAME[key]*32,0,32,32,-w/2,-h/2,w,h);ctx.restore();}
 update(dt){dt=Math.max(0,Math.min(dt,.1));this.elapsed+=dt;if(this.auto)this.setHour(this.hour+dt*.16);for(const k of ['rain','fog'])this.weatherOpacity[k]=mix(this.weatherOpacity[k],this.weather===k?1:0,1-Math.exp(-dt*3));for(const p of this.rain){p.x-=45*dt*p.v;p.y+=190*dt*p.v;if(p.y>this.height+15){p.y=-15;p.x=this.rng()*this.width;}if(p.x< -15)p.x=this.width+15;}for(const p of this.leaves){p.x+=dt*13*p.v;p.y+=dt*9*p.v;if(p.x>this.width+10)p.x=-10;if(p.y>this.height+10)p.y=-10;}for(const p of this.flies){p.x=(p.x+Math.cos(this.elapsed*.6+p.phase)*dt*5+this.width)%this.width;p.y=(p.y+Math.sin(this.elapsed*.8+p.phase)*dt*4+this.height)%this.height;}}
 render(){let g=this.ctx,s=this.s,w=this.width,h=this.height,t=this.elapsed,p=paletteAt(this.hour),rain=this.weatherOpacity.rain,fog=this.weatherOpacity.fog;g.clearRect(0,0,w,h);g.imageSmoothingEnabled=false;s.clearRect(0,0,w,h);s.globalCompositeOperation='source-over';let alpha=Math.min(.88,p.a+rain*.19+fog*.08);s.fillStyle=`rgba(${p.rgb.map(Math.round).join(',')},${alpha})`;s.fillRect(0,0,w,h);
 if(this.dynamic){s.globalCompositeOperation='destination-out';for(const l of this.lights){let flicker=l.type==='campfire'?.91+.08*Math.sin(t*12)+.035*Math.sin(t*23):.96+.035*Math.sin(t*4+l.x);let r=l.r*flicker;let grad=s.createRadialGradient(l.x,l.y,0,l.x,l.y,r);grad.addColorStop(0,`rgba(0,0,0,${.93*p.light})`);grad.addColorStop(.35,`rgba(0,0,0,${.68*p.light})`);grad.addColorStop(1,'rgba(0,0,0,0)');s.fillStyle=grad;s.fillRect(l.x-r,l.y-r,2*r,2*r);}s.globalCompositeOperation='source-over';}
 g.drawImage(this.shade,0,0);if(this.dynamic){g.globalCompositeOperation='screen';for(const l of this.lights){let flicker=l.type==='campfire'?.93+.07*Math.sin(t*12):1;this.sprite(g,'glow',l.x,l.y,l.r*2*flicker,l.r*2*flicker,p.light*.64*flicker);}g.globalCompositeOperation='source-over';}
 if(this.particles){if(this.hour>=5&&this.hour<=10&&rain<.4){g.globalCompositeOperation='screen';for(let i=0;i<3;i++)this.sprite(g,'sunbeam',62+i*147+Math.sin(t*.15+i)*12,54,86,190,.17*(1-rain),-.4);g.globalCompositeOperation='source-over';}
 for(const l of this.lights)if(l.type==='campfire'||l.type==='furnace'){for(let i=0;i<6;i++){let f=(t*.66+i/6)%1;this.sprite(g,'ember',l.x+Math.sin(f*5+i)*6,l.y-5-f*23,8,8,(1-f)*.85);}}
 for(const q of this.leaves)this.sprite(g,'leaf',q.x,q.y+Math.sin(t+q.phase)*4,9,9,.63*(1-rain*.4),t*.8+q.phase);
 for(const q of this.flies){let a=(.35+.65*Math.max(0,Math.sin(t*2+q.phase)))*p.light*(1-rain);this.sprite(g,'firefly',q.x,q.y,14,14,a);}
 if(rain>.01){const inside=(x,y)=>this.indoorRects.some(r=>x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h);for(const q of this.rain)if(!inside(q.x,q.y))this.sprite(g,'rain',q.x,q.y,15*q.v,22*q.v,rain*.78);g.save();if(this.indoorRects.length){g.beginPath();g.rect(0,0,w,h);for(const r of this.indoorRects)g.rect(r.x+r.w,r.y,-r.w,r.h);g.clip('evenodd');}g.fillStyle=`rgba(173,196,211,${rain*.07})`;g.fillRect(0,0,w,h);g.restore();}
 if(fog>.01){for(let i=0;i<7;i++){let x=((i*91+t*7)%(w+200))-100;this.sprite(g,'fog',x,35+(i%4)*75,240,95,.32*fog);}g.fillStyle=`rgba(184,194,187,${fog*.05})`;g.fillRect(0,0,w,h);}}
 return this.canvas;}
}
root.WildboundFX={WoodlandFX,PALETTES,paletteAt,DEFAULT_LIGHTS,FRAME};
})(globalThis);
