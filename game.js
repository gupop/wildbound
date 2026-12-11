'use strict';
// Alpha 2 uses Alpha 1's world simulation with native Phaser tilemaps and sprites.
let paused=true, cropKind='carrot', actionAnim=null, syncWorld=true, phaserReady=false, game, scene;
const cropKinds=['carrot','tomato','cabbage','wheat','pumpkin','strawberry'];
const packs={forest:['forest_environment','forest-v2'],building:['building_furniture','building-v2'],farming:['farming_crops','farming-v2'],monsters:['monsters_bosses','monsters-v2'],items:['items_equipment','items-v2'],ui:['game_ui_hud','ui-atlas'],weather:['lighting_weather','particles-v2']};
const buildChoices={floor:['wood_floor',1],wall:['timber_wall',3],door:['door',2],campfire:['campfire',5],bed:['bed',6],chest:['chest',4],workbench:['workbench',8],furnace:['furnace',10],table:['table',4],chair:['chair',2],roof:['moss_roof_gable',8],window:['window',3],fence:['fence_horizontal',3],cottage:['cottage',24],stonewall:['stone_wall',6],stonefloor:['stone_floor',2]};
let buildKind='floor', catalog=[], selectedItem=null;
const iconMap={wood:'oak_log',stone:'stone_chunk',seed:'plant_fiber',crop:'carrot',gel:'slime_gel'};
const img=id=>`<img alt="" src="assets/items_equipment/individual/${id}.png" width="32" height="32">`;
const uiIcon=name=>{let f=scene?.textures.getFrame('ui',name);return f?`<i class="ui-icon" style="background-position:-${f.cutX}px -${f.cutY}px"></i>`:'';};
function weaponDamage(){return S.equipment.weapon?2:1;}
function validSave(s){
  if(!s||s.version!==3||!Number.isFinite(s.seed)||!Number.isFinite(s.time)||s.time<0||!s.p||!s.inv||!s.stats||!s.objects||!s.build||!s.crops||!Array.isArray(s.enemies)||!s.equipment||!s.crafted)return false;
  if(!['x','y','hp','food'].every(k=>Number.isFinite(s.p[k]))||s.p.x<1||s.p.y<1||s.p.x>=W-1||s.p.y>=W-1||!['up','down','left','right'].includes(s.p.dir)||!Number.isFinite(s.stamina))return false;
  if(!['wood','stone','seed','crop','gel'].every(k=>Number.isFinite(s.inv[k])&&s.inv[k]>=0)||!['wood','stone','build','plant','harvest','kill'].every(k=>Number.isFinite(s.stats[k])&&s.stats[k]>=0))return false;
  return Object.values(s.inv).every(n=>Number.isFinite(n)&&n>=0)&&Object.values(s.crafted).every(n=>Number.isFinite(n)&&n>=0)&&Object.values(s.objects).every(o=>Number.isFinite(o.x)&&Number.isFinite(o.y)&&['tree','rock'].includes(o.type)&&Number.isFinite(o.hp))&&Object.values(s.build).every(b=>buildChoices[b])&&Object.values(s.crops).every(c=>Number.isFinite(c.x)&&Number.isFinite(c.y)&&Number.isFinite(c.start)&&cropKinds.includes(c.kind))&&s.enemies.every(e=>Number.isFinite(e.x)&&Number.isFinite(e.y)&&Number.isFinite(e.hp)&&['forest_slime','wild_boar','dire_wolf','cave_bat','mushroom_spirit','ancient_golem'].includes(e.kind));
}
function persist(notify=false){try{localStorage.setItem(saveKey,JSON.stringify(S));if(notify)msg('บันทึก Alpha 2 แล้ว');return true;}catch{msg('บันทึกไม่ได้ — พื้นที่เบราว์เซอร์ไม่พร้อม');return false;}}
function restore(){try{let s=JSON.parse(localStorage.getItem(saveKey));if(!validSave(s)){msg('ไม่พบเซฟ Alpha 2 ที่สมบูรณ์ — เกมปัจจุบันยังอยู่');return false;}S=s;target=null;releaseJoy();keys={};syncWorld=true;recenter();dirty=true;msg('โหลด Alpha 2 แล้ว');return true;}catch{msg('ข้อมูลเซฟอ่านไม่ได้ — เกมปัจจุบันยังอยู่');return false;}}
function entries(){return [...Object.entries(S.inv).map(([id,n])=>({id,icon:iconMap[id],n})),...Object.entries(S.crafted).filter(([,n])=>n>0).map(([id,n])=>({id,icon:id,n}))];}
function costFor(item){const c=item.category;return c==='weapons'?{wood:6,stone:4}:c==='armor'?{wood:5,gel:2}:c==='magic_items'?{stone:8,gel:4}:c==='recovery_potions'?{crop:2,gel:1}:c==='food'?{crop:2}:c==='resources'?{wood:2,stone:1}:c==='tools'?{wood:4,stone:2}:{wood:3,stone:2};}
function craft(id){const item=catalog.find(i=>i.id===id);if(!item)return false;const cost=costFor(item);if(Object.entries(cost).some(([k,n])=>S.inv[k]<n)){msg('วัตถุดิบไม่พอ');return false;}if(!S.crafted[id]&&entries().length>=24){msg('กระเป๋าเต็ม 24 ช่อง');return false;}for(const [k,n] of Object.entries(cost))S.inv[k]-=n;S.crafted[id]=(S.crafted[id]||0)+1;dirty=true;msg('คราฟต์ '+item.name+' แล้ว');return true;}
function useItem(id){const item=catalog.find(i=>i.id===id);if(!item||!S.crafted[id])return false;
  if(['weapons','tools'].includes(item.category))S.equipment.weapon={id};
  else if(item.category==='armor')S.equipment.armor={id};
  else if(item.category==='magic_items')S.equipment.magic={id};
  else if(['food','recovery_potions'].includes(item.category)){S.crafted[id]--;S.p.hp=clamp(S.p.hp+35,0,100);S.p.food=clamp(S.p.food+25,0,100);S.stamina=100;}
  else{msg('วัตถุดิบสำหรับสะสม');return false;}dirty=true;msg('ใช้ '+item.name+' แล้ว');return true;
}
function placeBuilding(t=facingTile()){
  if(paused)return false;const k=key(t.x,t.y),choice=buildChoices[buildKind],cost=choice[1];
  if(dist(S.p,{x:t.x+.5,y:t.y+.5})>2.2||t.x<1||t.y<1||t.x>=W-1||t.y>=W-1||water(t.x,t.y)||S.objects[k]||S.crops[k]||S.build[k]||Math.floor(S.p.x)===t.x&&Math.floor(S.p.y)===t.y||S.enemies.some(e=>e.hp>0&&Math.floor(e.x)===t.x&&Math.floor(e.y)===t.y)){msg('เลือกพื้นที่ว่างใกล้ตัว');return false;}
  if(S.inv.wood<cost){msg('ต้องใช้ไม้ '+cost);return false;}S.inv.wood-=cost;S.build[k]=buildKind;S.stats.build++;dirty=true;msg('สร้างแล้ว');return true;
}
const baseAction=action;action=function(tile=null){if(paused)return;if(selected===3&&buildKind!=='floor'){placeBuilding(tile||facingTile());return;}baseAction(tile);};
const baseBlocked=blocked;blocked=function(x,y){let b=S.build[key(Math.floor(x),Math.floor(y))];return baseBlocked(x,y)||(b&&!['floor','door','campfire','roof','stonefloor'].includes(b));};
function interact(){if(paused)return;let t=facingTile(),b=S.build[key(t.x,t.y)];if(b==='bed'){S.p.hp=100;S.p.food=Math.max(20,S.p.food-10);S.stamina=100;msg('พักผ่อนแล้ว');}else if(b==='chest'){openPanel('inventory');}else if(b==='workbench'||b==='furnace'){openPanel('craft');}else{target=null;action();}dirty=true;}
$('act').onclick=interact;
const refreshBase=refresh;refresh=function(){refreshBase();$('stamina').textContent='STA '+Math.ceil(S.stamina);$('inventory').innerHTML=Object.entries(S.inv).map(([k,n])=>`<span class="inv">${img(iconMap[k])}<b>${n}</b></span>`).join('');};
function closePanel(){if($('panel').open)$('panel').close();paused=false;keys={};releaseJoy();last=performance.now();}
function openPanel(kind){paused=true;keys={};releaseJoy();target=null;const body=$('panelbody');body.innerHTML='';$('paneltitle').textContent=({menu:'Wildbound',inventory:'กระเป๋า · 24 ช่อง',craft:'คราฟต์',build:'สิ่งก่อสร้าง',farm:'เมล็ดพันธุ์',equipment:'อุปกรณ์',quest:'ภารกิจ',settings:'ตั้งค่า'})[kind];
  if(kind==='menu'){body.innerHTML='<div class="mainmenu"><div class="eyebrow">V0.2 ALPHA 2</div><h1>WILDBOUND</h1><p>Enchanted Woodland Edition</p><p class="muted">ตัดไม้ → สร้างฐาน → ปลูกอาหาร → คราฟต์อุปกรณ์ → สำรวจป่า</p><button id="resume" class="primary">เข้าสู่ป่า / เล่นต่อ</button><button id="menuload">โหลดเกมที่บันทึก</button><p class="muted">WASD / จอย: เดิน · E: ใช้ · 1–8: เครื่องมือ<br>แตะพื้นเพื่อเดิน หรือแตะวัตถุเพื่อใช้เครื่องมือ</p><a href="alpha1/">เปิด Alpha 1 ที่เก็บไว้</a></div>';$('resume').onclick=closePanel;$('menuload').onclick=()=>{if(restore())closePanel();};}
  if(kind==='inventory'){body.className='';let list=entries();body.innerHTML='<div class="bag-grid">'+Array.from({length:24},(_,i)=>{const o=list[i];return `<button class="bag-slot" ${o?`data-item="${o.id}" aria-label="${o.id} ${o.n}"`:'disabled aria-label="ช่องว่าง"'}>${o?img(o.icon)+`<span>${o.n}</span>`:''}</button>`;}).join('')+'</div><p id="itemdetail">เลือกไอเทมเพื่อใช้หรือสวมใส่ · วัตถุดิบเรียงอัตโนมัติ</p>';body.querySelectorAll('[data-item]').forEach(b=>b.onclick=()=>{let id=b.dataset.item;if(id==='crop'){eat();openPanel('inventory');}else{useItem(id);openPanel('inventory');}});}
  if(kind==='craft'){body.innerHTML='<p>สร้างอุปกรณ์จากทรัพยากรในป่า · 64 สูตร</p><div class="craft-grid">'+catalog.map(i=>{let c=costFor(i),can=Object.entries(c).every(([k,n])=>S.inv[k]>=n);return `<button data-craft="${i.id}" ${can?'':'disabled'}>${img(i.id)}<span>${i.name}<small>${Object.entries(c).map(([k,n])=>`${k} ${n}`).join(' · ')}</small></span></button>`;}).join('')+'</div>';body.querySelectorAll('[data-craft]').forEach(b=>b.onclick=()=>{craft(b.dataset.craft);openPanel('craft');});}
  if(kind==='build'){body.innerHTML='<p>เลือกแบบ แล้วแตะพื้นที่ว่างใกล้ตัว หรือกดใช้เพื่อวางด้านหน้า</p><div class="choice-grid">'+Object.entries(buildChoices).map(([id,[frame,cost]])=>`<button data-build="${id}"><img alt="" src="assets/building_furniture/sprites/${frame}.png">${id}<small>ไม้ ${cost}</small></button>`).join('')+'</div>';body.querySelectorAll('[data-build]').forEach(b=>b.onclick=()=>{buildKind=b.dataset.build;select(3);closePanel();msg('แบบ '+buildKind+' · แตะพื้นที่ว่างใกล้ตัว');});}
  if(kind==='farm'){body.innerHTML='<p>เมล็ดร่วมกันทุกชนิด · เติบโต 4 ระยะ · เก็บได้หลัง 18 วินาที</p><div class="choice-grid">'+cropKinds.map(c=>`<button data-crop="${c}"><img alt="" src="assets/farming_crops/sprites/${c}_mature.png">${c}</button>`).join('')+'</div>';body.querySelectorAll('[data-crop]').forEach(b=>b.onclick=()=>{cropKind=b.dataset.crop;select(6);closePanel();msg('ปลูก '+cropKind);});}
  if(kind==='equipment'){body.innerHTML='<p>อาวุธ: โจมตี ×2 · เกราะ: ลดความเสียหาย 40% · เวทมนตร์: แสงนำทาง</p>'+Object.entries(S.equipment).map(([slot,item])=>`<p class="equip-row">${item?img(item.id):''}${slot}: ${item?.id||'ยังไม่สวม'} <button data-unequip="${slot}">ถอด</button></p>`).join('')+'<p>คราฟต์ไอเทม แล้วแตะในกระเป๋าเพื่อสวมใส่</p>';body.querySelectorAll('[data-unequip]').forEach(b=>b.onclick=()=>{S.equipment[b.dataset.unequip]=null;openPanel('equipment');});}
  if(kind==='quest'){refresh();body.innerHTML='<p>'+ $('quest').innerHTML+'</p><p>รางวัล: ไม้ 10 · หิน 5 · เมล็ด 5</p><button id="claim">รับรางวัล</button>';$('claim').disabled=S.rewarded||!questComplete();$('claim').onclick=()=>{if(!S.rewarded&&questComplete()){S.rewarded=true;S.inv.wood+=10;S.inv.stone+=5;S.inv.seed+=5;dirty=true;msg('รับรางวัลแล้ว');openPanel('quest');}};}
  if(kind==='settings'){body.innerHTML='<label class="setting">สภาพอากาศ<select id="weather">'+['auto','clear','rain','fog'].map(v=>`<option ${S.weather===v?'selected':''}>${v}</option>`).join('')+'</select></label><label class="setting">อนุภาค / หิ่งห้อย<input id="particles" type="checkbox" '+(S.particles?'checked':'')+'></label><button id="settingssave">บันทึกเกม</button><p class="muted">เกมหยุดขณะเปิดเมนู และเมื่อสลับแอป<br>บันทึกอัตโนมัติทุก 30 วินาที ข้อมูลอยู่ในเบราว์เซอร์เครื่องนี้</p>';$('weather').onchange=e=>S.weather=e.target.value;$('particles').onchange=e=>S.particles=e.target.checked;$('settingssave').onclick=()=>persist(true);}
  if(!$('panel').open)$('panel').showModal();
}
function questComplete(){let t=S.stats;return t.wood>=8&&t.stone>=3&&t.build>=3&&t.plant>=1&&t.harvest>=1&&t.kill>=1;}
$('closepanel').onclick=closePanel;$('panel').addEventListener('cancel',e=>{e.preventDefault();closePanel();});$('menu').onclick=()=>openPanel('menu');
document.addEventListener('visibilitychange',()=>{keys={};releaseJoy();if(document.hidden)persist();});
class Woodland extends Phaser.Scene{
  preload(){
    this.load.on('progress',v=>$('loading').textContent='กำลังโหลด Enchanted Woodland… '+Math.round(v*100)+'%');
    this.failures=[];this.load.on('loaderror',f=>this.failures.push(f.key));
    for(const [id,[folder,name]] of Object.entries(packs))this.load.atlas(id,`assets/${folder}/${name}.png`,`assets/${folder}/${name}.json`);
    this.load.spritesheet('character','assets/character/character-v2.png',{frameWidth:64,frameHeight:64});
    this.load.spritesheet('terrain','assets/terrain/terrain-v2.png',{frameWidth:32,frameHeight:32});
    this.load.json('char-anims','assets/character/animations.json');this.load.json('monster-meta','assets/monsters_bosses/monsters-meta.json');this.load.json('catalog','assets/items_equipment/items-meta.json');
  }
  create(){
    if(this.failures.length){$('loading').textContent='โหลดไฟล์ไม่สำเร็จ: '+this.failures.join(', ')+' — รีเฟรชเพื่อลองใหม่';return;}
    scene=this;catalog=this.cache.json.get('catalog').items;
    for(const [id,a] of Object.entries(this.cache.json.get('char-anims').animations))this.anims.create({key:id,frames:a.frames.map(frame=>({key:'character',frame})),frameRate:a.frameRate,repeat:a.repeat});
    for(const [id,m] of Object.entries(this.cache.json.get('monster-meta').monsters))for(const [action,a] of Object.entries(m.animations))this.anims.create({key:id+'_'+action,frames:a.frames.map(frame=>({key:'monsters',frame})),frameRate:a.frameRate,repeat:a.repeat});
    this.worldSprites=new Map();this.enemySprites=[];this.cropSprites=new Map();this.buildSprites=new Map();
    this.map=this.make.tilemap({tileWidth:T,tileHeight:T,width:W,height:W});this.tiles=this.map.addTilesetImage('terrain','terrain',32,32,0,0);this.ground=this.map.createBlankLayer('ground',this.tiles,0,0).setDepth(-100);
    this.hero=this.add.sprite(S.p.x*T,S.p.y*T,'character',0).setOrigin(.5,.875).setScale(.8);
    this.cursor=this.add.rectangle(0,0,T,T).setStrokeStyle(1,0xffdf99).setDepth(9999);
    this.fx=new WildboundFX.WoodlandFX(this.textures.get('weather').getSourceImage(),SW,SH);this.overlay=this.textures.createCanvas('light-overlay',SW,SH);this.add.image(0,0,'light-overlay').setOrigin(0).setDepth(10000).setScrollFactor(0);
    this.cameras.main.setBounds(0,0,W*T,W*T);this.cameras.main.roundPixels=true;
    activeCanvas=this.game.canvas;activeCanvas.addEventListener('pointerdown',tap);C.style.display='none';$('phaser-host').style.display='block';
    $('panels').innerHTML=[['inventory','bag','กระเป๋า'],['craft','craft','คราฟต์'],['build','build','สร้าง'],['farm','seed','ปลูก'],['equipment','armor','อุปกรณ์'],['quest','quest','ภารกิจ'],['settings','settings','ตั้งค่า']].map(([id,icon,label])=>`<button data-panel="${id}">${uiIcon(icon)}<span>${label}</span></button>`).join('');document.querySelectorAll('[data-panel]').forEach(b=>b.onclick=()=>openPanel(b.dataset.panel));
    const toolIcons=['woodcutter_axe','iron_pickaxe','iron_sword','oak_log','oak_log','oak_log','garden_hoe','sickle'];document.querySelectorAll('#tools b').forEach((b,i)=>b.innerHTML=img(toolIcons[i]));
    $('engine').textContent='Phaser '+Phaser.VERSION+' · Alpha 2 · 9 asset packs';$('loading').hidden=true;this.ready=true;phaserReady=true;syncWorld=true;openPanel('menu');
  }
  rebuild(){
    for(let y=0;y<W;y++)for(let x=0;x<W;x++){let frame=water(x,y)?16:path(x,y)?8+Math.floor(rand(x,y)*4):Math.floor(rand(x,y,S.seed)*8);this.ground.putTileAt(frame,x,y);}
    for(const map of [this.worldSprites,this.cropSprites,this.buildSprites]){for(const sprite of map.values())sprite.destroy();map.clear();}this.enemySprites.forEach(s=>s.destroy());this.enemySprites=[];syncWorld=false;
  }
  update(_,delta){if(!this.ready)return;const dt=Math.min(.05,delta/1000);frame(dt,performance.now());if(syncWorld)this.rebuild();
    $('screen').dataset.playerX=S.p.x.toFixed(3);$('screen').dataset.playerY=S.p.y.toFixed(3);const camera=this.cameras.main;camera.setScroll(Math.round(cam.x),Math.round(cam.y));const visible=(x,y,pad=150)=>x*T>cam.x-pad&&x*T<cam.x+SW+pad&&y*T>cam.y-pad&&y*T<cam.y+SH+pad;
    for(const [k,o] of Object.entries(S.objects)){let sp=this.worldSprites.get(k);if(!sp&&visible(o.x,o.y)){let frame=o.type==='rock'?'moss_boulder':['pine_teal','pine_moss','pine_amber','pine_young','ancient_tree'][Math.floor(rand(o.x,o.y)*5)];sp=this.add.image((o.x+.5)*T,(o.y+1)*T,'forest',frame).setOrigin(.5,1).setScale(o.type==='rock'?.36:.46);this.worldSprites.set(k,sp);}if(sp)sp.setVisible(visible(o.x,o.y)).setDepth((o.y+.95)*T).setAlpha(o.hp===1?.8:1);}
    for(const [k,sp] of this.worldSprites)if(!S.objects[k]){sp.destroy();this.worldSprites.delete(k);}
    for(const [k,b] of Object.entries(S.build)){let [x,y]=k.split(',').map(Number),sp=this.buildSprites.get(k);if(!sp){sp=this.add.image((x+.5)*T,(y+1)*T,'building',buildChoices[b][0]).setOrigin(.5,1);let f=sp.frame;sp.setScale(['floor','stonefloor'].includes(b)?T/f.width:Math.min(.75,48/f.width));this.buildSprites.set(k,sp);}sp.setFrame(buildChoices[b][0]);sp.setVisible(visible(x,y)).setDepth(['floor','stonefloor'].includes(b)?-10:(y+.95)*T);}
    for(const [k,c] of Object.entries(S.crops)){let stage=['sprout','young','developing','mature'][Math.min(3,Math.floor((S.time-c.start)/6))],sp=this.cropSprites.get(k);if(!sp){sp=this.add.image((c.x+.5)*T,(c.y+1)*T,'farming').setOrigin(.5,1);this.cropSprites.set(k,sp);}sp.setFrame(c.kind+'_'+stage).setDepth((c.y+.8)*T).setVisible(visible(c.x,c.y));}
    for(const [k,sp] of this.cropSprites)if(!S.crops[k]){sp.destroy();this.cropSprites.delete(k);}
    S.enemies.forEach((e,i)=>{let sp=this.enemySprites[i];if(!sp){sp=this.add.sprite(e.x*T,e.y*T,'monsters',e.kind+'/idle/00').setOrigin(.5,.9375).setScale(e.kind==='ancient_golem'?.65:.42);this.enemySprites[i]=sp;}sp.setPosition(e.x*T,e.y*T).setDepth(e.y*T).setVisible(e.hp>0&&visible(e.x,e.y));if(e.hp>0){const a=e.hit>0?'hurt':dist(e,S.p)<.9?'attack':dist(e,S.p)<6?'move':'idle';sp.play(e.kind+'_'+a,true);}});
    const act=actionAnim&&S.time<actionAnim.until?actionAnim.kind:moving?'walk':'idle';this.hero.setPosition(S.p.x*T,S.p.y*T).setDepth(S.p.y*T).play(act+'_'+S.p.dir,true);if(paused){this.hero.anims.pause();this.enemySprites.forEach(s=>s.anims.pause());}else{this.hero.anims.resume();this.enemySprites.forEach(s=>s.anims.resume());}
    let t=target||facingTile();this.cursor.setPosition((t.x+.5)*T,(t.y+.5)*T);
    if(!paused)this.fx.update(dt);this.fx.setHour((8+S.time/15)%24);this.fx.setWeather(S.weather==='auto'?['clear','rain','clear','fog'][Math.floor(S.time/90)%4]:S.weather);this.fx.particles=S.particles;this.fx.lights=[];
    for(const [k,b] of Object.entries(S.build))if(['campfire','furnace','window'].includes(b)){let [x,y]=k.split(',').map(Number);if(visible(x,y))this.fx.lights.push({x:(x+.5)*T-cam.x,y:(y+.6)*T-cam.y,r:80,type:b==='campfire'?'campfire':'lantern'});}
    if(S.equipment.magic)this.fx.lights.push({x:S.p.x*T-cam.x,y:S.p.y*T-cam.y-16,r:90,type:'lantern'});
    const ctx=this.overlay.context;ctx.clearRect(0,0,SW,SH);ctx.drawImage(this.fx.render(),0,0);this.overlay.refresh();
  }
}
SW=Math.round($('screen').clientWidth/$('screen').clientHeight*SH);
S=newState();try{let stored=JSON.parse(localStorage.getItem(saveKey));if(validSave(stored))S=stored;}catch{}recenter();refresh();
game=new Phaser.Game({type:Phaser.CANVAS,parent:'phaser-host',width:SW,height:SH,pixelArt:true,roundPixels:true,backgroundColor:'#667762',banner:false,scale:{mode:Phaser.Scale.NONE},scene:[Woodland]});
setInterval(()=>{if(phaserReady)persist();},30000);window.addEventListener('pagehide',()=>persist());
// Read-only diagnostics support reproducible release checks without changing gameplay.
window.wildboundDiagnostics=()=>({version:'0.2-alpha.2',phaser:Phaser.VERSION,ready:phaserReady,loadedPacks:Object.keys(packs).length+2,items:catalog.length,paused,position:{x:S.p.x,y:S.p.y},weather:scene?.fx?.weather,saveValid:validSave(S)});

new ResizeObserver(()=>{if(!scene?.ready)return;const next=Math.round($('screen').clientWidth/$('screen').clientHeight*SH);if(next===SW||next<200)return;SW=next;game.scale.resize(SW,SH);scene.overlay.setSize(SW,SH);scene.fx=new WildboundFX.WoodlandFX(scene.textures.get('weather').getSourceImage(),SW,SH);recenter();}).observe($('screen'));
