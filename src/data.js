'use strict';
// Centralized game data: monsters, crops, buildings, tiered equipment stats, and multi-chapter quests.
window.WBData = (() => {
  const MONSTERS = {
    forest_slime: {
      name: 'สไลม์ป่า',
      hp: 4, dmg: 6, speed: 0.9, nightSpeed: 1.2, aggro: 4.5, cd: 1.35, scale: 0.42,
      drop: { inv: 'gel', n: 1, label: 'เจลสไลม์' }
    },
    wild_boar: {
      name: 'หมูป่า',
      hp: 6, dmg: 9, speed: 1.15, nightSpeed: 1.45, aggro: 5.0, cd: 1.25, scale: 0.46,
      drop: { crafted: 'fur_pelt', n: 1, inv: 'gel', invN: 1, label: 'หนังสัตว์' }
    },
    dire_wolf: {
      name: 'หมาป่าดุร้าย',
      hp: 7, dmg: 11, speed: 1.35, nightSpeed: 1.7, aggro: 5.8, cd: 1.05, scale: 0.46,
      drop: { crafted: 'wolf_fang', n: 1, inv: 'gel', invN: 1, label: 'เขี้ยวหมาป่า' }
    },
    cave_bat: {
      name: 'ค้างคาวถ้ำ',
      hp: 3, dmg: 5, speed: 1.55, nightSpeed: 1.9, aggro: 5.5, cd: 0.95, scale: 0.38,
      drop: { crafted: 'bat_wing', n: 1, inv: 'seed', invN: 1, label: 'ปีกค้างคาว' }
    },
    mushroom_spirit: {
      name: 'ภูตเห็ด',
      hp: 6, dmg: 8, speed: 0.95, nightSpeed: 1.25, aggro: 4.8, cd: 1.3, scale: 0.44,
      drop: { crafted: 'forest_mushroom', n: 1, inv: 'seed', invN: 1, label: 'เห็ดป่า' }
    },
    ancient_golem: {
      name: 'ราชันย์ศิลา (บอส)',
      hp: 26, dmg: 18, speed: 0.72, nightSpeed: 0.95, aggro: 6.2, cd: 1.75, scale: 0.68,
      boss: true,
      drop: { crafted: 'ancient_core', n: 1, inv: 'stone', invN: 8, label: 'แกนศิลาโบราณ' }
    }
  };

  const CROPS = {
    carrot:     { name: 'แครอท',     grow: 16, food: 26, hp: 10 },
    tomato:     { name: 'มะเขือเทศ',  grow: 18, food: 22, hp: 18 },
    cabbage:    { name: 'กะหล่ำปลี',  grow: 20, food: 35, hp: 12 },
    wheat:      { name: 'ข้าวสาลี',   grow: 16, food: 28, hp: 8  },
    pumpkin:    { name: 'ฟักทอง',    grow: 24, food: 48, hp: 20 },
    strawberry: { name: 'สตรอว์เบอร์รี', grow: 14, food: 18, hp: 24 }
  };

  const BUILDINGS = {
    floor:      { frame: 'wood_floor',       mirror: 'wood_floor_mirror',  cost: 1,  name: 'พื้นไม้',    walkable: true,  enemyPass: true,  isFloor: true, scale: 1.0  },
    stonefloor: { frame: 'stone_floor',      mirror: 'stone_floor_mirror', cost: 2,  name: 'พื้นหิน',    walkable: true,  enemyPass: true,  isFloor: true, scale: 1.0  },
    wall:       { frame: 'timber_wall',      cost: 3,  name: 'ผนังไม้',    walkable: false, enemyPass: false, scale: 1.0,  shadow: true },
    stonewall:  { frame: 'stone_wall',       cost: 6,  name: 'กำแพงหิน',   walkable: false, enemyPass: false, scale: 1.0,  shadow: true },
    door:       { frame: 'door',             cost: 2,  name: 'ประตู',      walkable: true,  enemyPass: false, scale: 1.0,  shadow: true },
    window:     { frame: 'window',           cost: 3,  name: 'หน้าต่าง',   walkable: false, enemyPass: false, light: 65, scale: 1.0, shadow: true },
    campfire:   { frame: 'campfire',         cost: 5,  name: 'กองไฟ',     walkable: true,  enemyPass: false, light: 92, repel: 5.5, scale: 0.78, shadow: true },
    bed:        { frame: 'bed',              cost: 6,  name: 'เตียงนอน',   walkable: false, enemyPass: false, scale: 0.78, shadow: true },
    chest:      { frame: 'chest',            cost: 4,  name: 'หีบเก็บของ', walkable: false, enemyPass: false, scale: 0.78, shadow: true },
    workbench:  { frame: 'workbench',        cost: 8,  name: 'โต๊ะคราฟต์',  walkable: false, enemyPass: false, scale: 0.68, shadow: true },
    furnace:    { frame: 'furnace',          cost: 10, name: 'เตาหลอม',    walkable: false, enemyPass: false, light: 80, scale: 0.70, shadow: true },
    table:      { frame: 'table',            cost: 4,  name: 'โต๊ะไม้',    walkable: false, enemyPass: false, scale: 0.75, shadow: true },
    chair:      { frame: 'chair',            cost: 2,  name: 'เก้าอี้',     walkable: false, enemyPass: false, scale: 0.75, shadow: true },
    roof:       { frame: 'moss_roof_gable',  cost: 8,  name: 'หลังคาจั่ว', walkable: true,  enemyPass: true,  isRoof: true, scale: 1.06 },
    fence:      { frame: 'fence_horizontal', cost: 3,  name: 'รั้วไม้',     walkable: false, enemyPass: false, scale: 0.55, shadow: true },
    cottage:    { frame: 'cottage',          cost: 24, name: 'กระท่อม',    walkable: false, enemyPass: false, scale: 0.95, shadow: true }
  };

  // 1-Tap House Blueprints (relative dx, dy around anchor tile) + auto-fading gable roof!
  const BLUEPRINTS = {
    cabin3: {
      name: 'ห้องไม้ 4×4',
      cost: 22,
      desc: 'ห้องกว้าง 4×4 + หน้าต่าง 2 บาน + ประตู + หลังคาจั่ว',
      roof: { dx: 0.5, dy: 0.5, scale: 1.42, radius: 2.7 },
      tiles: (() => {
        const out = [];
        for (let dy = -1; dy <= 2; dy++) {
          for (let dx = -1; dx <= 2; dx++) {
            let b = null;
            if (dy === -1 || dy === 2 || dx === -1 || dx === 2) {
              if (dy === 2 && dx === 0) b = 'door';
              else if (dy === -1 && (dx === 0 || dx === 1)) b = 'window';
              else b = 'wall';
            }
            out.push([dx, dy, 'floor', b]);
          }
        }
        return out;
      })()
    },
    house5: {
      name: 'บ้านใหญ่ 5×5',
      cost: 36,
      desc: 'พื้นไม้ 5×5 + หน้าต่าง + ประตู + เตียง + หลังคาใหญ่',
      roof: { dx: 0, dy: 0, scale: 1.72, radius: 3.2 },
      tiles: (() => {
        const out = [];
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            let b = null;
            if (dy === -2 || dy === 2 || dx === -2 || dx === 2) {
              if (dy === 2 && dx === 0) b = 'door';
              else if (dy === -2 && (dx === -1 || dx === 1)) b = 'window';
              else if (dy === 2 && (dx === -1 || dx === 1)) b = 'window';
              else b = 'wall';
            } else if (dx === -1 && dy === -1) {
              b = 'bed';
            }
            out.push([dx, dy, 'floor', b]);
          }
        }
        return out;
      })()
    }
  };

  // Tiered equipment & consumable stats so all 64 items feel distinct.
  const ITEM_STATS = {
    // Weapons (atk, range, crit)
    wooden_club:     { tier: 1, atk: 2, range: 2.0, desc: 'พลังโจมตี 2' },
    flint_dagger:    { tier: 1, atk: 2, range: 1.9, crit: 0.25, desc: 'โจมตี 2 · คริติคอล 25%' },
    stone_spear:     { tier: 2, atk: 3, range: 2.5, desc: 'โจมตี 3 · ระยะไกลขึ้น' },
    hunter_bow:      { tier: 2, atk: 3, range: 3.4, desc: 'โจมตี 3 · ยิงไกล' },
    iron_sword:      { tier: 3, atk: 4, range: 2.2, crit: 0.15, desc: 'โจมตี 4 · คริติคอล 15%' },
    wooden_crossbow: { tier: 3, atk: 4, range: 3.8, desc: 'โจมตี 4 · ยิงไกลมาก' },
    battle_axe:      { tier: 4, atk: 6, range: 2.2, crit: 0.2,  desc: 'โจมตี 6 · หนักหน่วง' },
    thornwood_staff: { tier: 4, atk: 5, range: 3.2, crit: 0.3,  desc: 'โจมตี 5 · เวทคริ 30%' },

    // Tools (can equip in weapon slot with gather bonus)
    woodcutter_axe:      { tier: 2, atk: 2, gather: 2, desc: 'ตัดไม้แรงขึ้น ×2' },
    iron_pickaxe:        { tier: 2, atk: 2, gather: 2, desc: 'ขุดหินแรงขึ้น ×2' },
    garden_hoe:          { tier: 1, atk: 1, desc: 'เครื่องมือทำสวน' },
    spade:               { tier: 1, atk: 2, desc: 'พลั่วขุดดิน' },
    sickle:              { tier: 2, atk: 2, desc: 'เคียวเกี่ยวผัก' },
    fishing_rod:         { tier: 1, atk: 1, desc: 'คันเบ็ดตกปลา' },
    copper_watering_can: { tier: 2, atk: 1, desc: 'บัวรดน้ำทองแดง' },
    wooden_torch:        { tier: 1, atk: 2, light: 95, desc: 'คบเพลิงส่องสว่าง' },

    // Armor (def = damage reduction 0..0.75)
    leather_gloves:  { tier: 1, def: 0.15, desc: 'ลดดาเมจ 15%' },
    leather_boots:   { tier: 1, def: 0.18, speed: 1.12, desc: 'ลดดาเมจ 18% · เดินไว +12%' },
    leather_belt:    { tier: 1, def: 0.20, desc: 'ลดดาเมจ 20%' },
    leather_hood:    { tier: 2, def: 0.25, desc: 'ลดดาเมจ 25%' },
    wooden_shield:   { tier: 2, def: 0.32, desc: 'ลดดาเมจ 32%' },
    leather_tunic:   { tier: 2, def: 0.35, desc: 'ลดดาเมจ 35%' },
    ranger_cloak:    { tier: 3, def: 0.42, speed: 1.15, desc: 'ลดดาเมจ 42% · เดินไว +15%' },
    iron_helmet:     { tier: 4, def: 0.55, desc: 'ลดดาเมจ 55%' },

    // Magic items (light, passive bonus)
    fairy_dust:      { tier: 1, light: 95,  staRegen: 1.4, desc: 'แสงนำทาง · ฟื้น STA +40%' },
    forest_crystal:  { tier: 2, light: 110, hpRegen: 0.8,  desc: 'แสงนำทาง · ฟื้น HP อัตโนมัติ' },
    rune_stone:      { tier: 2, light: 100, atkBonus: 1,   desc: 'แสงนำทาง · โจมตี +1' },
    spell_scroll:    { tier: 2, light: 100, critBonus: 0.2, desc: 'แสงนำทาง · คริติคอล +20%' },
    jade_leaf_amulet:{ tier: 3, light: 110, hpRegen: 1.4,  desc: 'ฟื้น HP ต่อเนื่อง · แสงสว่าง' },
    amethyst_ring:   { tier: 3, light: 105, atkBonus: 2,   desc: 'โจมตี +2 · แสงนำทาง' },
    mossy_spellbook: { tier: 4, light: 125, atkBonus: 2, staRegen: 1.6, desc: 'โจมตี +2 · ฟื้น STA +60%' },
    ancient_core:    { tier: 4, light: 145, atkBonus: 3, hpRegen: 1.8, desc: 'พลังราชันย์ศิลา: โจมตี +3 · ฟื้น HP' },

    // Food & Potions
    woodland_berries:     { hp: 12, food: 18, sta: 20, desc: '+12 HP · +18 FOOD' },
    red_apple:            { hp: 16, food: 24, sta: 25, desc: '+16 HP · +24 FOOD' },
    carrot:               { hp: 14, food: 28, sta: 20, desc: '+14 HP · +28 FOOD' },
    forest_mushroom:      { hp: 18, food: 22, sta: 30, desc: '+18 HP · +22 FOOD' },
    bread:                { hp: 20, food: 42, sta: 35, desc: '+20 HP · +42 FOOD' },
    cooked_meat:          { hp: 38, food: 55, sta: 45, desc: '+38 HP · +55 FOOD' },
    grilled_fish:         { hp: 34, food: 48, sta: 45, desc: '+34 HP · +48 FOOD' },
    vegetable_stew:       { hp: 55, food: 70, sta: 60, desc: '+55 HP · +70 FOOD' },
    health_potion:        { hp: 45, food: 5,  sta: 25, desc: 'ฟื้นฟู +45 HP' },
    greater_health_flask: { hp: 85, food: 10, sta: 40, desc: 'ฟื้นฟู +85 HP' },
    stamina_potion:       { hp: 10, food: 15, sta: 100, desc: 'ฟื้นฟู STA เต็ม 100%' },
    mana_potion:          { hp: 20, food: 20, sta: 80, desc: '+20 HP · +80 STA' },
    antidote:             { hp: 30, food: 15, sta: 35, desc: '+30 HP · ล้างสถานะ' },
    regeneration_potion:  { hp: 60, food: 20, sta: 60, desc: '+60 HP · +60 STA' },
    restorative_elixir:   { hp: 100, food: 60, sta: 100, desc: 'ฟื้นฟู HP & STA เต็ม!' },
    cleansing_vial:       { hp: 40, food: 25, sta: 50, desc: '+40 HP · +50 STA' }
  };

  // Campfire cooking recipes
  const COOK_RECIPES = [
    { id: 'vegetable_stew', name: 'สตูว์ผักร้อน ๆ', cost: { crop: 2 }, desc: '+55 HP · +70 FOOD' },
    { id: 'cooked_meat',    name: 'เนื้อย่างกองไฟ', cost: { gel: 1, crop: 1 }, desc: '+38 HP · +55 FOOD' },
    { id: 'bread',          name: 'ขนมปังปิ้ง',     cost: { seed: 2 }, desc: '+20 HP · +42 FOOD' },
    { id: 'health_potion',  name: 'ยาฟื้นเลือด',    cost: { crop: 2, gel: 1 }, desc: 'ฟื้นฟู +45 HP' }
  ];

  // Multi-chapter quest progression leading to the Ancient Golem boss
  const QUEST_CHAPTERS = [
    {
      title: 'บทที่ 1: เอาชีวิตรอดวันแรก',
      tasks: s => [
        ['ตัดไม้ (8)', s.stats.wood >= 8],
        ['ขุดหิน (3)', s.stats.stone >= 3],
        ['สร้างฐาน (3)', s.stats.build >= 3],
        ['ปลูกผัก (1)', s.stats.plant >= 1],
        ['เก็บผัก (1)', s.stats.harvest >= 1],
        ['ล่ามอน (1)', s.stats.kill >= 1]
      ],
      rewardText: 'ไม้ 10 · หิน 5 · เมล็ด 5',
      grant: s => { s.inv.wood += 10; s.inv.stone += 5; s.inv.seed += 5; }
    },
    {
      title: 'บทที่ 2: สร้างค่ายพักพิง',
      tasks: s => {
        const vals = Object.values(s.build);
        return [
          ['วางกองไฟ', vals.includes('campfire')],
          ['วางเตียงนอน', vals.includes('bed')],
          ['วางโต๊ะคราฟต์', vals.includes('workbench')],
          ['คราฟต์ของ (2)', (s.stats.craft || 0) >= 2]
        ];
      },
      rewardText: 'ไม้ 15 · หิน 10 · เจล 4',
      grant: s => { s.inv.wood += 15; s.inv.stone += 10; s.inv.gel += 4; }
    },
    {
      title: 'บทที่ 3: นักล่าแห่งพงไพร',
      tasks: s => [
        ['สวมใส่อาวุธ', !!s.equipment.weapon],
        ['สวมใส่เกราะ', !!s.equipment.armor],
        ['ล่ามอน (5)', s.stats.kill >= 5],
        ['เก็บผัก (3)', s.stats.harvest >= 3]
      ],
      rewardText: 'ขวดเลือดใหญ่ ×2 · หิน 12 · เจล 6',
      grant: s => { s.crafted.greater_health_flask = (s.crafted.greater_health_flask || 0) + 2; s.inv.stone += 12; s.inv.gel += 6; }
    },
    {
      title: 'บทที่ 4: พิชิตราชันย์ศิลา (บอส)',
      tasks: s => [
        ['ปราบ Ancient Golem (1)', (s.stats.bossKill || 0) >= 1]
      ],
      rewardText: 'แกนศิลาโบราณ ×1 · ไม้ 30 · หิน 20',
      grant: s => { s.crafted.ancient_core = (s.crafted.ancient_core || 0) + 1; s.inv.wood += 30; s.inv.stone += 20; }
    }
  ];

  function itemCost(item) {
    const st = ITEM_STATS[item.id] || {};
    const t = st.tier || 1;
    const c = item.category;
    if (c === 'weapons') return t >= 4 ? { wood: 10, stone: 8, gel: 4 } : t === 3 ? { wood: 8, stone: 6, gel: 2 } : t === 2 ? { wood: 6, stone: 4 } : { wood: 4, stone: 2 };
    if (c === 'armor') return t >= 4 ? { wood: 8, stone: 8, gel: 4 } : t === 3 ? { wood: 7, stone: 4, gel: 3 } : t === 2 ? { wood: 5, gel: 2 } : { wood: 4, gel: 1 };
    if (c === 'magic_items') return t >= 4 ? { stone: 12, gel: 6 } : t === 3 ? { stone: 9, gel: 5 } : { stone: 6, gel: 3 };
    if (c === 'recovery_potions') return t >= 3 ? { crop: 3, gel: 2 } : { crop: 2, gel: 1 };
    if (c === 'food') return { crop: 2 };
    if (c === 'tools') return t >= 2 ? { wood: 5, stone: 4 } : { wood: 3, stone: 2 };
    if (c === 'resources') return { wood: 2, stone: 1 };
    return { wood: 3, stone: 2 };
  }

  return { MONSTERS, CROPS, BUILDINGS, BLUEPRINTS, ITEM_STATS, COOK_RECIPES, QUEST_CHAPTERS, itemCost };
})();
