// Phaser 3: call preloadCharacter(this) in preload, createCharacterAnimations(this) in create.
export function preloadCharacter(scene, root = './') {
  scene.load.spritesheet('wildbound-character', root + 'character-v2.png', { frameWidth:64, frameHeight:64 });
  scene.load.json('wildbound-character-animations', root + 'animations.json');
}
export function createCharacterAnimations(scene) {
  const data = scene.cache.json.get('wildbound-character-animations');
  for (const [key, spec] of Object.entries(data.animations)) {
    if (!scene.anims.exists(key)) scene.anims.create({key, frames: spec.frames.map(frame=>({key:data.texture,frame})), frameRate:spec.frameRate,repeat:spec.repeat});
  }
}
// Example: const player = this.add.sprite(100,100,'wildbound-character').setOrigin(0.5,0.875); player.play('walk_down');
