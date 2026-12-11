'use strict';
// Wildbound Alpha 2.1 — Phaser Renderer, Monster HP Bars, Ghost Preview, Floating FX,
// Tiered Crafting/Equipment, Campfire Cooking, Chest Storage, Quest Chain, and Export/Import Save.

let paused = true;
let cropKind = 'carrot';
let actionAnim = null;
let syncWorld = true;
let phaserReady = false;
let game, scene;
let buildKind = 'floor';
let blueprintKind = null;
let demolishMode = false;
let catalog = [];
const buildAnims = new Map();
const doorStates = new Map();

const cropKinds = Object.keys(WBData.CROPS);
const monsterKinds = Object.keys(WBData.MONSTERS);
const packs = {
  forest: ['forest_environment', 'forest-v2'],
  building: ['building_furniture', 'building-v2'],
  farming: ['farming_crops', 'farming-v2'],
  monsters: ['monsters_bosses', 'monsters-v2'],
  items: ['items_equipment', 'items-v2'],
  ui: ['game_ui_hud', 'ui-atlas'],
  weather: ['lighting_weather', 'particles-v2']
};

const iconMap = { wood: 'oak_log', stone: 'stone_chunk', seed: 'plant_fiber', crop: 'carrot', gel: 'slime_gel' };
const img = id => `<img alt="" src="assets/items_equipment/individual/${id}.png" width="32" height="32">`;
const uiIcon = name => {
  const f = scene?.textures.getFrame('ui', name);
  return f ? `<i class="ui-icon" style="background-position:-${f.cutX}px -${f.cutY}px"></i>` : '';
};

function validSave(s) {
  return WBStorage.validate(s, W, WBData.BUILDINGS, cropKinds, monsterKinds);
}

function applyAudioPrefs() {
  if (S) {
    document.body.classList.remove('color-warm', 'color-original');
    if (S.colorMode === 'warm') document.body.classList.add('color-warm');
    else if (S.colorMode === 'original') document.body.classList.add('color-original');
  }
  if (!window.WBAudio || !S) return;
  WBAudio.setEnabled(S.sound !== false);
  WBAudio.setHaptics(S.haptics !== false);
}

function persist(notify = false) {
  try {
    localStorage.setItem(saveKey, JSON.stringify(S));
    if (notify) { playSfx('ui'); msg('บันทึกเกมเรียบร้อยแล้ว'); }
    return true;
  } catch {
    msg('บันทึกไม่ได้ — พื้นที่เบราว์เซอร์ไม่พร้อม');
    return false;
  }
}

function restore(rawObj = null) {
  try {
    const parsed = rawObj || JSON.parse(localStorage.getItem(saveKey));
    if (!validSave(parsed)) {
      msg('ไม่พบเซฟที่สมบูรณ์ — เกมปัจจุบันยังอยู่');
      return false;
    }
    S = WBStorage.migrate(parsed);
    roomsDirty = true;
    applyAudioPrefs();
    target = null;
    releaseJoy();
    keys = {};
    syncWorld = true;
    recenter();
    dirty = true;
    playSfx('ui');
    msg('โหลดเซฟเรียบร้อยแล้ว');
    return true;
  } catch {
    msg('ข้อมูลเซฟอ่านไม่ได้ — เกมปัจจุบันยังอยู่');
    return false;
  }
}

function entries() {
  return [
    ...Object.entries(S.inv).map(([id, n]) => ({ id, icon: iconMap[id], n })),
    ...Object.entries(S.crafted).filter(([, n]) => n > 0).map(([id, n]) => ({ id, icon: id, n }))
  ];
}

function craft(id) {
  const item = catalog.find(i => i.id === id);
  if (!item) return false;
  const cost = WBData.itemCost(item);
  if (Object.entries(cost).some(([k, n]) => (S.inv[k] || 0) < n)) {
    msg('วัตถุดิบไม่พอ');
    return false;
  }
  if (!S.crafted[id] && entries().length >= 24) {
    msg('กระเป๋าเต็ม 24 ช่อง (เก็บของไว้ในหีบได้)');
    return false;
  }
  for (const [k, n] of Object.entries(cost)) S.inv[k] -= n;
  S.crafted[id] = (S.crafted[id] || 0) + 1;
  S.stats.craft = (S.stats.craft || 0) + 1;
  playSfx('craft');
  dirty = true;
  msg('คราฟต์ ' + item.name + ' แล้ว');
  return true;
}

function cook(recipeId) {
  const rec = WBData.COOK_RECIPES.find(r => r.id === recipeId);
  if (!rec) return false;
  if (Object.entries(rec.cost).some(([k, n]) => (S.inv[k] || 0) < n)) {
    msg('วัตถุดิบไม่พอสำหรับทำอาหาร');
    return false;
  }
  for (const [k, n] of Object.entries(rec.cost)) {
    if (k === 'crop') {
      let need = n;
      for (const ck of cropKinds) {
        if (need <= 0) break;
        const take = Math.min(need, S.cropsInv[ck] || 0);
        S.cropsInv[ck] = (S.cropsInv[ck] || 0) - take;
        need -= take;
      }
      syncCropTotal();
    } else {
      S.inv[k] -= n;
    }
  }
  S.crafted[rec.id] = (S.crafted[rec.id] || 0) + 1;
  S.stats.craft = (S.stats.craft || 0) + 1;
  playSfx('cook');
  dirty = true;
  msg('ทำอาหาร: ' + rec.name + ' สำเร็จ!');
  return true;
}

function useItem(id) {
  const item = catalog.find(i => i.id === id);
  if (!item || !S.crafted[id]) return false;
  const st = WBData.ITEM_STATS[id] || {};
  if (['weapons', 'tools'].includes(item.category)) {
    S.equipment.weapon = { id };
    playSfx('ui');
  } else if (item.category === 'armor') {
    S.equipment.armor = { id };
    playSfx('ui');
  } else if (item.category === 'magic_items') {
    S.equipment.magic = { id };
    playSfx('ui');
  } else if (['food', 'recovery_potions'].includes(item.category)) {
    S.crafted[id]--;
    const addHp = st.hp || 30, addFood = st.food || 20, addSta = st.sta || 30;
    S.p.hp = clamp(S.p.hp + addHp, 0, 100);
    S.p.food = clamp(S.p.food + addFood, 0, 100);
    S.stamina = clamp(S.stamina + addSta, 0, 100);
    playSfx('eat');
    emitFx('text', S.p.x, S.p.y - 0.6, `+${addHp} HP`, '#9cf5a5');
  } else {
    msg('วัตถุดิบสำหรับสะสม/คราฟต์');
    return false;
  }
  dirty = true;
  msg('ใช้ ' + item.name + ' แล้ว');
  return true;
}

function canPlaceBuildingAt(t, kind) {
  const k = key(t.x, t.y);
  const bdef = WBData.BUILDINGS[kind];
  if (!bdef) return { ok: false, reason: 'ไม่พบแบบสิ่งก่อสร้าง' };
  if (dist(S.p, { x: t.x + 0.5, y: t.y + 0.5 }) > 3.6) return { ok: false, reason: 'เข้าใกล้พื้นที่ก่อน' };
  if (t.x < 1 || t.y < 1 || t.x >= W - 1 || t.y >= W - 1 || water(t.x, t.y) || S.objects[k] || S.crops[k]) {
    return { ok: false, reason: 'เลือกพื้นที่ว่างใกล้ตัว' };
  }
  if (bdef.isFloor) {
    if (S.floors[k] === kind) return { ok: false, reason: 'ปูพื้นชนิดนี้ไว้แล้ว' };
  } else if (bdef.isRoof) {
    if (S.roofs?.[k]) return { ok: false, reason: 'มีหลังคาอยู่ตรงนี้แล้ว' };
  } else {
    if (S.build[k]) return { ok: false, reason: 'มีสิ่งก่อสร้างอยู่แล้ว' };
    if (!bdef.walkable && Math.floor(S.p.x) === t.x && Math.floor(S.p.y) === t.y) {
      return { ok: false, reason: 'ขยับตัวออกจากช่องนี้ก่อน' };
    }
    if (S.enemies.some(e => e.hp > 0 && Math.floor(e.x) === t.x && Math.floor(e.y) === t.y)) {
      return { ok: false, reason: 'มีมอนสเตอร์อยู่ตรงนี้' };
    }
  }
  if (S.inv.wood < bdef.cost) return { ok: false, reason: 'ต้องใช้ไม้ ' + bdef.cost };
  return { ok: true, bdef };
}

function placeBuilding(t = facingTile(), kind = buildKind) {
  if (paused) return false;
  const check = canPlaceBuildingAt(t, kind);
  if (!check.ok) { msg(check.reason); return false; }
  S.inv.wood -= check.bdef.cost;
  const pk = key(t.x, t.y);
  if (check.bdef.isFloor) S.floors[pk] = kind;
  else if (check.bdef.isRoof) { if (!S.roofs) S.roofs = {}; S.roofs[pk] = { scale: check.bdef.scale || 1.06, radius: 2.1 }; }
  else S.build[pk] = kind;
  buildAnims.set(pk, { t: 0, delay: 0 });
  roomsDirty = true;
  S.stats.build++;
  playSfx('build');
  emitFx('dust', t.x + 0.5, t.y + 0.8, '', '#e2d2b5');
  emitFx('text', t.x + 0.5, t.y + 0.2, `สร้าง${check.bdef.name}`, '#f4d996');
  dirty = true;
  msg('สร้าง' + check.bdef.name + 'แล้ว');
  return true;
}

function canPlaceBlueprintAt(t, bpId) {
  const bp = WBData.BLUEPRINTS[bpId];
  if (!bp) return { ok: false, reason: 'ไม่พบแบบแปลน' };
  if (dist(S.p, { x: t.x + 0.5, y: t.y + 0.5 }) > 4.2) return { ok: false, reason: 'เข้าใกล้พื้นที่ก่อน' };
  for (const [dx, dy, fl, b] of bp.tiles) {
    const tx = t.x + dx, ty = t.y + dy, k = key(tx, ty);
    if (tx < 1 || ty < 1 || tx >= W - 1 || ty >= W - 1 || water(tx, ty) || S.objects[k] || S.crops[k] || S.build[k]) {
      return { ok: false, reason: 'พื้นที่ไม่ว่างพอ (ตัดต้นไม้/ขุดหินออกก่อน)' };
    }
    if (b && !WBData.BUILDINGS[b]?.walkable && Math.floor(S.p.x) === tx && Math.floor(S.p.y) === ty) {
      return { ok: false, reason: 'ตัวละครขวางตำแหน่งผนัง ลองขยับเล็กน้อย' };
    }
  }
  if (S.inv.wood < bp.cost) return { ok: false, reason: `ไม้ไม่พอ ต้องใช้ไม้ ${bp.cost}` };
  return { ok: true, bp };
}

function placeBlueprint(t = facingTile()) {
  if (paused || !blueprintKind) return false;
  const check = canPlaceBlueprintAt(t, blueprintKind);
  if (!check.ok) { msg(check.reason); return false; }
  const bp = check.bp;
  S.inv.wood -= bp.cost;
  bp.tiles.forEach(([dx, dy, fl, b], idx) => {
    const tx = t.x + dx, ty = t.y + dy, k = key(tx, ty);
    if (fl) S.floors[k] = fl;
    if (b) S.build[k] = b;
    buildAnims.set(k, { t: 0, delay: idx * 0.028 });
    if (b) emitFx('dust', tx + 0.5, ty + 0.85, '', '#e6d5b8');
  });
  if (bp.roof) {
    if (!S.roofs) S.roofs = {};
    S.roofs[key(t.x + bp.roof.dx, t.y + bp.roof.dy)] = { scale: bp.roof.scale, radius: bp.roof.radius };
  }
  roomsDirty = true;
  S.stats.build += bp.tiles.length;
  playSfx('hammer');
  setTimeout(() => playSfx('hammer'), 110);
  setTimeout(() => playSfx('quest'), 240);
  emitFx('text', t.x + 0.5, t.y - 0.5, `🏠 สร้าง${bp.name}สำเร็จ!`, '#b8ff9e');
  msg(`สร้าง${bp.name}สำเร็จ! (เดินเข้าบ้านเพื่อรับโบนัสปลอดภัย)`);
  blueprintKind = null;
  dirty = true;
  renderBuildStrip();
  return true;
}

function demolishBuilding(t = facingTile()) {
  if (paused) return false;
  const k = key(t.x, t.y);
  if (dist(S.p, { x: t.x + 0.5, y: t.y + 0.5 }) > 3.6) { msg('เข้าใกล้สิ่งก่อสร้างก่อน'); return false; }
  let removed = null;
  if (S.roofs?.[k]) { removed = 'roof'; delete S.roofs[k]; }
  else if (S.build[k]) { removed = S.build[k]; delete S.build[k]; }
  else if (S.floors[k]) { removed = S.floors[k]; delete S.floors[k]; }
  if (!removed) { msg('ไม่มีสิ่งก่อสร้างหรือพื้นให้รื้อถอนตรงนี้'); return false; }
  const bdef = WBData.BUILDINGS[removed];
  const refund = Math.max(1, Math.floor((bdef?.cost || 2) * 0.5));
  S.inv.wood += refund;
  roomsDirty = true;
  playSfx('demolish');
  emitFx('dust', t.x + 0.5, t.y + 0.7, '', '#d9bfa0');
  emitFx('text', t.x + 0.5, t.y + 0.2, `รื้อถอน +${refund} ไม้`, '#f5c28b');
  dirty = true;
  msg(`รื้อถอน${bdef?.name || removed} คืนไม้ +${refund}`);
  return true;
}

const baseAction = action;
action = function (tile = null) {
  if (paused) return;
  if (demolishMode) { demolishBuilding(tile || facingTile()); return; }
  if (blueprintKind) { placeBlueprint(tile || facingTile()); return; }
  if ([3, 4, 5].includes(selected)) {
    const kind = selected === 3 ? buildKind : specs[selected][0];
    placeBuilding(tile || facingTile(), kind);
    return;
  }
  baseAction(tile);
};

// Quick Build Bar rendered right above hotbar whenever in Build / Blueprint / Demolish mode
const QUICK_BUILD_ITEMS = [
  ['bp', 'cabin3', '🏠 ห้อง 4×4 (22)'],
  ['bp', 'house5', '🏡 บ้าน 5×5 (36)'],
  ['b', 'floor', 'พื้นไม้ (1)'],
  ['b', 'stonefloor', 'พื้นหิน (2)'],
  ['b', 'wall', 'ผนัง (3)'],
  ['b', 'door', 'ประตู (2)'],
  ['b', 'window', 'หน้าต่าง (3)'],
  ['b', 'campfire', 'กองไฟ (5)'],
  ['b', 'bed', 'เตียง (6)'],
  ['b', 'chest', 'หีบ (4)'],
  ['b', 'workbench', 'โต๊ะคราฟต์ (8)'],
  ['demolish', '', '🔨 รื้อถอน'],
  ['exit', '', '✕ ออก']
];

function renderBuildStrip() {
  const el = $('build-strip');
  if (!el) return;
  const active = demolishMode || !!blueprintKind || [3, 4, 5].includes(selected);
  el.hidden = !active;
  if (!active) return;
  const curKind = selected === 3 ? buildKind : (selected === 4 ? 'wall' : selected === 5 ? 'door' : '');
  el.innerHTML = QUICK_BUILD_ITEMS.map(([type, id, label]) => {
    let cls = '';
    if (type === 'bp') cls = 'bp-btn' + (blueprintKind === id ? ' active' : '');
    else if (type === 'demolish') cls = 'demolish-btn' + (demolishMode ? ' active' : '');
    else if (type === 'b' && !demolishMode && !blueprintKind && curKind === id) cls = 'active';
    return `<button class="${cls}" data-qb-type="${type}" data-qb-id="${id}">${label}</button>`;
  }).join('');
  el.querySelectorAll('button').forEach(btn => btn.onclick = () => {
    const type = btn.dataset.qbType, id = btn.dataset.qbId;
    playSfx('ui');
    if (type === 'bp') {
      demolishMode = false;
      blueprintKind = blueprintKind === id ? null : id;
      selected = 3;
      msg(blueprintKind ? `แบบแปลน ${WBData.BLUEPRINTS[id].name} · แตะพื้นที่ว่างเพื่อสร้าง` : 'ยกเลิกแบบแปลน');
    } else if (type === 'b') {
      demolishMode = false;
      blueprintKind = null;
      buildKind = id;
      selected = id === 'wall' ? 4 : id === 'door' ? 5 : 3;
      msg('เลือกสร้าง: ' + WBData.BUILDINGS[id].name);
    } else if (type === 'demolish') {
      blueprintKind = null;
      demolishMode = !demolishMode;
      msg(demolishMode ? 'โหมดรื้อถอนเปิดอยู่ · แตะสิ่งก่อสร้างเพื่อรื้อคืนไม้ 50%' : 'ปิดโหมดรื้อถอนแล้ว');
    } else if (type === 'exit') {
      demolishMode = false;
      blueprintKind = null;
      selected = 0;
      msg('ออกจากโหมดสร้างบ้านแล้ว');
    }
    dirty = true;
    renderBuildStrip();
  });
}

// Smart Auto-Tool Context Detection
function detectSmartContext() {
  const t = facingTile(), k = key(t.x, t.y), b = S.build[k];
  if (demolishMode) return { mode: 'demolish', icon: '🔨', label: 'รื้อถอน', combat: false };
  if (blueprintKind) return { mode: 'blueprint', icon: '🏠', label: 'วางบ้าน', combat: false };
  if (b === 'bed') return { mode: 'interact', icon: '🛏', label: isNight() ? 'นอนข้ามคืน' : 'พักผ่อน', combat: false };
  if (b === 'chest') return { mode: 'interact', icon: '📦', label: 'เปิดหีบ', combat: false };
  if (b === 'campfire') return { mode: 'interact', icon: '🔥', label: 'ทำอาหาร', combat: false };
  if (b === 'workbench' || b === 'furnace') return { mode: 'interact', icon: '🔨', label: 'คราฟต์', combat: false };

  const eq = getEquipStats();
  const enemy = nearest(S.enemies.filter(q => q.hp > 0), Math.max(2.05, eq.range));
  if (enemy) return { mode: 'tool', slot: 2, icon: '⚔', label: 'ตีมอน', combat: true };

  if ([3, 4, 5].includes(selected)) {
    const bname = selected === 3 ? (WBData.BUILDINGS[buildKind]?.name || 'สร้าง') : specs[selected][2];
    return { mode: 'tool', slot: selected, icon: '🪵', label: bname, combat: false };
  }
  if (selected === 6) return { mode: 'tool', slot: 6, icon: '🌱', label: 'ปลูกผัก', combat: false };

  const facingCrop = S.crops[k];
  if (facingCrop && S.time - facingCrop.start >= (WBData.CROPS[facingCrop.kind]?.grow || 18)) {
    return { mode: 'tool', slot: 7, icon: '🥕', label: 'เก็บผัก', combat: false };
  }
  const nearCrop = nearest(
    Object.values(S.crops).filter(c => S.time - c.start >= (WBData.CROPS[c.kind]?.grow || 18)).map(q => ({ ...q, type: 'crop' })),
    2.15
  );
  if (nearCrop) return { mode: 'tool', slot: 7, icon: '🥕', label: 'เก็บผัก', combat: false };

  const facingObj = S.objects[k];
  if (facingObj?.type === 'tree') return { mode: 'tool', slot: 0, icon: '🪓', label: 'ตัดไม้', combat: false };
  if (facingObj?.type === 'rock') return { mode: 'tool', slot: 1, icon: '⛏', label: 'ขุดหิน', combat: false };

  const nearObj = nearest(Object.values(S.objects), 2.15);
  if (nearObj?.type === 'tree') return { mode: 'tool', slot: 0, icon: '🪓', label: 'ตัดไม้', combat: false };
  if (nearObj?.type === 'rock') return { mode: 'tool', slot: 1, icon: '⛏', label: 'ขุดหิน', combat: false };

  const s = specs[selected];
  return { mode: 'tool', slot: selected, icon: s[1], label: s[2], combat: false };
}

let lastSmartKey = '';
function updateSmartButton() {
  const ctx = detectSmartContext();
  const sig = ctx.icon + '|' + ctx.label + '|' + (ctx.combat ? 1 : 0);
  if (sig === lastSmartKey) return;
  lastSmartKey = sig;
  const btn = $('act');
  if (!btn) return;
  const ic = btn.querySelector('.act-icon'), lb = btn.querySelector('.act-label');
  if (ic) ic.textContent = ctx.icon;
  if (lb) lb.textContent = ctx.label;
  btn.classList.toggle('combat', !!ctx.combat);
}

function interact() {
  if (paused) return;
  if (demolishMode) { demolishBuilding(facingTile()); return; }
  if (blueprintKind) { placeBlueprint(facingTile()); return; }
  const t = facingTile(), b = S.build[key(t.x, t.y)];
  if (b === 'bed') {
    const room = getPlayerRoom();
    const comfort = room ? room.comfort : 1;
    const buffDur = 90 + comfort * 30;
    S.restedLevel = comfort;
    if (isNight()) {
      const hr = (8 + S.time / 15) % 24;
      const hrsToMorning = hr >= 19 ? (24 - hr + 7) : (7 - hr);
      S.time += hrsToMorning * 15;
      S.restedUntil = S.time + buffDur;
      S.p.hp = 100;
      S.p.food = Math.max(25, S.p.food - 8);
      S.stamina = 100;
      playSfx('quest');
      emitFx('text', S.p.x, S.p.y - 0.6, `🌅 เช้าวันใหม่! สดชื่น Lv.${comfort}`, '#ffe994');
      msg(`นอนข้ามคืนถึง 07:00 น. · ได้บัฟสดชื่น (Comfort Lv.${comfort})`);
    } else {
      S.restedUntil = S.time + buffDur;
      S.p.hp = 100;
      S.p.food = Math.max(20, S.p.food - 10);
      S.stamina = 100;
      playSfx('quest');
      emitFx('text', S.p.x, S.p.y - 0.6, `✨ พักผ่อนเต็มอิ่ม (Lv.${comfort})`, '#b9f5b0');
      msg(`พักผ่อนแล้ว · ได้บัฟสดชื่น (Comfort Lv.${comfort})`);
    }
  } else if (b === 'chest') {
    openPanel('chest');
  } else if (b === 'campfire') {
    openPanel('cook');
  } else if (b === 'workbench' || b === 'furnace') {
    openPanel('craft');
  } else {
    const ctx = detectSmartContext();
    if (ctx.mode === 'tool' && ctx.slot !== selected) { selected = ctx.slot; dirty = true; }
    target = null;
    action();
  }
  dirty = true;
}

$('act').onclick = null;
let actTimer = null;
function stopActHold() {
  if (actTimer) { clearInterval(actTimer); actTimer = null; }
  $('act').classList.remove('holding');
}
$('act').addEventListener('pointerdown', e => {
  e.preventDefault();
  $('act').setPointerCapture(e.pointerId);
  interact();
  stopActHold();
  $('act').classList.add('holding');
  actTimer = setInterval(() => { if (!paused) interact(); }, 290);
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) $('act').addEventListener(ev, stopActHold);
window.addEventListener('blur', stopActHold);

if ($('quick-bag')) $('quick-bag').onclick = () => openPanel('inventory');

function setDrawer(open) {
  document.body.classList.toggle('drawer-open', open);
  const btn = $('toggle-drawer'), bd = $('drawer-backdrop');
  if (btn) btn.setAttribute('aria-expanded', String(open));
  if (bd) bd.hidden = !open;
  if (open) { releaseJoy(); stopActHold(); }
}
if ($('toggle-drawer')) $('toggle-drawer').onclick = () => setDrawer(!document.body.classList.contains('drawer-open'));
if ($('close-drawer')) $('close-drawer').onclick = () => setDrawer(false);
if ($('drawer-backdrop')) $('drawer-backdrop').onclick = () => setDrawer(false);
document.querySelectorAll('[data-proxy]').forEach(b => b.onclick = () => {
  setDrawer(false);
  const t = $(b.dataset.proxy);
  if (t) t.click();
});
if ($('toggle-hud')) $('toggle-hud').onclick = () => {
  const on = document.body.classList.toggle('minimal-ui');
  $('toggle-hud').setAttribute('aria-pressed', String(on));
  msg(on ? 'ซ่อนแถบเครื่องมือแล้ว (แตะ 👁 เพื่อแสดง)' : 'แสดงแถบเครื่องมือแล้ว');
};

const refreshBase = refresh;
refresh = function () {
  refreshBase();
  $('stamina').textContent = 'STA ' + Math.ceil(S.stamina);
  const room = getPlayerRoom();
  const sb = $('shelter-badge');
  if (sb) {
    const inside = !!room || isSheltered();
    sb.hidden = !inside;
    if (inside) sb.textContent = room ? `🏠 ในบ้าน · Lv.${room.comfort}` : '🏠 ในบ้าน';
  }
  const rb = $('rested-badge');
  if (rb) {
    const rested = isWellRested();
    rb.hidden = !rested;
    if (rested) rb.textContent = `✨ สดชื่น Lv.${S.restedLevel || 1}`;
  }
  $('inventory').innerHTML = Object.entries(S.inv).map(([k, n]) => `<span class="inv">${img(iconMap[k])}<b>${n}</b></span>`).join('');
  const eatLbl = $('eat')?.querySelector('.act-label');
  if (eatLbl) eatLbl.textContent = 'กิน (' + S.inv.crop + ')';
  renderBuildStrip();
};

function closePanel() {
  if ($('panel').open) $('panel').close();
  paused = false;
  keys = {};
  releaseJoy();
  stopActHold();
  last = performance.now();
}

function questChapterComplete() {
  const qinfo = currentQuest();
  if (qinfo.allDone) return false;
  return qinfo.ch.tasks(S).every(q => q[1]);
}

function openPanel(kind) {
  setDrawer(false);
  paused = true;
  keys = {};
  releaseJoy();
  stopActHold();
  target = null;

  const titles = {
    menu: 'Wildbound',
    inventory: 'กระเป๋า · 24 ช่อง',
    craft: 'คราฟต์อุปกรณ์',
    build: 'สิ่งก่อสร้าง',
    farm: 'เมล็ดพันธุ์ผัก',
    equipment: 'อุปกรณ์ & ค่าพลัง',
    quest: 'ภารกิจ',
    settings: 'ตั้งค่า & สำรองเซฟ',
    cook: '🔥 ทำอาหาร (กองไฟ)',
    chest: '📦 หีบเก็บของ (16 ช่อง)'
  };
  const body = $('panelbody');
  body.innerHTML = '';
  $('paneltitle').textContent = titles[kind] || 'Wildbound';

  if (kind === 'menu') {
    body.innerHTML = `
      <div class="mainmenu">
        <div class="eyebrow">V0.2 ALPHA 2.1</div>
        <h1>WILDBOUND</h1>
        <p>Enchanted Woodland Edition</p>
        <p class="muted">ตัดไม้ → สร้างฐาน → ปลูกอาหาร → คราฟต์อุปกรณ์ → ปราบบอสราชันย์ศิลา</p>
        <button id="resume" class="primary">เข้าสู่ป่า / เล่นต่อ</button>
        <button id="menuload">โหลดเกมที่บันทึก</button>
        <button id="menusettings">⚙ ตั้งค่า / สำรองเซฟ (Export/Import)</button>
        <p class="muted">WASD / จอย: เดิน · E / ปุ่มใหญ่: ใช้เครื่องมืออัตโนมัติ<br>แตะต้นไม้ หิน ผัก หรือมอนสเตอร์บนจอได้เลย</p>
        <a href="alpha1/">เปิด Alpha 1 ที่เก็บไว้</a>
      </div>`;
    $('resume').onclick = closePanel;
    $('menuload').onclick = () => { if (restore()) closePanel(); };
    $('menusettings').onclick = () => openPanel('settings');
  }

  if (kind === 'inventory') {
    const list = entries();
    const cropSummary = Object.entries(S.cropsInv || {})
      .filter(([, n]) => n > 0)
      .map(([ck, n]) => `${WBData.CROPS[ck]?.name || ck} ×${n}`).join(' · ');
    body.innerHTML = `
      <div class="bag-grid">${Array.from({ length: 24 }, (_, i) => {
        const o = list[i];
        const st = o ? WBData.ITEM_STATS[o.id] : null;
        return `<button class="bag-slot" ${o ? `data-item="${o.id}" title="${st?.desc || o.id}" aria-label="${o.id} ${o.n}"` : 'disabled aria-label="ช่องว่าง"'}>${o ? img(o.icon) + `<span>${o.n}</span>` : ''}</button>`;
      }).join('')}</div>
      <p id="itemdetail">${cropSummary ? '<b>ผักในกระเป๋า:</b> ' + cropSummary + '<br>' : ''}แตะไอเทมเพื่อกิน ใช้ยา หรือสวมใส่อาวุธ/เกราะ</p>`;
    body.querySelectorAll('[data-item]').forEach(b => b.onclick = () => {
      const id = b.dataset.item;
      if (id === 'crop') { eat(); openPanel('inventory'); }
      else { useItem(id); openPanel('inventory'); }
    });
  }

  if (kind === 'craft') {
    body.innerHTML = `<p>สร้างอุปกรณ์จากทรัพยากรในป่า · 64 สูตร (แยกค่าพลังตาม Tier)</p>
      <div class="craft-grid">${catalog.map(i => {
        const c = WBData.itemCost(i);
        const st = WBData.ITEM_STATS[i.id] || {};
        const can = Object.entries(c).every(([k, n]) => (S.inv[k] || 0) >= n);
        const tierBadge = st.tier ? `<em class="tier-tag t${st.tier}">T${st.tier}</em>` : '';
        return `<button data-craft="${i.id}" ${can ? '' : 'disabled'}>${img(i.id)}<span><b>${i.name}</b> ${tierBadge}<small>${st.desc ? st.desc + ' · ' : ''}${Object.entries(c).map(([k, n]) => `${k} ${n}`).join(' · ')}</small></span></button>`;
      }).join('')}</div>`;
    body.querySelectorAll('[data-craft]').forEach(b => b.onclick = () => { craft(b.dataset.craft); openPanel('craft'); });
  }

  if (kind === 'cook') {
    body.innerHTML = `<p>ทำอาหารร้อน ๆ และยาฟื้นพลังจากกองไฟ (ช่วยกันมอนตอนกลางคืนด้วย!)</p>
      <div class="craft-grid">${WBData.COOK_RECIPES.map(r => {
        const can = Object.entries(r.cost).every(([k, n]) => (S.inv[k] || 0) >= n);
        return `<button data-cook="${r.id}" ${can ? '' : 'disabled'}>${img(r.id)}<span><b>${r.name}</b><small>${r.desc} · ใช้ ${Object.entries(r.cost).map(([k, n]) => `${k} ${n}`).join(' + ')}</small></span></button>`;
      }).join('')}</div>`;
    body.querySelectorAll('[data-cook]').forEach(b => b.onclick = () => { cook(b.dataset.cook); openPanel('cook'); });
  }

  if (kind === 'chest') {
    const chestItems = Object.entries(S.chest || {}).filter(([, n]) => n > 0);
    const bagCrafted = Object.entries(S.crafted || {}).filter(([, n]) => n > 0);
    body.innerHTML = `
      <p>เก็บของแยกจากกระเป๋าตัวละคร (แตะไอเทมเพื่อย้ายเข้า/ออก)</p>
      <h3 class="subhead">ในหีบเก็บของ (${chestItems.length}/16)</h3>
      <div class="bag-grid">${Array.from({ length: 16 }, (_, i) => {
        const pair = chestItems[i];
        return `<button class="bag-slot" ${pair ? `data-withdraw="${pair[0]}"` : 'disabled'}>${pair ? img(pair[0]) + `<span>${pair[1]}</span>` : ''}</button>`;
      }).join('')}</div>
      <h3 class="subhead">ฝากจากกระเป๋า</h3>
      <div class="bag-grid">${bagCrafted.length ? bagCrafted.map(([id, n]) =>
        `<button class="bag-slot" data-deposit="${id}">${img(id)}<span>${n}</span></button>`
      ).join('') : '<p class="muted" style="grid-column:1/-1">ยังไม่มีไอเทมคราฟต์ในกระเป๋าให้ฝาก</p>'}</div>`;
    body.querySelectorAll('[data-deposit]').forEach(b => b.onclick = () => {
      const id = b.dataset.deposit;
      if (!S.crafted[id]) return;
      if (!S.chest[id] && Object.values(S.chest).filter(n => n > 0).length >= 16) { msg('หีบเก็บของเต็ม 16 ช่อง'); return; }
      S.crafted[id]--;
      S.chest[id] = (S.chest[id] || 0) + 1;
      playSfx('ui');
      dirty = true;
      openPanel('chest');
    });
    body.querySelectorAll('[data-withdraw]').forEach(b => b.onclick = () => {
      const id = b.dataset.withdraw;
      if (!S.chest[id]) return;
      if (!S.crafted[id] && entries().length >= 24) { msg('กระเป๋าเต็ม 24 ช่อง'); return; }
      S.chest[id]--;
      if (S.chest[id] <= 0) delete S.chest[id];
      S.crafted[id] = (S.crafted[id] || 0) + 1;
      playSfx('ui');
      dirty = true;
      openPanel('chest');
    });
  }

  if (kind === 'build') {
    body.innerHTML = `
      <div class="build-bar">
        <p>ปูพื้นแล้ววางผนัง/เฟอร์นิเจอร์ทับได้เลย · อยู่ในบ้านจะฟื้นฟูเลือดอัตโนมัติและกันมอนสเตอร์</p>
        <div class="bp-grid">${Object.entries(WBData.BLUEPRINTS).map(([id, bp]) =>
          `<button class="bp-card ${blueprintKind === id ? 'selected' : ''}" data-blueprint="${id}"><b>🏠 ${bp.name} (ไม้ ${bp.cost})</b><small>${bp.desc}</small></button>`
        ).join('')}</div>
        <button id="demolish-toggle" class="${demolishMode ? 'primary' : ''}">🔨 ${demolishMode ? 'กำลังอยู่ในโหมดรื้อถอน (แตะเพื่อปิด)' : 'โหมดรื้อถอนสิ่งก่อสร้าง (คืนไม้ 50%)'}</button>
      </div>
      <div class="choice-grid">${Object.entries(WBData.BUILDINGS).map(([id, def]) =>
        `<button data-build="${id}" class="${!demolishMode && !blueprintKind && buildKind === id ? 'selected' : ''}"><img alt="" src="assets/building_furniture/sprites/${def.frame}.png">${def.name}<small>ไม้ ${def.cost}</small></button>`
      ).join('')}</div>`;
    body.querySelectorAll('[data-blueprint]').forEach(b => b.onclick = () => {
      demolishMode = false;
      blueprintKind = b.dataset.blueprint;
      selected = 3;
      closePanel();
      renderBuildStrip();
      msg(`แบบแปลน ${WBData.BLUEPRINTS[blueprintKind].name} · แตะพื้นที่ว่างเพื่อสร้างใน 1 ที`);
    });
    $('demolish-toggle').onclick = () => {
      blueprintKind = null;
      demolishMode = !demolishMode;
      closePanel();
      renderBuildStrip();
      msg(demolishMode ? 'โหมดรื้อถอนเปิดอยู่ · แตะสิ่งก่อสร้างเพื่อรื้อคืนไม้ 50%' : 'ปิดโหมดรื้อถอนแล้ว');
    };
    body.querySelectorAll('[data-build]').forEach(b => b.onclick = () => {
      demolishMode = false;
      blueprintKind = null;
      buildKind = b.dataset.build;
      select(3);
      closePanel();
      renderBuildStrip();
      msg('เลือกสร้าง: ' + WBData.BUILDINGS[buildKind].name + ' · ดูกรอบสีเขียวแล้วกดวาง');
    });
  }

  if (kind === 'farm') {
    body.innerHTML = `<p>เลือกชนิดพืชผักที่จะปลูก (แต่ละชนิดโตไวและฟื้นฟูพลังต่างกัน)</p>
      <div class="choice-grid">${cropKinds.map(c => {
        const def = WBData.CROPS[c];
        return `<button data-crop="${c}" class="${cropKind === c ? 'selected' : ''}"><img alt="" src="assets/farming_crops/sprites/${c}_mature.png">${def.name}<small>${def.grow}วิ · +${def.hp}HP/+${def.food}F</small></button>`;
      }).join('')}</div>`;
    body.querySelectorAll('[data-crop]').forEach(b => b.onclick = () => {
      demolishMode = false;
      cropKind = b.dataset.crop;
      select(6);
      closePanel();
      msg('เลือกเมล็ด: ' + WBData.CROPS[cropKind].name);
    });
  }

  if (kind === 'equipment') {
    const eq = getEquipStats();
    body.innerHTML = `
      <div class="stat-summary">
        <span>⚔ โจมตี: <b>${eq.atk}</b></span>
        <span>🛡 กันดาเมจ: <b>${Math.round(eq.def * 100)}%</b></span>
        <span>⚡ คริติคอล: <b>${Math.round(eq.crit * 100)}%</b></span>
        <span>👟 ความเร็ว: <b>${Math.round(eq.speed * 100)}%</b></span>
      </div>
      ${Object.entries(S.equipment).map(([slot, item]) => {
        const st = item ? WBData.ITEM_STATS[item.id] : null;
        return `<p class="equip-row">${item ? img(item.id) : ''}<span><b>${slot}</b>: ${item?.id || 'ยังไม่สวม'}${st?.desc ? `<br><small class="muted">${st.desc}</small>` : ''}</span><button data-unequip="${slot}" ${item ? '' : 'disabled'}>ถอด</button></p>`;
      }).join('')}
      <p class="muted">คราฟต์ไอเทมระดับสูง (T1–T4) แล้วแตะในกระเป๋าเพื่อสวมใส่</p>`;
    body.querySelectorAll('[data-unequip]').forEach(b => b.onclick = () => {
      S.equipment[b.dataset.unequip] = null;
      playSfx('ui');
      dirty = true;
      openPanel('equipment');
    });
  }

  if (kind === 'quest') {
    refresh();
    const qinfo = currentQuest();
    if (qinfo.allDone) {
      body.innerHTML = `<p><b>🏆 ยินดีด้วย! คุณพิชิตภารกิจครบทุกบทและปราบราชันย์ศิลาเรียบร้อยแล้ว</b></p><p class="muted">สร้างอาณาจักรและออกสำรวจ Enchanted Woodland ได้ตามอิสระ</p>`;
    } else {
      const canClaim = questChapterComplete();
      body.innerHTML = `
        <p>${$('quest').innerHTML}</p>
        <p><b>รางวัลบทนี้:</b> ${qinfo.ch.rewardText}</p>
        <button id="claim" class="${canClaim ? 'primary' : ''}" ${canClaim ? '' : 'disabled'}>🎁 รับรางวัลและไปบทถัดไป</button>
        <p class="muted">ความคืบหน้าเนื้อเรื่อง: บทที่ ${qinfo.idx + 1} / ${WBData.QUEST_CHAPTERS.length}</p>`;
      $('claim').onclick = () => {
        if (!questChapterComplete()) return;
        qinfo.ch.grant(S);
        S.questChapter = (S.questChapter || 0) + 1;
        if (S.questChapter >= 1) S.rewarded = true;
        playSfx('quest');
        dirty = true;
        msg('รับรางวัลสำเร็จ! ปลดล็อกภารกิจบทถัดไป');
        openPanel('quest');
      };
    }
  }

  if (kind === 'settings') {
    body.innerHTML = `
      <label class="setting">โทนสีภาพ<select id="color-opt">${[['vivid', 'สดใส (Vivid)'], ['warm', 'อบอุ่นแฟนตาซี (Warm)'], ['original', 'คลาสสิก (Original)']].map(([v, l]) => `<option value="${v}" ${(S.colorMode || 'vivid') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="setting">สภาพอากาศ<select id="weather">${['auto', 'clear', 'rain', 'fog'].map(v => `<option ${S.weather === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label class="setting">อนุภาค / หิ่งห้อย<input id="particles" type="checkbox" ${S.particles ? 'checked' : ''}></label>
      <label class="setting">เสียงเอฟเฟกต์ (SFX)<input id="sound-opt" type="checkbox" ${S.sound !== false ? 'checked' : ''}></label>
      <label class="setting">สั่นเตือนบนมือถือ (Haptics)<input id="haptics-opt" type="checkbox" ${S.haptics !== false ? 'checked' : ''}></label>
      <button id="settingssave" class="primary">💾 บันทึกเกมทันที</button>
      <hr class="sep">
      <h3 class="subhead">สำรอง / ย้ายเซฟ (Export / Import)</h3>
      <div class="save-tools">
        <button id="btn-export">📤 สร้างโค้ดเซฟ &amp; คัดลอก</button>
        <button id="btn-import">📥 นำเข้าโค้ดเซฟ</button>
      </div>
      <textarea id="save-code" rows="3" placeholder="วางโค้ดเซฟที่นี่เพื่อนำเข้า หรือกดสร้างโค้ดเซฟเพื่อคัดลอกเก็บไว้..."></textarea>
      <p class="muted">เกมหยุดอัตโนมัติขณะเปิดเมนู และบันทึกอัตโนมัติทุก 30 วินาที</p>`;

    $('color-opt').onchange = e => { S.colorMode = e.target.value; applyAudioPrefs(); };
    $('weather').onchange = e => S.weather = e.target.value;
    $('particles').onchange = e => S.particles = e.target.checked;
    $('sound-opt').onchange = e => { S.sound = e.target.checked; applyAudioPrefs(); if (S.sound) playSfx('ui'); };
    $('haptics-opt').onchange = e => { S.haptics = e.target.checked; applyAudioPrefs(); };
    $('settingssave').onclick = () => persist(true);
    $('btn-export').onclick = async () => {
      const code = WBStorage.exportCode(S);
      $('save-code').value = code;
      try { await navigator.clipboard.writeText(code); msg('คัดลอกโค้ดเซฟลงคลิปบอร์ดแล้ว!'); }
      catch { msg('สร้างโค้ดเซฟแล้ว — กดคัดลอกในช่องข้อความได้เลย'); }
    };
    $('btn-import').onclick = () => {
      const parsed = WBStorage.importCode($('save-code').value);
      if (!parsed) { msg('โค้ดเซฟไม่ถูกต้อง'); return; }
      if (restore(parsed)) { persist(); closePanel(); }
    };
  }

  if (!$('panel').open) $('panel').showModal();
}

$('closepanel').onclick = closePanel;
$('panel').addEventListener('cancel', e => { e.preventDefault(); closePanel(); });
$('menu').onclick = () => openPanel('menu');
document.addEventListener('visibilitychange', () => { keys = {}; releaseJoy(); stopActHold(); if (document.hidden) persist(); });

class Woodland extends Phaser.Scene {
  preload() {
    this.load.on('progress', v => $('loading').textContent = 'กำลังโหลด Enchanted Woodland… ' + Math.round(v * 100) + '%');
    this.failures = [];
    this.load.on('loaderror', f => this.failures.push(f.key));
    for (const [id, [folder, name]] of Object.entries(packs)) {
      this.load.atlas(id, `assets/${folder}/${name}.png`, `assets/${folder}/${name}.json`);
    }
    this.load.spritesheet('character', 'assets/character/character-v2.png', { frameWidth: 64, frameHeight: 64 });
    this.load.spritesheet('terrain', 'assets/terrain/terrain-v2.png', { frameWidth: 32, frameHeight: 32 });
    this.load.json('char-anims', 'assets/character/animations.json');
    this.load.json('monster-meta', 'assets/monsters_bosses/monsters-meta.json');
    this.load.json('catalog', 'assets/items_equipment/items-meta.json');
  }

  create() {
    if (this.failures.length) {
      $('loading').textContent = 'โหลดไฟล์ไม่สำเร็จ: ' + this.failures.join(', ') + ' — รีเฟรชเพื่อลองใหม่';
      return;
    }
    scene = this;
    catalog = this.cache.json.get('catalog').items;

    for (const [id, a] of Object.entries(this.cache.json.get('char-anims').animations)) {
      this.anims.create({ key: id, frames: a.frames.map(frame => ({ key: 'character', frame })), frameRate: a.frameRate, repeat: a.repeat });
    }
    for (const [id, m] of Object.entries(this.cache.json.get('monster-meta').monsters)) {
      for (const [actName, a] of Object.entries(m.animations)) {
        this.anims.create({ key: id + '_' + actName, frames: a.frames.map(frame => ({ key: 'monsters', frame })), frameRate: a.frameRate, repeat: a.repeat });
      }
    }

    this.worldSprites = new Map();
    this.enemySprites = [];
    this.cropSprites = new Map();
    this.floorSprites = new Map();
    this.buildSprites = new Map();
    this.roofSprites = new Map();
    this.floaters = [];
    this.dusts = [];

    // Extrude terrain tiles by 1px at runtime to eliminate 1px tile seams at all canvas scales
    const rawTex = this.textures.get('terrain').getSourceImage();
    const cols = Math.floor(rawTex.width / T), rows = Math.floor(rawTex.height / T);
    const extKey = 'terrain-ext';
    if (!this.textures.exists(extKey)) {
      const ext = this.textures.createCanvas(extKey, cols * (T + 2), rows * (T + 2));
      const ectx = ext.context;
      ectx.imageSmoothingEnabled = false;
      for (let ry = 0; ry < rows; ry++) {
        for (let rx = 0; rx < cols; rx++) {
          const sx = rx * T, sy = ry * T, dx = rx * (T + 2) + 1, dy = ry * (T + 2) + 1;
          ectx.drawImage(rawTex, sx, sy, T, T, dx, dy, T, T);
          ectx.drawImage(rawTex, sx, sy, T, 1, dx, dy - 1, T, 1);
          ectx.drawImage(rawTex, sx, sy + T - 1, T, 1, dx, dy + T, T, 1);
          ectx.drawImage(rawTex, sx, sy, 1, T, dx - 1, dy, 1, T);
          ectx.drawImage(rawTex, sx + T - 1, sy, 1, T, dx + T, dy, 1, T);
          ectx.drawImage(rawTex, sx, sy, 1, 1, dx - 1, dy - 1, 1, 1);
          ectx.drawImage(rawTex, sx + T - 1, sy, 1, 1, dx + T, dy - 1, 1, 1);
          ectx.drawImage(rawTex, sx, sy + T - 1, 1, 1, dx - 1, dy + T, 1, 1);
          ectx.drawImage(rawTex, sx + T - 1, sy + T - 1, 1, 1, dx + T, dy + T, 1, 1);
        }
      }
      ext.refresh();
    }

    // Create finer 2x2 micro-tiled wood & stone floor textures so interior planks/stones look delicate and spacious
    for (const [fineKey, f1, f2] of [
      ['wood_floor_fine', 'wood_floor', 'wood_floor_mirror'],
      ['stone_floor_fine', 'stone_floor', 'stone_floor_mirror']
    ]) {
      if (!this.textures.exists(fineKey)) {
        const srcImg = this.textures.get('building').getSourceImage();
        const fr1 = this.textures.getFrame('building', f1);
        const fr2 = this.textures.getFrame('building', f2) || fr1;
        const cv = this.textures.createCanvas(fineKey, T, T);
        const cx = cv.context;
        cx.imageSmoothingEnabled = false;
        const h = T / 2;
        cx.drawImage(srcImg, fr1.cutX, fr1.cutY, fr1.cutWidth, fr1.cutHeight, 0, 0, h, h);
        cx.drawImage(srcImg, fr2.cutX, fr2.cutY, fr2.cutWidth, fr2.cutHeight, h, 0, h, h);
        cx.drawImage(srcImg, fr2.cutX, fr2.cutY, fr2.cutWidth, fr2.cutHeight, 0, h, h, h);
        cx.drawImage(srcImg, fr1.cutX, fr1.cutY, fr1.cutWidth, fr1.cutHeight, h, h, h, h);
        cv.refresh();
      }
    }

    this.map = this.make.tilemap({ tileWidth: T, tileHeight: T, width: W, height: W });
    this.tiles = this.map.addTilesetImage('terrain-ext', extKey, T, T, 1, 2);
    this.ground = this.map.createBlankLayer('ground', this.tiles, 0, 0).setDepth(-100);
    this.shadowGfx = this.add.graphics().setDepth(-5);
    this.wallGfx = this.add.graphics().setDepth(8200);
    this.autoRoofGfx = this.add.graphics().setDepth(8450);
    this.hero = this.add.sprite(S.p.x * T, S.p.y * T, 'character', 0).setOrigin(0.5, 0.875).setScale(0.8);
    this.cursor = this.add.rectangle(0, 0, T, T).setStrokeStyle(1, 0xffdf99).setDepth(9999);

    // Ghost Preview sprite for single building placement + Graphics for multi-tile Blueprint preview
    this.ghost = this.add.image(0, 0, 'building', 'wood_floor').setOrigin(0.5, 1).setAlpha(0.55).setDepth(9998).setVisible(false);
    this.bpGfx = this.add.graphics().setDepth(9998);

    // Graphics layer for Monster HP Bars
    this.hpGfx = this.add.graphics().setDepth(9997);

    // Hurt red flash overlay
    this.hurtFlash = this.add.rectangle(0, 0, SW, SH, 0xd93829, 0).setOrigin(0).setScrollFactor(0).setDepth(10002);

    this.fx = new WildboundFX.WoodlandFX(this.textures.get('weather').getSourceImage(), SW, SH);
    this.overlay = this.textures.createCanvas('light-overlay', SW, SH);
    this.add.image(0, 0, 'light-overlay').setOrigin(0).setDepth(10000).setScrollFactor(0);

    this.cameras.main.setBounds(0, 0, W * T, W * T);
    this.cameras.main.roundPixels = true;

    activeCanvas = this.game.canvas;
    activeCanvas.addEventListener('pointerdown', tap);
    C.style.display = 'none';
    $('phaser-host').style.display = 'block';

    $('panels').innerHTML = [
      ['inventory', 'bag', 'กระเป๋า'],
      ['craft', 'craft', 'คราฟต์'],
      ['build', 'build', 'สร้าง'],
      ['farm', 'seed', 'ปลูก'],
      ['equipment', 'armor', 'อุปกรณ์'],
      ['quest', 'quest', 'ภารกิจ'],
      ['settings', 'settings', 'ตั้งค่า']
    ].map(([id, icon, label]) => `<button data-panel="${id}">${uiIcon(icon)}<span>${label}</span></button>`).join('');
    document.querySelectorAll('[data-panel]').forEach(b => b.onclick = () => openPanel(b.dataset.panel));

    const toolIcons = ['woodcutter_axe', 'iron_pickaxe', 'iron_sword', 'oak_log', 'oak_log', 'oak_log', 'garden_hoe', 'sickle'];
    document.querySelectorAll('#tools b').forEach((b, i) => b.innerHTML = img(toolIcons[i]));

    $('engine').textContent = 'Phaser ' + Phaser.VERSION + ' · Alpha 2.1 · Modular';
    $('loading').hidden = true;
    this.ready = true;
    phaserReady = true;
    syncWorld = true;
    applyAudioPrefs();
    if (S.time < 5) msg('ยินดีต้อนรับ! เลือกขวานแล้วตัดไม้');
    openPanel('menu');
  }

  rebuild() {
    for (let y = 0; y < W; y++) {
      for (let x = 0; x < W; x++) {
        const frame = water(x, y) ? 16 : path(x, y) ? 8 + Math.floor(rand(x, y) * 4) : Math.floor(rand(x, y, S.seed) * 8);
        this.ground.putTileAt(frame, x, y);
      }
    }
    for (const map of [this.worldSprites, this.cropSprites, this.floorSprites, this.buildSprites, this.roofSprites]) {
      for (const sprite of map.values()) sprite.destroy();
      map.clear();
    }
    this.enemySprites.forEach(s => s.destroy());
    this.enemySprites = [];
    syncWorld = false;
  }

  spawnFloater(x, y, text, color) {
    if (!text) return;
    const t = this.add.text(x * T, y * T, text, {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '11px',
      fontStyle: 'bold',
      color: color || '#fff6d6',
      stroke: '#161a1e',
      strokeThickness: 3
    }).setOrigin(0.5).setDepth(10001);
    this.floaters.push({ obj: t, life: 0.85, max: 0.85 });
  }

  spawnDust(x, y, hexColor) {
    const col = parseInt((hexColor || '#e2d2b5').replace('#', ''), 16);
    for (let i = 0; i < 5; i++) {
      const a = (Math.PI * 2 * i) / 5 + Math.random() * 0.6;
      const spd = 16 + Math.random() * 20;
      const r = this.add.rectangle(x * T, y * T, 4, 4, col, 0.85).setDepth(9995);
      this.dusts.push({ obj: r, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 10, life: 0.36, max: 0.36 });
    }
  }

  update(_, delta) {
    if (!this.ready) return;
    const dt = Math.min(0.05, delta / 1000);
    frame(dt, performance.now());
    updateSmartButton();
    if (syncWorld) this.rebuild();

    $('screen').dataset.playerX = S.p.x.toFixed(3);
    $('screen').dataset.playerY = S.p.y.toFixed(3);

    const camera = this.cameras.main;
    camera.setScroll(Math.round(cam.x), Math.round(cam.y));
    const visible = (x, y, pad = 150) => x * T > cam.x - pad && x * T < cam.x + SW + pad && y * T > cam.y - pad && y * T < cam.y + SH + pad;

    // Drain FX event queue (floating text, construction dust, camera shake, red hurt flash)
    while (fxEvents.length) {
      const ev = fxEvents.shift();
      if (ev.text) this.spawnFloater(ev.x, ev.y, ev.text, ev.color);
      if (ev.kind === 'dust') this.spawnDust(ev.x, ev.y, ev.color);
      if (ev.kind === 'hurt') {
        camera.shake(120, 0.008);
        this.hurtFlash.setSize(SW, SH).setAlpha(0.28);
      } else if (ev.kind === 'shake') {
        camera.shake(90, 0.005);
      }
    }
    if (this.hurtFlash.alpha > 0) this.hurtFlash.setAlpha(Math.max(0, this.hurtFlash.alpha - dt * 1.4));

    for (let i = this.dusts.length - 1; i >= 0; i--) {
      const d = this.dusts[i];
      d.life -= dt;
      d.obj.x += d.vx * dt;
      d.obj.y += d.vy * dt;
      d.vy += 45 * dt;
      d.obj.setAlpha(clamp(d.life / d.max, 0, 1)).setScale(clamp(d.life / d.max, 0.2, 1));
      if (d.life <= 0) { d.obj.destroy(); this.dusts.splice(i, 1); }
    }

    // Advance construction pop-in animations
    for (const [k, an] of buildAnims) {
      if (an.delay > 0) an.delay -= dt;
      else {
        an.t += dt * 4.5;
        if (an.t >= 1) buildAnims.delete(k);
      }
    }

    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt;
      f.obj.y -= dt * 22;
      f.obj.setAlpha(clamp(f.life / f.max, 0, 1));
      if (f.life <= 0) { f.obj.destroy(); this.floaters.splice(i, 1); }
    }

    // World objects (trees & rocks)
    for (const [k, o] of Object.entries(S.objects)) {
      let sp = this.worldSprites.get(k);
      if (!sp && visible(o.x, o.y)) {
        const frame = o.type === 'rock' ? 'moss_boulder' : ['pine_teal', 'pine_moss', 'pine_amber', 'pine_young', 'ancient_tree'][Math.floor(rand(o.x, o.y) * 5)];
        sp = this.add.image((o.x + 0.5) * T, (o.y + 1) * T, 'forest', frame).setOrigin(0.5, 1).setScale(o.type === 'rock' ? 0.36 : 0.46);
        this.worldSprites.set(k, sp);
      }
      if (sp) sp.setVisible(visible(o.x, o.y)).setDepth((o.y + 0.95) * T).setAlpha(o.hp === 1 ? 0.8 : 1);
    }
    for (const [k, sp] of this.worldSprites) if (!S.objects[k]) { sp.destroy(); this.worldSprites.delete(k); }

    // Floors (fine 2x2 micro-tiled wood/stone planks rendered seamlessly underneath structures)
    for (const [k, fl] of Object.entries(S.floors || {})) {
      const [x, y] = k.split(',').map(Number);
      const bdef = WBData.BUILDINGS[fl];
      if (!bdef) continue;
      const fineKey = fl === 'stonefloor' ? 'stone_floor_fine' : 'wood_floor_fine';
      let sp = this.floorSprites.get(k);
      if (!sp) {
        sp = this.add.image((x + 0.5) * T, (y + 1) * T, fineKey).setOrigin(0.5, 1);
        this.floorSprites.set(k, sp);
      }
      if (sp.texture.key !== fineKey) sp.setTexture(fineKey);
      sp.setFlipX((x + y) % 2 === 1);
      sp.setVisible(visible(x, y)).setDepth(-10);
    }
    for (const [k, sp] of this.floorSprites) if (!S.floors?.[k]) { sp.destroy(); this.floorSprites.delete(k); }

    // Buildings & Furniture (Auto-Tiling side walls + corner pillars + animated doors + pop-in bounce)
    if (roomsDirty) recomputeRooms();
    this.shadowGfx.clear();
    this.wallGfx.clear();
    const heroTx = Math.floor(S.p.x), heroTy = Math.floor(S.p.y);

    for (const [k, b] of Object.entries(S.build)) {
      const [x, y] = k.split(',').map(Number);
      const bdef = WBData.BUILDINGS[b];
      if (!bdef) continue;
      const vis = visible(x, y);
      let sp = this.buildSprites.get(k);
      if (!sp) {
        sp = this.add.image((x + 0.5) * T, (y + 1) * T, 'building', bdef.frame).setOrigin(0.5, 1);
        this.buildSprites.set(k, sp);
      }

      // Pop-in spring scale during construction
      const an = buildAnims.get(k);
      let pop = 1;
      if (an) {
        if (an.delay > 0) pop = 0.01;
        else pop = an.t < 0.7 ? (0.2 + (an.t / 0.7) * 0.94) : (1.14 - ((an.t - 0.7) / 0.3) * 0.14);
      }

      sp.setFrame(bdef.frame);
      const baseScale = bdef.scale || 1.0;
      let sx = baseScale * pop, sy = baseScale * pop;
      let ox = (x + 0.5) * T, oy = (y + 1) * T;
      let targetAlpha = 1;

      // Top ridge beam connects continuously across walls AND windows (no notched gaps!)
      if ((b === 'wall' || b === 'stonewall' || b === 'window') && vis && pop > 0.5) {
        const hasL = WALL_LIKE.has(S.build[key(x - 1, y)]);
        const hasR = WALL_LIKE.has(S.build[key(x + 1, y)]);
        if (hasL || hasR) {
          const isSt = b === 'stonewall';
          const cDark = isSt ? 0x3b4248 : 0x3e281a;
          const cMid = isSt ? 0x6f7880 : 0x7b5535;
          const cHi = isSt ? 0x9aa3ab : 0xa67c52;
          this.wallGfx.fillStyle(cDark, 0.96).fillRect(x * T, y * T - 8, T, 6);
          this.wallGfx.fillStyle(cMid, 0.96).fillRect(x * T, y * T - 7, T, 4);
          this.wallGfx.fillStyle(cHi, 0.9).fillRect(x * T + 1, y * T - 7, T - 2, 2);
          this.wallGfx.fillStyle(cDark, 0.55);
          for (let gx = 8; gx < T; gx += 8) this.wallGfx.fillRect(x * T + gx, y * T - 7, 1, 4);
        }
      }

      // Auto-Tiling for walls: flush outer-edge side walls + perfectly aligned corner pillars
      let hideWallSprite = false;
      if (b === 'wall' || b === 'stonewall') {
        const hasU = WALL_LIKE.has(S.build[key(x, y - 1)]);
        const hasD = WALL_LIKE.has(S.build[key(x, y + 1)]);
        const hasL = WALL_LIKE.has(S.build[key(x - 1, y)]);
        const hasR = WALL_LIKE.has(S.build[key(x + 1, y)]);
        const verticalOnly = (hasU || hasD) && !hasL && !hasR;
        const isCorner = (hasU || hasD) && (hasL || hasR);
        const isStone = b === 'stonewall';
        const capDark = isStone ? 0x3b4248 : 0x3e281a;
        const capMid = isStone ? 0x6f7880 : 0x7b5535;
        const capHi = isStone ? 0x9aa3ab : 0xa67c52;
        const innerShadow = 0x101812;

        if (verticalOnly) {
          // Hide front-facing plaster sprite and draw pixel-textured 10px side wall along outer edge
          hideWallSprite = true;
          if (vis && pop > 0.5) {
            const floorR = !!S.floors?.[key(x + 1, y)];
            const floorL = !!S.floors?.[key(x - 1, y)];
            const wx = floorR && !floorL ? x * T : (floorL && !floorR ? x * T + T - 10 : x * T + 11);
            if (floorR && !floorL) this.shadowGfx.fillStyle(innerShadow, 0.22).fillRect(wx + 10, y * T, 5, T);
            if (floorL && !floorR) this.shadowGfx.fillStyle(innerShadow, 0.22).fillRect(wx - 5, y * T, 5, T);
            this.wallGfx.fillStyle(capDark, 0.98).fillRect(wx, y * T - 8, 10, T + 8);
            this.wallGfx.fillStyle(capMid, 0.98).fillRect(wx + 2, y * T - 7, 6, T + 6);
            this.wallGfx.fillStyle(capHi, 0.92).fillRect(wx + 3, y * T - 7, 2, T + 5);
            // Pixel-art plank/stone seams & nail accents so side walls match sprite detail
            this.wallGfx.fillStyle(capDark, 0.65);
            for (let gy = 0; gy < T; gy += 8) this.wallGfx.fillRect(wx + 2, y * T + gy - 4, 6, 1);
            this.wallGfx.fillStyle(isStone ? 0x627c52 : 0x5c3e26, 0.7);
            this.wallGfx.fillRect(wx + 5, y * T + 2, 2, 3);
            this.wallGfx.fillRect(wx + 3, y * T + 18, 2, 3);
          }
        } else if (isCorner && vis && pop > 0.5) {
          const px = hasR && !hasL ? x * T : (hasL && !hasR ? x * T + T - 10 : x * T);
          this.wallGfx.fillStyle(capDark, 0.98).fillRect(px, y * T - 8, 10, T + 8);
          this.wallGfx.fillStyle(capMid, 0.98).fillRect(px + 2, y * T - 7, 6, T + 6);
          this.wallGfx.fillStyle(capHi, 0.95).fillRect(px + 3, y * T - 7, 3, 4);
          this.wallGfx.fillStyle(capDark, 0.55).fillRect(px + 2, y * T + 4, 6, 1);
          this.wallGfx.fillStyle(capDark, 0.55).fillRect(px + 2, y * T + 18, 6, 1);
        }
        if (heroTx === x && heroTy === y - 1) targetAlpha = 0.46;
      }

      // Front-wall window fades gently when hero stands right behind it
      if (b === 'window' && heroTx === x && heroTy === y - 1) targetAlpha = 0.52;

      // Interactive Animated Doors: clean wooden jambs + real wooden floor visible when open!
      if (b === 'door') {
        let ds = doorStates.get(k);
        if (!ds) { ds = { open: false, anim: 0 }; doorStates.set(k, ds); }
        const dp = Math.hypot(S.p.x - (x + 0.5), S.p.y - (y + 0.5));
        if (!ds.open && dp < 1.35) { ds.open = true; playSfx('door_open'); }
        else if (ds.open && dp > 1.75) { ds.open = false; playSfx('door_close'); }
        ds.anim += ((ds.open ? 1 : 0) - ds.anim) * Math.min(1, dt * 10);
        if (vis && ds.anim > 0.05) {
          // Thin wooden door frame jambs on left & right (no ugly black box — real floor shows through!)
          this.wallGfx.fillStyle(0x472f1e, 0.95).fillRect(x * T + 1, y * T - 6, 4, T + 6);
          this.wallGfx.fillStyle(0x472f1e, 0.95).fillRect(x * T + T - 5, y * T - 6, 4, T + 6);
          this.wallGfx.fillStyle(0x7c5737, 0.92).fillRect(x * T + 1, y * T - 8, T - 2, 5);
        }
        sx = baseScale * (1 - ds.anim * 0.72) * pop;
        ox = (x + 0.5) * T - ds.anim * 10;
        targetAlpha = 1 - ds.anim * 0.15;
      }

      sp.setPosition(ox, oy).setScale(sx, sy);
      sp.setAlpha(sp.alpha + (targetAlpha - sp.alpha) * Math.min(1, dt * 10));
      sp.setVisible(vis && !hideWallSprite).setDepth((y + 0.95) * T);

      if (vis && !hideWallSprite && bdef.shadow && pop > 0.5) {
        const sw = Math.round(sp.displayWidth * 0.92);
        const sh = b === 'cottage' ? 14 : 7;
        this.shadowGfx.fillStyle(0x0c140e, 0.28).fillEllipse(ox, oy + 1, sw, sh);
      }
    }
    for (const [k, sp] of this.buildSprites) if (!S.build[k]) { sp.destroy(); this.buildSprites.delete(k); doorStates.delete(k); }

    // Hide stretched legacy roof sprites for enclosed rooms; keep standalone placed roofs only if outside any room
    const playerRoom = getPlayerRoom();
    for (const [k, rf] of Object.entries(S.roofs || {})) {
      const [x, y] = k.split(',').map(Number);
      const inRoom = detectedRooms.some(r => r.tiles.has(k));
      let sp = this.roofSprites.get(k);
      if (inRoom) {
        if (sp) sp.setVisible(false);
        continue;
      }
      const vis = visible(x, y, 220);
      if (!sp) {
        sp = this.add.image((x + 0.5) * T, (y + 0.72) * T, 'building', 'moss_roof_gable').setOrigin(0.5, 0.62);
        this.roofSprites.set(k, sp);
      }
      sp.setScale(1.0);
      sp.setVisible(vis).setDepth(8500);
      const inside = Math.hypot(S.p.x - (x + 0.5), S.p.y - (y + 0.5)) < (rf.radius || 2.1);
      const targetAlpha = inside ? 0.06 : 0.98;
      sp.setAlpha(sp.alpha + (targetAlpha - sp.alpha) * Math.min(1, dt * 8));
    }
    for (const [k, sp] of this.roofSprites) if (!S.roofs?.[k]) { sp.destroy(); this.roofSprites.delete(k); }

    // Crisp 1:1 Pixel-Art Shingled Pitched Roof for EVERY enclosed room + Indoor Rain Masking
    this.autoRoofGfx.clear();
    const indoorRects = [];
    for (const room of detectedRooms) {
      const insideThis = playerRoom === room;
      room.alpha += ((insideThis ? 0 : 1) - room.alpha) * Math.min(1, dt * 8);
      indoorRects.push({
        x: room.minX * T - cam.x,
        y: room.minY * T - cam.y,
        w: (room.maxX - room.minX + 1) * T,
        h: (room.maxY - room.minY + 1) * T
      });
      if (room.alpha > 0.03 && visible((room.minX + room.maxX) / 2, (room.minY + room.maxY) / 2, 260)) {
        const a = room.alpha;
        const rx = room.minX * T - 4;
        const ry = room.minY * T - 26;
        const rw = (room.maxX - room.minX + 1) * T + 8;
        const rh = (room.maxY - room.minY) * T + 22; // stops cleanly at top of front wall so door & front windows show below eaves!
        const ridgeY = Math.round(ry + rh * 0.46);

        // Eaves drop shadow on front wall below roof
        this.autoRoofGfx.fillStyle(0x0c140e, 0.34 * a).fillRect(rx + 2, ry + rh, rw - 4, 8);
        // Outer dark timber roof border
        this.autoRoofGfx.fillStyle(0x2d2118, a).fillRect(rx - 2, ry - 2, rw + 4, rh + 4);
        // Upper slope (lit mossy-shingle tone) & Lower slope (deeper shaded shingle tone)
        this.autoRoofGfx.fillStyle(0x526b44, a).fillRect(rx, ry, rw, ridgeY - ry);
        this.autoRoofGfx.fillStyle(0x3f5436, a).fillRect(rx, ridgeY, rw, ry + rh - ridgeY);

        // Layered staggered pixel-art roof shingle rows (8px high each)
        for (let sy = ry + 6; sy < ry + rh - 2; sy += 8) {
          const isLower = sy >= ridgeY;
          const rowIdx = Math.floor((sy - ry) / 8);
          // Shingle shadow lip
          this.autoRoofGfx.fillStyle(isLower ? 0x2a3b24 : 0x384d2e, 0.85 * a).fillRect(rx, sy, rw, 2);
          // Shingle highlight edge
          this.autoRoofGfx.fillStyle(isLower ? 0x587349 : 0x6f8c58, 0.55 * a).fillRect(rx + 2, sy - 5, rw - 4, 1);
          // Staggered vertical shingle cuts every 10px
          const offset = (rowIdx % 2) * 5;
          this.autoRoofGfx.fillStyle(0x283622, 0.72 * a);
          for (let sx = rx + 4 + offset; sx < rx + rw - 3; sx += 10) {
            this.autoRoofGfx.fillRect(sx, sy - 6, 1, 6);
          }
        }

        // Cozy moss accents & weathered wooden highlights on roof
        this.autoRoofGfx.fillStyle(0x7ea15b, 0.75 * a);
        for (let mx = rx + 10; mx < rx + rw - 16; mx += 28) {
          this.autoRoofGfx.fillRect(mx, ry + 10, 6, 3);
          this.autoRoofGfx.fillRect(mx + 12, ridgeY + 8, 8, 3);
        }

        // Left & right gable timber bargeboards (framing both sides cleanly)
        this.autoRoofGfx.fillStyle(0x47301e, a).fillRect(rx, ry, 5, rh);
        this.autoRoofGfx.fillStyle(0x47301e, a).fillRect(rx + rw - 5, ry, 5, rh);
        this.autoRoofGfx.fillStyle(0x8c643e, 0.9 * a).fillRect(rx + 1, ry + 1, 2, rh - 2);
        this.autoRoofGfx.fillStyle(0x8c643e, 0.9 * a).fillRect(rx + rw - 3, ry + 1, 2, rh - 2);

        // Central horizontal timber ridge beam (สันหลังคา)
        this.autoRoofGfx.fillStyle(0x3a2617, a).fillRect(rx - 1, ridgeY - 3, rw + 2, 7);
        this.autoRoofGfx.fillStyle(0x9a7048, a).fillRect(rx + 1, ridgeY - 2, rw - 2, 3);
        this.autoRoofGfx.fillStyle(0xc49a6c, 0.85 * a).fillRect(rx + 2, ridgeY - 2, rw - 4, 1);

        // Front eaves wooden fascia trim
        this.autoRoofGfx.fillStyle(0x4a311f, a).fillRect(rx, ry + rh - 3, rw, 4);
        this.autoRoofGfx.fillStyle(0x87603b, 0.9 * a).fillRect(rx + 2, ry + rh - 2, rw - 4, 2);
      }
    }

    // Crops
    for (const [k, c] of Object.entries(S.crops)) {
      const grow = WBData.CROPS[c.kind]?.grow || 18;
      const stageIdx = Math.min(3, Math.floor((S.time - c.start) / (grow / 3)));
      const stage = ['sprout', 'young', 'developing', 'mature'][stageIdx];
      let sp = this.cropSprites.get(k);
      if (!sp) { sp = this.add.image((c.x + 0.5) * T, (c.y + 1) * T, 'farming').setOrigin(0.5, 1); this.cropSprites.set(k, sp); }
      sp.setFrame(c.kind + '_' + stage).setDepth((c.y + 0.8) * T).setVisible(visible(c.x, c.y));
    }
    for (const [k, sp] of this.cropSprites) if (!S.crops[k]) { sp.destroy(); this.cropSprites.delete(k); }

    // Monsters & HP Bars
    this.hpGfx.clear();
    S.enemies.forEach((e, i) => {
      const mdef = WBData.MONSTERS[e.kind] || WBData.MONSTERS.forest_slime;
      let sp = this.enemySprites[i];
      if (!sp) {
        sp = this.add.sprite(e.x * T, e.y * T, 'monsters', e.kind + '/idle/00').setOrigin(0.5, 0.9375).setScale(mdef.scale);
        this.enemySprites[i] = sp;
      }
      const vis = e.hp > 0 && visible(e.x, e.y);
      sp.setPosition(e.x * T, e.y * T).setDepth(e.y * T).setVisible(vis);
      if (vis) {
        const a = e.hit > 0 ? 'hurt' : dist(e, S.p) < 0.95 ? 'attack' : dist(e, S.p) < 6 ? 'move' : 'idle';
        sp.play(e.kind + '_' + a, true);
        sp.setTint(e.hit > 0 ? 0xff9b9b : 0xffffff);
        // Draw HP bar above damaged monsters or always above Boss
        if (e.hp < (e.maxHp || mdef.hp) || mdef.boss) {
          const bw = mdef.boss ? 36 : 22, bh = mdef.boss ? 5 : 3;
          const bx = Math.round(e.x * T - bw / 2);
          const by = Math.round(e.y * T - (mdef.boss ? 46 : 28));
          const ratio = clamp(e.hp / (e.maxHp || mdef.hp), 0, 1);
          this.hpGfx.fillStyle(0x161a20, 0.85).fillRect(bx - 1, by - 1, bw + 2, bh + 2);
          this.hpGfx.fillStyle(mdef.boss ? 0xf2b84b : 0xe46258, 1).fillRect(bx, by, Math.round(bw * ratio), bh);
        }
      }
    });

    // Hero
    const act = actionAnim && S.time < actionAnim.until ? actionAnim.kind : moving ? 'walk' : 'idle';
    this.hero.setPosition(S.p.x * T, S.p.y * T).setDepth(S.p.y * T).play(act + '_' + S.p.dir, true);
    if (paused) {
      this.hero.anims.pause();
      this.enemySprites.forEach(s => s.anims.pause());
    } else {
      this.hero.anims.resume();
      this.enemySprites.forEach(s => s.anims.resume());
    }

    // Tile cursor, Ghost Building Preview & Multi-Tile Blueprint Preview
    const t = target || facingTile();
    this.cursor.setPosition((t.x + 0.5) * T, (t.y + 0.5) * T);
    this.bpGfx.clear();
    if (demolishMode) {
      const hasAny = !!(S.build[key(t.x, t.y)] || S.floors?.[key(t.x, t.y)]);
      this.cursor.setStrokeStyle(2, hasAny ? 0xff6b57 : 0xffdf99);
      this.ghost.setVisible(false);
    } else if (blueprintKind && WBData.BLUEPRINTS[blueprintKind]) {
      this.ghost.setVisible(false);
      const check = canPlaceBlueprintAt(t, blueprintKind);
      const bp = WBData.BLUEPRINTS[blueprintKind];
      const col = check.ok ? 0x6bff8f : 0xff6666;
      for (const [dx, dy, fl, b] of bp.tiles) {
        const px = (t.x + dx) * T, py = (t.y + dy) * T;
        this.bpGfx.fillStyle(col, b ? 0.36 : 0.18).fillRect(px + 1, py + 1, T - 2, T - 2);
        this.bpGfx.lineStyle(1, col, 0.9).strokeRect(px + 1, py + 1, T - 2, T - 2);
      }
      this.cursor.setStrokeStyle(2, col);
    } else if ([3, 4, 5].includes(selected)) {
      const activeKind = selected === 3 ? buildKind : specs[selected][0];
      const check = canPlaceBuildingAt(t, activeKind);
      const bdef = WBData.BUILDINGS[activeKind];
      if (bdef) {
        this.ghost.setTexture('building', bdef.frame);
        this.ghost.setScale(bdef.scale || 1.0);
        this.ghost.setPosition((t.x + 0.5) * T, (t.y + 1) * T);
        this.ghost.setTint(check.ok ? 0x7dff9b : 0xff6b6b);
        this.ghost.setVisible(true);
        this.cursor.setStrokeStyle(2, check.ok ? 0x7dff9b : 0xff6b6b);
      }
    } else {
      this.ghost.setVisible(false);
      this.cursor.setStrokeStyle(1, 0xffdf99);
    }

    // Lighting & Weather overlay
    if (!paused) this.fx.update(dt);
    this.fx.setHour((8 + S.time / 15) % 24);
    this.fx.setWeather(S.weather === 'auto' ? ['clear', 'rain', 'clear', 'fog'][Math.floor(S.time / 90) % 4] : S.weather);
    this.fx.particles = S.particles;
    this.fx.indoorRects = indoorRects;
    this.fx.lights = [];
    for (const [k, b] of Object.entries(S.build)) {
      const bdef = WBData.BUILDINGS[b];
      if (bdef?.light) {
        const [x, y] = k.split(',').map(Number);
        let ly = (y + 0.6) * T - cam.y;
        let lr = bdef.light;
        if (b === 'window') {
          const floorSouth = !!S.floors?.[key(x, y + 1)];
          const floorNorth = !!S.floors?.[key(x, y - 1)];
          // Cast warm glow INSIDE the room (south for north-wall windows, north for south-wall windows)
          ly = (floorNorth && !floorSouth ? y - 0.15 : y + 1.15) * T - cam.y;
          lr = 44;
        }
        if (visible(x, y)) this.fx.lights.push({ x: (x + 0.5) * T - cam.x, y: ly, r: lr, type: b === 'campfire' ? 'campfire' : 'lantern' });
      }
    }
    const eq = getEquipStats();
    if (eq.light > 0) {
      this.fx.lights.push({ x: S.p.x * T - cam.x, y: S.p.y * T - cam.y - 16, r: eq.light, type: 'lantern' });
    }
    const ctx = this.overlay.context;
    ctx.clearRect(0, 0, SW, SH);
    ctx.drawImage(this.fx.render(), 0, 0);
    this.overlay.refresh();
  }
}

SW = Math.max(180, Math.round($('screen').clientWidth / Math.max(1, $('screen').clientHeight) * SH));
S = newState();
try {
  const stored = JSON.parse(localStorage.getItem(saveKey));
  if (validSave(stored)) S = WBStorage.migrate(stored);
} catch {}
recenter();
refresh();

game = new Phaser.Game({
  type: Phaser.CANVAS,
  parent: 'phaser-host',
  width: SW,
  height: SH,
  pixelArt: true,
  roundPixels: true,
  backgroundColor: '#667762',
  banner: false,
  scale: { mode: Phaser.Scale.NONE },
  scene: [Woodland]
});

setInterval(() => { if (phaserReady) persist(); }, 30000);
window.addEventListener('pagehide', () => persist());

window.wildboundDiagnostics = () => ({
  version: '0.2-alpha.2.1',
  phaser: Phaser.VERSION,
  ready: phaserReady,
  loadedPacks: Object.keys(packs).length + 2,
  items: catalog.length,
  paused,
  position: { x: S.p.x, y: S.p.y },
  weather: scene?.fx?.weather,
  questChapter: S.questChapter,
  saveValid: validSave(S)
});

new ResizeObserver(() => {
  if (!scene?.ready) return;
  const w = $('screen').clientWidth, h = $('screen').clientHeight;
  if (!w || !h) return;
  const next = Math.round(w / h * SH);
  if (next === SW || next < 140) return;
  SW = next;
  game.scale.resize(SW, SH);
  scene.overlay.setSize(SW, SH);
  scene.hurtFlash.setSize(SW, SH);
  scene.fx = new WildboundFX.WoodlandFX(scene.textures.get('weather').getSourceImage(), SW, SH);
  recenter();
}).observe($('screen'));
