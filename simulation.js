'use strict';
// Core world simulation, physics, combat, farming, and input handling (Phaser renders visuals).
const C = document.getElementById('game');
let SW = 768, SH = 432;
const W = 128, T = 32;
const SPAWN_X = 64.5, SPAWN_Y = 64.5;
const SAFE_RADIUS = 10.5;

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const key = (x, y) => x + ',' + y;
const $ = id => document.getElementById(id);

const specs = [
  ['axe', '🪓', 'ขวาน', 'ตัดไม้'],
  ['pick', '⛏', 'อีเต้อ', 'ขุดหิน'],
  ['sword', '⚔', 'ดาบ', 'ล่ามอน'],
  ['floor', '▧', 'พื้นไม้', 'ไม้ 1'],
  ['wall', '▥', 'ผนัง', 'ไม้ 3'],
  ['door', '▯', 'ประตู', 'ไม้ 2'],
  ['hoe', '🌱', 'ปลูกผัก', 'เมล็ด 1'],
  ['harvest', '🥕', 'เก็บผัก', 'เมื่อโต']
];

let joystick = { x: 0, y: 0 };
let moving = false;
let activeCanvas = C;
let S, selected = 0;
let cam = { x: 0, y: 0 };
let keys = {}, touch = {};
let target = null;
let last = performance.now();
let toastUntil = 0;
let dirty = true;
let flash = 0;
let walkClock = 0;
let saveKey = WBStorage.SAVE_KEY;
let fxEvents = [];
let detectedRooms = [];
let roomsDirty = true;
const WALL_LIKE = new Set(['wall', 'stonewall', 'door', 'window']);

function recomputeRooms() {
  roomsDirty = false;
  const oldAlphas = new Map(detectedRooms.map(r => [r.sig, r.alpha]));
  detectedRooms = [];
  const floors = S?.floors || {};
  const visited = new Set();

  for (const k of Object.keys(floors)) {
    if (visited.has(k)) continue;
    const queue = [k];
    visited.add(k);
    const tiles = new Set();
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let perimeterEdges = 0, walledEdges = 0;
    const amenities = new Set();

    while (queue.length) {
      const cur = queue.shift();
      tiles.add(cur);
      const [x, y] = cur.split(',').map(Number);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      const bHere = S.build[cur];
      if (bHere) amenities.add(bHere);

      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nk = key(x + dx, y + dy);
        if (floors[nk]) {
          if (!visited.has(nk)) { visited.add(nk); queue.push(nk); }
        } else {
          perimeterEdges++;
          if (WALL_LIKE.has(bHere) || WALL_LIKE.has(S.build[nk])) walledEdges++;
        }
      }
    }

    const wallTiles = [...tiles].filter(tk => WALL_LIKE.has(S.build[tk]));
    const wallCount = wallTiles.length;
    const enclosed = tiles.size >= 4 && wallCount >= 4 && (perimeterEdges === 0 || walledEdges / perimeterEdges >= 0.65);

    if (enclosed) {
      let wMinX = Infinity, wMaxX = -Infinity, wMinY = Infinity, wMaxY = -Infinity;
      for (const wt of wallTiles) {
        const [wx, wy] = wt.split(',').map(Number);
        if (wx < wMinX) wMinX = wx;
        if (wx > wMaxX) wMaxX = wx;
        if (wy < wMinY) wMinY = wy;
        if (wy > wMaxY) wMaxY = wy;
      }
      let comfort = 1;
      if (amenities.has('bed')) comfort++;
      if (amenities.has('campfire') || amenities.has('furnace')) comfort++;
      if (amenities.has('table') || amenities.has('chair')) comfort++;
      if (amenities.has('chest') || amenities.has('workbench') || amenities.has('window')) comfort++;
      comfort = Math.min(5, comfort);
      const sig = `${wMinX},${wMinY},${wMaxX},${wMaxY}`;
      detectedRooms.push({
        sig, tiles,
        minX: wMinX, maxX: wMaxX, minY: wMinY, maxY: wMaxY,
        enclosed: true, comfort,
        alpha: oldAlphas.has(sig) ? oldAlphas.get(sig) : 0.96
      });
    }
  }
}

function getPlayerRoom() {
  if (roomsDirty) recomputeRooms();
  const pk = key(Math.floor(S.p.x), Math.floor(S.p.y));
  for (const r of detectedRooms) {
    if (r.tiles.has(pk)) return r;
  }
  return null;
}

function isWellRested() {
  return (S.restedUntil || 0) > S.time;
}

function emitFx(kind, x, y, text = '', color = '#fff6d6') {
  fxEvents.push({ kind, x, y, text, color });
}

function playSfx(name) {
  if (window.WBAudio) WBAudio.play(name);
}

function rand(x, y, s = 0) {
  let n = Math.imul(x + 77, 374761393) + Math.imul(y + 117, 668265263) + Math.imul(s + 8, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function water(x, y) {
  return ((x - 85) ** 2 / 130 + (y - 48) ** 2 / 85 < 1)
    || ((x - 35) ** 2 / 90 + (y - 87) ** 2 / 145 < 1)
    || (y > 12 && y < 115 && Math.abs(x - (103 + Math.sin(y * 0.082) * 6)) < 2.4);
}

function path(x, y) {
  return Math.abs(y - (67 + Math.sin(x * 0.12) * 2)) < 1.1 && x > 44 && x < 87;
}

function newState() {
  const s = {
    version: 4,
    stamina: 100,
    equipment: { weapon: null, armor: null, magic: null },
    crafted: {},
    chest: {},
    cropsInv: { carrot: 2, tomato: 0, cabbage: 0, wheat: 0, pumpkin: 0, strawberry: 0 },
    questChapter: 0,
    rewarded: false,
    weather: 'auto',
    particles: true,
    sound: true,
    haptics: true,
    seed: Math.floor(Math.random() * 100000),
    time: 0,
    p: { x: SPAWN_X, y: SPAWN_Y, dir: 'down', hp: 100, food: 100 },
    inv: { wood: 0, stone: 0, seed: 5, crop: 2, gel: 0 },
    objects: {},
    floors: {},
    roofs: {},
    build: {},
    crops: {},
    enemies: [],
    stats: { wood: 0, stone: 0, build: 0, plant: 0, harvest: 0, kill: 0, craft: 0, bossKill: 0 },
    kills: 0
  };

  for (let y = 1; y < W - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const d = Math.hypot(x - 64, y - 64);
      const r = rand(x, y, s.seed);
      if (d < 4 || water(x, y) || path(x, y)) continue;
      if (r < 0.10) s.objects[key(x, y)] = { x, y, type: 'tree', hp: 2 };
      else if (r < 0.145) s.objects[key(x, y)] = { x, y, type: 'rock', hp: 2 };
    }
  }
  for (const [x, y, t] of [[61, 64, 'tree'], [63, 61, 'tree'], [66, 63, 'rock'], [67, 65, 'rock'], [60, 66, 'tree']]) {
    s.objects[key(x, y)] = { x, y, type: t, hp: 2 };
  }

  // Spawn monsters outside Safe Zone (radius >= 13) so new players aren't ambushed immediately.
  const kinds = ['forest_slime', 'wild_boar', 'dire_wolf', 'cave_bat', 'mushroom_spirit', 'ancient_golem'];
  for (let i = 0; i < 30; i++) {
    const kind = kinds[i % kinds.length];
    const mdef = WBData.MONSTERS[kind];
    const a = i * 2.4;
    const baseR = mdef.boss ? 22 + (i % 3) * 5 : 13 + (i % 5) * 4;
    let x = SPAWN_X + Math.cos(a) * baseR;
    let y = SPAWN_Y + Math.sin(a) * baseR;
    for (let j = 0; j < 15 && (water(Math.floor(x), Math.floor(y)) || s.objects[key(Math.floor(x), Math.floor(y))]); j++) {
      x = clamp(x + 1, 2, W - 3);
      y = clamp(y + 0.5, 2, W - 3);
    }
    s.enemies.push({
      x, y, kind,
      hp: mdef.hp,
      maxHp: mdef.hp,
      phase: i * 2,
      hit: 0,
      dead: 0
    });
  }
  return s;
}

function syncCropTotal() {
  if (!S.cropsInv) return;
  S.inv.crop = Object.values(S.cropsInv).reduce((a, b) => a + (b || 0), 0);
}

function getEquipStats() {
  const w = S.equipment.weapon ? (WBData.ITEM_STATS[S.equipment.weapon.id] || {}) : {};
  const a = S.equipment.armor ? (WBData.ITEM_STATS[S.equipment.armor.id] || {}) : {};
  const m = S.equipment.magic ? (WBData.ITEM_STATS[S.equipment.magic.id] || {}) : {};
  const rested = isWellRested();
  const restBonusAtk = rested && (S.restedLevel || 0) >= 4 ? 1 : 0;
  return {
    atk: (w.atk || 1) + (m.atkBonus || 0) + restBonusAtk,
    range: w.range || 2.05,
    crit: Math.min(0.65, (w.crit || 0.05) + (m.critBonus || 0)),
    gather: w.gather || 1,
    def: Math.min(0.75, a.def || 0),
    speed: (a.speed || 1) * (rested ? 1.12 : 1),
    hpRegen: m.hpRegen || 0,
    staRegen: (m.staRegen || 1) * (rested ? 1.25 : 1),
    light: Math.max(w.light || 0, m.light || 0)
  };
}

function blocked(x, y, isEnemy = false) {
  const tx = Math.floor(x), ty = Math.floor(y), k = key(tx, ty);
  if (tx < 1 || ty < 1 || tx >= W - 1 || ty >= W - 1 || water(tx, ty) || !!S.objects[k]) return true;
  const b = S.build[k];
  if (!b) return false;
  const def = WBData.BUILDINGS[b];
  if (!def) return false;
  if (!isEnemy && (b === 'wall' || b === 'stonewall')) {
    // Allow player to walk on the open wooden floor inside vertical-only outer side walls!
    const hasU = WALL_LIKE.has(S.build[key(tx, ty - 1)]);
    const hasD = WALL_LIKE.has(S.build[key(tx, ty + 1)]);
    const hasL = WALL_LIKE.has(S.build[key(tx - 1, ty)]);
    const hasR = WALL_LIKE.has(S.build[key(tx + 1, ty)]);
    if ((hasU || hasD) && !hasL && !hasR) {
      const floorR = !!S.floors?.[key(tx + 1, ty)];
      const floorL = !!S.floors?.[key(tx - 1, ty)];
      const fx = x - tx;
      if (floorR && !floorL) return fx < 0.36;
      if (floorL && !floorR) return fx > 0.64;
    }
  }
  return isEnemy ? !def.enemyPass : !def.walkable;
}

function canMove(x, y, isEnemy = false) {
  return !blocked(x - 0.21, y - 0.21, isEnemy)
    && !blocked(x + 0.21, y - 0.21, isEnemy)
    && !blocked(x - 0.21, y + 0.21, isEnemy)
    && !blocked(x + 0.21, y + 0.21, isEnemy);
}

function moveEntity(e, dx, dy, isEnemy = false) {
  if (canMove(e.x + dx, e.y, isEnemy)) e.x += dx;
  if (canMove(e.x, e.y + dy, isEnemy)) e.y += dy;
}

function msg(t) {
  const el = $('toast');
  el.textContent = t;
  el.classList.remove('idle');
  toastUntil = performance.now() + 2800;
}

function select(i) {
  selected = i;
  target = null;
  dirty = true;
  msg(specs[i][2] + ' — ' + specs[i][3]);
}

function setDir(dx, dy) {
  S.p.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
}

function facingTile() {
  const p = S.p;
  const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[p.dir];
  return { x: Math.floor(p.x) + d[0], y: Math.floor(p.y) + d[1] };
}

function nearest(list, max = 2.0) {
  const p = S.p;
  let b = null, dd = max;
  for (const o of list) {
    const v = dist(p, { x: o.x + (o.type ? 0.5 : 0), y: o.y + (o.type ? 0.5 : 0) });
    if (v < dd) { b = o; dd = v; }
  }
  return b;
}

function isSheltered() {
  if (getPlayerRoom()) return true;
  const px = Math.floor(S.p.x), py = Math.floor(S.p.y);
  if (!S.floors?.[key(px, py)]) return false;
  let walls = 0;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const b = S.build[key(px + dx, py + dy)];
      if (b && ['wall', 'stonewall', 'door', 'window', 'roof', 'cottage'].includes(b)) walls++;
    }
  }
  return walls >= 3;
}

function isNight() {
  const h = (8 + S.time / 15) % 24;
  return h >= 19 || h < 6;
}

function nearCampfire(x, y) {
  for (const [k, b] of Object.entries(S.build)) {
    if (b !== 'campfire') continue;
    const [bx, by] = k.split(',').map(Number);
    const r = WBData.BUILDINGS.campfire.repel || 5.5;
    if (Math.hypot(x - (bx + 0.5), y - (by + 0.5)) < r) return { x: bx + 0.5, y: by + 0.5 };
  }
  return null;
}

function action(tile = null) {
  const p = S.p;
  const m = specs[selected][0];
  const t = tile || facingTile();
  const k = key(t.x, t.y);
  let o = S.objects[k];
  const eq = getEquipStats();

  if (paused) return;
  if (S.time < (S.nextAction || 0)) return;
  if (S.stamina < 6) { msg('พักฟื้นพลังงานก่อน'); return; }

  const maxReach = m === 'sword' ? Math.max(2.2, eq.range + 0.2) : 2.2;
  if (dist(p, { x: t.x + 0.5, y: t.y + 0.5 }) > maxReach && m !== 'sword') {
    msg('เข้าใกล้เป้าหมายก่อน');
    return;
  }

  flash = 0.17;
  S.nextAction = S.time + 0.28;
  S.stamina = Math.max(0, S.stamina - 6);
  actionAnim = {
    kind: m === 'axe' ? 'chop' : m === 'pick' ? 'mine' : m === 'sword' ? 'attack' : 'plant',
    until: S.time + 0.45
  };

  if (m === 'axe' || m === 'pick') {
    const type = m === 'axe' ? 'tree' : 'rock';
    if (!o || o.type !== type) {
      o = !tile ? nearest(Object.values(S.objects).filter(q => q.type === type), 2.15) : null;
    }
    if (!o) {
      msg(m === 'axe' ? 'ไม่มีต้นไม้ใกล้ ๆ' : 'ไม่มีก้อนหินใกล้ ๆ');
      return;
    }
    playSfx(m === 'axe' ? 'chop' : 'mine');
    o.hp -= eq.gather;
    emitFx('hit', o.x + 0.5, o.y + 0.4, '', '#f5d996');
    if (o.hp <= 0) {
      delete S.objects[key(o.x, o.y)];
      const n = m === 'axe' ? 4 : 3;
      const kind = m === 'axe' ? 'wood' : 'stone';
      S.inv[kind] += n;
      S.stats[kind] += n;
      let extra = '';
      if (m === 'axe' && rand(o.x, o.y, S.seed) < 0.45) { S.inv.seed++; extra = ' +1 เมล็ด'; }
      emitFx('text', o.x + 0.5, o.y + 0.3, (m === 'axe' ? `+${n} ไม้` : `+${n} หิน`) + extra, '#ffe599');
      msg(m === 'axe' ? `ได้รับไม้ +${n}${extra}` : `ได้รับหิน +${n}`);
    } else {
      emitFx('text', o.x + 0.5, o.y + 0.3, m === 'axe' ? 'สับ!' : 'แกร๊ง!', '#e8e0c8');
      msg(m === 'axe' ? 'ตัดอีกครั้ง!' : 'ขุดอีกครั้ง!');
    }
  } else if (m === 'sword') {
    const e = nearest(S.enemies.filter(q => q.hp > 0), eq.range);
    if (!e) {
      playSfx('sword');
      msg('ไม่มีมอนสเตอร์ในระยะโจมตี');
      return;
    }
    const mdef = WBData.MONSTERS[e.kind] || WBData.MONSTERS.forest_slime;
    const isCrit = Math.random() < eq.crit;
    const dmg = Math.round(eq.atk * (isCrit ? 1.6 : 1));
    e.hp -= dmg;
    e.hit = 0.28;
    playSfx(isCrit ? 'crit' : 'hit');
    emitFx('text', e.x, e.y - 0.5, isCrit ? `CRIT -${dmg}!` : `-${dmg}`, isCrit ? '#ffdf6b' : '#ff9980');
    if (isCrit) emitFx('shake', e.x, e.y, '', '');

    if (e.hp <= 0) {
      e.dead = S.time;
      S.stats.kill++;
      S.kills++;
      if (mdef.boss) S.stats.bossKill = (S.stats.bossKill || 0) + 1;
      const drop = mdef.drop;
      if (drop.inv) S.inv[drop.inv] = (S.inv[drop.inv] || 0) + (drop.invN || drop.n || 1);
      if (drop.crafted) S.crafted[drop.crafted] = (S.crafted[drop.crafted] || 0) + (drop.n || 1);
      if (S.kills % 2 === 0) S.inv.seed++;
      emitFx('text', e.x, e.y - 0.9, `+${drop.label}`, '#9ef5a8');
      msg(`กำจัด ${mdef.name}! ได้ ${drop.label}`);
    } else {
      const dx = e.x - p.x, dy = e.y - p.y, l = Math.hypot(dx, dy) || 1;
      moveEntity(e, dx / l * (mdef.boss ? 0.18 : 0.45), dy / l * (mdef.boss ? 0.18 : 0.45), true);
      msg(`โจมตี ${mdef.name} (-${dmg})`);
    }
  } else if (['floor', 'wall', 'door'].includes(m)) {
    const bdef = WBData.BUILDINGS[m];
    const cost = bdef.cost;
    if (t.x < 1 || t.y < 1 || t.x >= W - 1 || t.y >= W - 1 || water(t.x, t.y) || o || S.crops[k]
      || ((m === 'wall' || m === 'door') && Math.floor(p.x) === t.x && Math.floor(p.y) === t.y)) {
      msg('สร้างตรงนี้ไม่ได้');
      return;
    }
    if (S.build[k] === m || (S.build[k] && S.build[k] !== 'floor' && m === 'floor')) {
      msg('มีสิ่งก่อสร้างอยู่แล้ว');
      return;
    }
    if (S.enemies.some(e => e.hp > 0 && Math.floor(e.x) === t.x && Math.floor(e.y) === t.y)) {
      msg('มีมอนสเตอร์อยู่ตรงนี้');
      return;
    }
    if (S.inv.wood < cost) {
      msg('ไม้ไม่พอ ต้องใช้ ' + cost + ' ไม้');
      return;
    }
    S.inv.wood -= cost;
    S.build[k] = m;
    S.stats.build++;
    playSfx('build');
    emitFx('text', t.x + 0.5, t.y + 0.2, `สร้าง${bdef.name}`, '#f4d996');
    msg('สร้าง' + bdef.name + 'สำเร็จ');
  } else if (m === 'hoe') {
    if (o || water(t.x, t.y) || S.build[k] || S.crops[k] || t.x < 1 || t.y < 1 || t.x >= W - 1 || t.y >= W - 1) {
      msg('เลือกพื้นหญ้าว่าง ๆ');
      return;
    }
    if (!S.inv.seed) {
      msg('เมล็ดหมด: ตัดต้นไม้หรือล่ามอนเพิ่ม');
      return;
    }
    const cdef = WBData.CROPS[cropKind] || WBData.CROPS.carrot;
    S.inv.seed--;
    S.crops[k] = { x: t.x, y: t.y, start: S.time, kind: cropKind };
    S.stats.plant++;
    playSfx('plant');
    emitFx('text', t.x + 0.5, t.y + 0.2, `ปลูก${cdef.name}`, '#b7ef9c');
    msg(`ปลูก${cdef.name}แล้ว! โตใน ${cdef.grow} วินาที`);
  } else if (m === 'harvest') {
    let c = S.crops[k];
    if (!c && !tile) c = nearest(Object.values(S.crops).map(q => ({ ...q, type: 'crop' })), 2.15);
    if (!c) { msg('ไม่มีผักใกล้ ๆ'); return; }
    const cdef = WBData.CROPS[c.kind] || WBData.CROPS.carrot;
    const remain = cdef.grow - (S.time - c.start);
    if (remain > 0) {
      msg(`${cdef.name}ยังไม่โต รออีก ${Math.ceil(remain)} วินาที`);
      return;
    }
    delete S.crops[key(c.x, c.y)];
    S.cropsInv[c.kind] = (S.cropsInv[c.kind] || 0) + 2;
    syncCropTotal();
    S.inv.seed++;
    S.stats.harvest++;
    playSfx('harvest');
    emitFx('text', c.x + 0.5, c.y + 0.2, `+2 ${cdef.name}`, '#a7f58c');
    msg(`เก็บ${cdef.name} +2 และเมล็ด +1`);
  }
  dirty = true;
}

function eat() {
  syncCropTotal();
  if (!S.inv.crop) { msg('ไม่มีผักให้กิน'); return; }
  if (S.p.food >= 100 && S.p.hp >= 100) { msg('พลังเต็มแล้ว'); return; }
  // Pick the best available crop from cropsInv
  const avail = Object.entries(S.cropsInv || {}).filter(([, n]) => n > 0);
  let kind = 'carrot';
  if (avail.length) {
    avail.sort((a, b) => (WBData.CROPS[b[0]]?.hp || 10) - (WBData.CROPS[a[0]]?.hp || 10));
    kind = avail[0][0];
    S.cropsInv[kind]--;
    syncCropTotal();
  } else {
    S.inv.crop--;
  }
  const cdef = WBData.CROPS[kind] || WBData.CROPS.carrot;
  S.p.food = clamp(S.p.food + cdef.food, 0, 100);
  S.p.hp = clamp(S.p.hp + cdef.hp, 0, 100);
  playSfx('eat');
  emitFx('text', S.p.x, S.p.y - 0.6, `+${cdef.hp} HP · +${cdef.food} FOOD`, '#9cf5a5');
  dirty = true;
  msg(`กิน${cdef.name} +${cdef.food} FOOD / +${cdef.hp} HP`);
}

function save() { persist(true); }
function load() { restore(); }

function die() {
  S.p.x = SPAWN_X;
  S.p.y = SPAWN_Y;
  S.p.hp = 100;
  S.p.food = 75;
  target = null;
  for (const e of S.enemies) {
    if (e.hp > 0 && dist(e, S.p) < SAFE_RADIUS) {
      const a = Math.atan2(e.y - SPAWN_Y, e.x - SPAWN_X) || 0;
      e.x = clamp(SPAWN_X + Math.cos(a) * 14, 2, W - 3);
      e.y = clamp(SPAWN_Y + Math.sin(a) * 14, 2, W - 3);
    }
  }
  playSfx('hurt');
  msg('หมดแรง! กลับมาที่จุดเริ่มต้น (เก็บของไว้ครบ)');
  dirty = true;
}

function update(dt) {
  if (paused || document.hidden) return;
  const eq = getEquipStats();
  const sheltered = isSheltered();
  S.stamina = clamp(S.stamina + dt * 10 * eq.staRegen * (sheltered ? 1.5 : 1), 0, 100);
  const regen = eq.hpRegen + (sheltered ? 1.4 : 0);
  if (regen > 0 && S.p.hp < 100 && S.p.food > 10) {
    S.p.hp = clamp(S.p.hp + dt * regen, 0, 100);
  }

  const p = S.p;
  S.time += dt;
  flash = Math.max(0, flash - dt);

  const dx = (keys.d || keys.arrowright || touch.right ? 1 : 0) - (keys.a || keys.arrowleft || touch.left ? 1 : 0) + joystick.x;
  const dy = (keys.s || keys.arrowdown || touch.down ? 1 : 0) - (keys.w || keys.arrowup || touch.up ? 1 : 0) + joystick.y;
  moving = !!(dx || dy || target);

  if (dx || dy) {
    target = null;
    setDir(dx, dy);
    const l = Math.max(1, Math.hypot(dx, dy));
    moveEntity(p, dx / l * 4.3 * eq.speed * dt, dy / l * 4.3 * eq.speed * dt, false);
    walkClock += dt * 12;
  } else if (target) {
    const t = target, tx = t.x + 0.5, ty = t.y + 0.5;
    const d = Math.hypot(tx - p.x, ty - p.y);
    const stop = t.act ? 1.15 : 0.12;
    if (d <= stop) {
      if (t.act) { setDir(tx - p.x, ty - p.y); action(t); }
      target = null;
    } else {
      const ox = p.x, oy = p.y;
      setDir(tx - p.x, ty - p.y);
      moveEntity(p, (tx - p.x) / d * Math.min(3.8 * eq.speed * dt, d), (ty - p.y) / d * Math.min(3.8 * eq.speed * dt, d), false);
      walkClock += dt * 12;
      if (Math.hypot(p.x - ox, p.y - oy) < 0.001) {
        t.stuck = (t.stuck || 0) + dt;
        if (t.stuck > 0.5) { target = null; msg('ทางถูกขวาง ลองเดินอ้อม'); }
      } else {
        t.stuck = 0;
      }
    }
  }

  p.food = clamp(p.food - dt * (sheltered ? 0.07 : 0.18), 0, 100);
  if (p.food <= 0) p.hp -= dt * 2;

  const night = isNight();
  const inSpawnSafe = !night && Math.hypot(p.x - SPAWN_X, p.y - SPAWN_Y) < SAFE_RADIUS - 2;

  for (const e of S.enemies) {
    const mdef = WBData.MONSTERS[e.kind] || WBData.MONSTERS.forest_slime;
    if (e.hp <= 0) {
      const respawnTime = mdef.boss ? 180 : 75;
      if (S.time - e.dead > respawnTime && dist(e, p) > 10) {
        e.hp = mdef.hp;
        e.maxHp = mdef.hp;
      } else {
        continue;
      }
    }
    e.hit = Math.max(0, e.hit - dt);

    // Campfire repels normal monsters
    const fire = !mdef.boss ? nearCampfire(e.x, e.y) : null;
    if (fire) {
      const fx = e.x - fire.x, fy = e.y - fire.y, fl = Math.hypot(fx, fy) || 1;
      moveEntity(e, fx / fl * 1.4 * dt, fy / fl * 1.4 * dt, true);
      continue;
    }

    const d = dist(p, e);
    const aggroR = mdef.aggro + (night ? 1.4 : 0);
    if (!inSpawnSafe && d < aggroR) {
      if (d > 0.72) {
        const sp = night ? mdef.nightSpeed : mdef.speed;
        moveEntity(e, (p.x - e.x) / d * sp * dt, (p.y - e.y) / d * sp * dt, true);
      } else if (!e.attack || S.time - e.attack > mdef.cd) {
        const raw = mdef.dmg * (night ? 1.25 : 1);
        const taken = Math.max(1, Math.round(raw * (1 - eq.def)));
        p.hp -= taken;
        e.attack = S.time;
        flash = 0.22;
        playSfx('hurt');
        emitFx('hurt', p.x, p.y - 0.5, `-${taken} HP`, '#ff6b6b');
        msg(`${mdef.name} โจมตี! (-${taken} HP)`);
      }
    } else {
      const wx = Math.cos(S.time * 0.37 + e.phase) * dt * 0.27;
      const wy = Math.sin(S.time * 0.41 + e.phase) * dt * 0.27;
      // Keep wandering monsters out of inner spawn safe zone during daytime
      if (night || Math.hypot(e.x + wx - SPAWN_X, e.y + wy - SPAWN_Y) > SAFE_RADIUS) {
        moveEntity(e, wx, wy, true);
      }
    }
  }

  if (p.hp <= 0) die();
  if (S.time % 0.25 < dt) dirty = true;

  const a = 1 - Math.exp(-dt * 10);
  cam.x += (clamp(p.x * T - SW / 2, 0, W * T - SW) - cam.x) * a;
  cam.y += (clamp(p.y * T - SH / 2, 0, W * T - SH) - cam.y) * a;
}

function mini() {
  const m = $('mini'), q = m.getContext('2d');
  q.fillStyle = '#698e50';
  q.fillRect(0, 0, 96, 96);
  for (let y = 0; y < W; y += 2) {
    for (let x = 0; x < W; x += 2) {
      if (water(x, y)) { q.fillStyle = '#528ea0'; q.fillRect(x / W * 96, y / W * 96, 2, 2); }
      else if (path(x, y)) { q.fillStyle = '#bea674'; q.fillRect(x / W * 96, y / W * 96, 2, 2); }
    }
  }
  q.fillStyle = '#c9a972';
  for (const k of Object.keys(S.floors || {})) {
    const [x, y] = k.split(',').map(Number);
    q.fillRect(x / W * 96, y / W * 96, 2, 2);
  }
  q.fillStyle = '#f2d69a';
  for (const k of Object.keys(S.build)) {
    const [x, y] = k.split(',').map(Number);
    q.fillRect(x / W * 96, y / W * 96, 2, 2);
  }
  // Show Ancient Golem boss marker on minimap in red
  q.fillStyle = '#ff5a52';
  for (const e of S.enemies) {
    if (e.hp > 0 && WBData.MONSTERS[e.kind]?.boss) {
      q.fillRect(e.x / W * 96 - 1, e.y / W * 96 - 1, 3, 3);
    }
  }
  q.fillStyle = '#fff';
  q.fillRect(S.p.x / W * 96 - 1, S.p.y / W * 96 - 1, 3, 3);
}

function currentQuest() {
  const idx = clamp(S.questChapter || 0, 0, WBData.QUEST_CHAPTERS.length - 1);
  return { idx, ch: WBData.QUEST_CHAPTERS[idx], allDone: (S.questChapter || 0) >= WBData.QUEST_CHAPTERS.length };
}

function refresh() {
  mini();
  syncCropTotal();
  const p = S.p;
  $('hp').textContent = Math.ceil(p.hp);
  $('food').textContent = Math.ceil(p.food);
  $('hpbar').style.width = clamp(p.hp, 0, 100) + '%';
  $('foodbar').style.width = clamp(p.food, 0, 100) + '%';
  const hr = (8 + S.time / 15) % 24;
  $('day').textContent = (isNight() ? '☾' : '☀') + ' DAY ' + (Math.floor((8 + S.time / 15) / 24) + 1)
    + ' · ' + String(Math.floor(hr)).padStart(2, '0') + ':' + String(Math.floor(hr % 1 * 60)).padStart(2, '0');
  document.querySelectorAll('#tools button').forEach((b, i) => {
    b.classList.toggle('selected', i === selected);
    b.setAttribute('aria-pressed', i === selected);
  });
  const qinfo = currentQuest();
  if (qinfo.allDone) {
    $('quest').innerHTML = '<b>🏆 พิชิตครบทุกบทแล้ว!</b> — สำรวจป่าและสร้างอาณาจักรต่อได้เลย';
  } else {
    const tasks = qinfo.ch.tasks(S);
    const doneCount = tasks.filter(q => q[1]).length;
    $('quest').innerHTML = `<b>${qinfo.ch.title} · ${doneCount}/${tasks.length}</b>　`
      + tasks.map(([n, ok]) => (ok ? '✓ ' : '□ ') + n).join('　')
      + (doneCount === tasks.length ? '　🎁 เปิดแท็บภารกิจเพื่อรับรางวัล!' : '');
  }
  dirty = false;
}

function frame(dt, now) {
  update(dt);
  if (dirty) refresh();
  if (toastUntil && now > toastUntil) {
    $('toast').classList.add('idle');
    toastUntil = 0;
  }
}

$('tools').innerHTML = specs.map((s, i) => `<button data-tool="${i}"><b>${s[1]}</b>${i + 1} ${s[2]}<span>${s[3]}</span></button>`).join('');
document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => select(+b.dataset.tool));
document.querySelectorAll('[data-dir]').forEach(b => {
  const d = b.dataset.dir;
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); touch[d] = true; });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => touch[d] = false);
});

window.addEventListener('keydown', e => {
  if (paused) return;
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'w', 'a', 's', 'd', 'e', 'f'].includes(k) || /^[1-8]$/.test(k)) {
    e.preventDefault();
    keys[k] = true;
    if (!e.repeat) {
      if (k === 'e' || k === ' ') { target = null; if (typeof interact === 'function') interact(); else action(); }
      else if (k === 'f') eat();
      else if (/^[1-8]$/.test(k)) select(+k - 1);
    }
  }
});
window.addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
window.addEventListener('blur', () => { keys = {}; touch = {}; });

function tap(e) {
  if (paused) return;
  e.preventDefault();
  const r = activeCanvas.getBoundingClientRect();
  const x = Math.floor(((e.clientX - r.left) / r.width * SW + cam.x) / T);
  const y = Math.floor(((e.clientY - r.top) / r.height * SH + cam.y) / T);
  const k = key(x, y);
  if (x < 1 || y < 1 || x >= W - 1 || y >= W - 1) return;

  // Build / Blueprint / Demolish mode tap-to-place within generous mobile reach (3.6 tiles)
  const isBuildActive = (typeof demolishMode !== 'undefined' && demolishMode)
    || (typeof blueprintKind !== 'undefined' && !!blueprintKind)
    || [3, 4, 5].includes(selected);
  if (isBuildActive) {
    target = { x, y, act: true };
    if (dist(S.p, { x: x + 0.5, y: y + 0.5 }) <= 3.6) {
      setDir(x + 0.5 - S.p.x, y + 0.5 - S.p.y);
      action(target);
      target = null;
    }
    return;
  }

  const o = S.objects[k];
  const enemy = S.enemies.some(q => q.hp > 0 && Math.hypot(q.x - (x + 0.5), q.y - (y + 0.5)) < 1.15);
  const crop = S.crops[k];
  const cdef = crop ? (WBData.CROPS[crop.kind] || WBData.CROPS.carrot) : null;
  const mature = crop && (S.time - crop.start >= cdef.grow);

  if (enemy && selected !== 2) { selected = 2; dirty = true; }
  else if (o?.type === 'tree' && selected !== 0) { selected = 0; dirty = true; }
  else if (o?.type === 'rock' && selected !== 1) { selected = 1; dirty = true; }
  else if (mature && selected !== 7) { selected = 7; dirty = true; }

  const m = specs[selected][0];
  const act = (m === 'axe' && o?.type === 'tree')
    || (m === 'pick' && o?.type === 'rock')
    || (m === 'sword' && enemy)
    || ['floor', 'wall', 'door', 'hoe'].includes(m)
    || (m === 'harvest' && !!crop);

  target = { x, y, act };
  if (act && dist(S.p, { x: x + 0.5, y: y + 0.5 }) < 1.9) {
    setDir(x + 0.5 - S.p.x, y + 0.5 - S.p.y);
    action(target);
    target = null;
  }
}
C.addEventListener('pointerdown', tap);

$('act').onclick = () => { target = null; action(); };
$('eat').onclick = eat;
$('save').onclick = save;
$('load').onclick = load;
$('reset').onclick = () => {
  if (confirm('เริ่มเกมใหม่? ข้อมูลเดิมจะถูกแทนที่เมื่อบันทึกอัตโนมัติ')) {
    S = newState();
    recenter();
    target = null;
    selected = 0;
    dirty = true;
    syncWorld = true;
    msg('เริ่มการผจญภัยใหม่!');
  }
};

const joy = $('joy'), knob = $('knob');
let jid = null;
function joyMove(e) {
  const r = joy.getBoundingClientRect();
  const dx = e.clientX - r.left - r.width / 2;
  const dy = e.clientY - r.top - r.height / 2;
  const L = Math.hypot(dx, dy);
  const R = r.width * 0.34;
  const s = Math.min(1, L / R);
  joystick.x = L > 4 ? dx / L * s : 0;
  joystick.y = L > 4 ? dy / L * s : 0;
  knob.style.transform = `translate(${joystick.x * R}px,${joystick.y * R}px)`;
}
function releaseJoy() {
  jid = null;
  joystick = { x: 0, y: 0 };
  knob.style.transform = '';
  joy.classList.remove('active');
}
joy.addEventListener('pointerdown', e => {
  if (jid !== null) return;
  e.preventDefault();
  jid = e.pointerId;
  joy.setPointerCapture(jid);
  joy.classList.add('active');
  joyMove(e);
});
joy.addEventListener('pointermove', e => { if (e.pointerId === jid) joyMove(e); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  joy.addEventListener(n, e => { if (e.pointerId === jid) releaseJoy(); });
}
window.addEventListener('blur', releaseJoy);

$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    else msg('เบราว์เซอร์นี้ไม่รองรับเต็มจอ');
  } catch {
    msg('เปิดเต็มจอไม่ได้ ลองหมุนมือถือแนวนอน');
  }
};

function recenter() {
  cam.x = clamp(S.p.x * T - SW / 2, 0, W * T - SW);
  cam.y = clamp(S.p.y * T - SH / 2, 0, W * T - SH);
}
