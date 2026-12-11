'use strict';
// Save validation, v3->v4 migration, and Base64 Export/Import utilities.
window.WBStorage = (() => {
  const SAVE_KEY = 'wildbound-v02-alpha2';

  function migrate(s) {
    if (!s || typeof s !== 'object') return null;
    if (s.version !== 3 && s.version !== 4) return null;
    const out = { ...s, version: 4 };
    out.floors = out.floors && typeof out.floors === 'object' ? { ...out.floors } : {};
    out.roofs = out.roofs && typeof out.roofs === 'object' ? { ...out.roofs } : {};
    if (out.build && typeof out.build === 'object') {
      const nextBuild = {};
      for (const [k, v] of Object.entries(out.build)) {
        if (v === 'floor' || v === 'stonefloor') out.floors[k] = v;
        else if (v === 'roof') out.roofs[k] = { scale: 1.06, radius: 2.1 };
        else nextBuild[k] = v;
      }
      out.build = nextBuild;
    }
    out.chest = out.chest && typeof out.chest === 'object' ? out.chest : {};
    out.cropsInv = out.cropsInv && typeof out.cropsInv === 'object'
      ? out.cropsInv
      : { carrot: out.inv?.crop || 0, tomato: 0, cabbage: 0, wheat: 0, pumpkin: 0, strawberry: 0 };
    if (typeof out.questChapter !== 'number') out.questChapter = out.rewarded ? 1 : 0;
    if (!out.stats) out.stats = {};
    out.stats.craft = out.stats.craft || 0;
    out.stats.bossKill = out.stats.bossKill || 0;
    if (typeof out.sound !== 'boolean') out.sound = true;
    if (typeof out.haptics !== 'boolean') out.haptics = true;
    return out;
  }

  function validate(s, W, buildings, cropKinds, monsterKinds) {
    if (!s || (s.version !== 3 && s.version !== 4)) return false;
    if (!Number.isFinite(s.seed) || !Number.isFinite(s.time) || s.time < 0) return false;
    if (!s.p || !s.inv || !s.stats || !s.objects || !s.build || !s.crops || !Array.isArray(s.enemies) || !s.equipment || !s.crafted) return false;
    if (!['x', 'y', 'hp', 'food'].every(k => Number.isFinite(s.p[k]))) return false;
    if (s.p.x < 1 || s.p.y < 1 || s.p.x >= W - 1 || s.p.y >= W - 1) return false;
    if (!['up', 'down', 'left', 'right'].includes(s.p.dir) || !Number.isFinite(s.stamina)) return false;
    if (!['wood', 'stone', 'seed', 'crop', 'gel'].every(k => Number.isFinite(s.inv[k]) && s.inv[k] >= 0)) return false;
    if (!['wood', 'stone', 'build', 'plant', 'harvest', 'kill'].every(k => Number.isFinite(s.stats[k]) && s.stats[k] >= 0)) return false;
    return Object.values(s.inv).every(n => Number.isFinite(n) && n >= 0)
      && Object.values(s.crafted).every(n => Number.isFinite(n) && n >= 0)
      && Object.values(s.objects).every(o => Number.isFinite(o.x) && Number.isFinite(o.y) && ['tree', 'rock'].includes(o.type) && Number.isFinite(o.hp))
      && Object.values(s.build).every(b => !!buildings[b])
      && Object.values(s.crops).every(c => Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.start) && cropKinds.includes(c.kind))
      && s.enemies.every(e => Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.hp) && monsterKinds.includes(e.kind));
  }

  function exportCode(state) {
    const json = JSON.stringify(state);
    return btoa(unescape(encodeURIComponent(json)));
  }

  function importCode(code) {
    const trimmed = String(code || '').trim();
    if (!trimmed) return null;
    try {
      const json = trimmed.startsWith('{') ? trimmed : decodeURIComponent(escape(atob(trimmed)));
      return JSON.parse(json);
    } catch {
      return null;
    }
  }

  return { SAVE_KEY, migrate, validate, exportCode, importCode };
})();
