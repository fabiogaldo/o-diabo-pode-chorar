import Phaser from 'phaser';

export const TEXTURE_KEYS = {
  LAMPIAO_IDLE: 'lampiao_idle',
  LAMPIAO_WALK: 'lampiao_walk',
  LAMPIAO_SLASH: 'lampiao_slash',
  LAMPIAO_SHOOT: 'lampiao_shoot',
  LAMPIAO_JUMP_DASH: 'lampiao_jump_dash',
  VOLANTE_IDLE: 'volante_idle',
  VOLANTE_WALK: 'volante_walk',
  VOLANTE_MELEE: 'volante_melee',
  VOLANTE_SHOOT: 'volante_shoot',
  TRAINING_DUMMY: 'training_dummy',
  SHADOW_OVAL: 'shadow_oval',
  SLASH_ARC: 'slash_arc',
  MUZZLE_FLASH: 'muzzle_flash',
  BULLET_TRAIL: 'bullet_trail',
  ENEMY_BULLET_TRAIL: 'enemy_bullet_trail',
  DUST_PUFF: 'dust_puff',
} as const;

export const LAMPIAO_SPRITE_PATHS: Record<string, string> = {
  raw_lampiao_idle: 'assets/sprites/lampiao/lampiao_idle.png',
  raw_lampiao_walk: 'assets/sprites/lampiao/lampiao_walk.png',
  raw_lampiao_slash: 'assets/sprites/lampiao/lampiao_slash.png',
  raw_lampiao_shoot: 'assets/sprites/lampiao/lampiao_shoot.png',
  raw_lampiao_jump_dash: 'assets/sprites/lampiao/lampiao_jump_dash.png',
};

export const VOLANTE_SPRITE_PATHS: Record<string, string> = {
  raw_volante_idle: 'assets/sprites/volante/volante_idle.png',
  raw_volante_walk: 'assets/sprites/volante/volante_walk.png',
  raw_volante_melee: 'assets/sprites/volante/volante_melee.png',
  raw_volante_shoot: 'assets/sprites/volante/volante_shoot.png',
};

const SPRITE_MAPPING: Array<{ rawKey: string; targetKey: string }> = [
  { rawKey: 'raw_lampiao_idle', targetKey: TEXTURE_KEYS.LAMPIAO_IDLE },
  { rawKey: 'raw_lampiao_walk', targetKey: TEXTURE_KEYS.LAMPIAO_WALK },
  { rawKey: 'raw_lampiao_slash', targetKey: TEXTURE_KEYS.LAMPIAO_SLASH },
  { rawKey: 'raw_lampiao_shoot', targetKey: TEXTURE_KEYS.LAMPIAO_SHOOT },
  { rawKey: 'raw_lampiao_jump_dash', targetKey: TEXTURE_KEYS.LAMPIAO_JUMP_DASH },
];

const VOLANTE_MAPPING: Array<{ rawKey: string; targetKey: string }> = [
  { rawKey: 'raw_volante_idle', targetKey: TEXTURE_KEYS.VOLANTE_IDLE },
  { rawKey: 'raw_volante_walk', targetKey: TEXTURE_KEYS.VOLANTE_WALK },
  { rawKey: 'raw_volante_melee', targetKey: TEXTURE_KEYS.VOLANTE_MELEE },
  { rawKey: 'raw_volante_shoot', targetKey: TEXTURE_KEYS.VOLANTE_SHOOT },
];

const TARGET_FRAME_W = 192;
const TARGET_FRAME_H = 160;
const TARGET_CHAR_HEIGHT = 128;
const BOTTOM_PADDING = 6;

interface AlphaBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function stripChromaKeyAndFindBounds(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): AlphaBounds | null {
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  let modified = false;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const r = data[idx] ?? 0;
      const g = data[idx + 1] ?? 0;
      const b = data[idx + 2] ?? 0;
      let alpha = data[idx + 3] ?? 0;

      // Strip #FF00FF magenta chroma-key pixels if present
      if (alpha > 0 && r > 225 && g < 45 && b > 225) {
        data[idx + 3] = 0;
        alpha = 0;
        modified = true;
      }

      if (alpha > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (modified) {
    ctx.putImageData(imgData, 0, 0);
  }

  if (maxX < minX || maxY < minY) {
    return null;
  }
  return { minX, minY, maxX, maxY };
}

/**
 * Slices a horizontal sprite strip (single frame or 3-frame 21:9 strip) into
 * equal frames, normalizes character scale, and aligns each frame at bottom-center.
 */
function buildNormalizedSpriteSheet(
  scene: Phaser.Scene,
  rawKey: string,
  targetKey: string
): boolean {
  if (!scene.textures.exists(rawKey)) {
    return false;
  }

  const source = scene.textures.get(rawKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const imgW = source.width;
  const imgH = source.height;
  if (!imgW || !imgH) {
    return false;
  }

  const frameCount = imgW >= imgH * 1.8 ? 3 : 1;
  const srcFrameW = Math.floor(imgW / frameCount);
  const srcFrameH = imgH;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = TARGET_FRAME_W * frameCount;
  outCanvas.height = TARGET_FRAME_H;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    return false;
  }

  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = srcFrameW;
  tempCanvas.height = srcFrameH;
  const tempCtx = tempCanvas.getContext('2d', { willReadFrequently: true });
  if (!tempCtx) {
    return false;
  }

  for (let i = 0; i < frameCount; i++) {
    tempCtx.clearRect(0, 0, srcFrameW, srcFrameH);
    tempCtx.drawImage(
      source,
      i * srcFrameW,
      0,
      srcFrameW,
      srcFrameH,
      0,
      0,
      srcFrameW,
      srcFrameH
    );

    const bounds = stripChromaKeyAndFindBounds(tempCtx, srcFrameW, srcFrameH);
    if (!bounds) {
      continue;
    }

    const contentW = bounds.maxX - bounds.minX + 1;
    const contentH = bounds.maxY - bounds.minY + 1;
    const scale = Math.min(
      (TARGET_FRAME_W - 16) / contentW,
      TARGET_CHAR_HEIGHT / contentH
    );

    const drawW = contentW * scale;
    const drawH = contentH * scale;
    const destX = i * TARGET_FRAME_W + (TARGET_FRAME_W - drawW) / 2;
    const destY = TARGET_FRAME_H - BOTTOM_PADDING - drawH;

    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(
      tempCanvas,
      bounds.minX,
      bounds.minY,
      contentW,
      contentH,
      destX,
      destY,
      drawW,
      drawH
    );
  }

  if (scene.textures.exists(targetKey)) {
    scene.textures.remove(targetKey);
  }

  // Register as a Phaser spritesheet backed by the processed canvas
  const canvasTex = scene.textures.addCanvas(`${targetKey}_canvas_src`, outCanvas);
  if (canvasTex) {
    const imgElement = canvasTex.getSourceImage() as HTMLCanvasElement;
    scene.textures.addSpriteSheet(targetKey, imgElement as unknown as HTMLImageElement, {
      frameWidth: TARGET_FRAME_W,
      frameHeight: TARGET_FRAME_H,
    });
  }

  return scene.textures.exists(targetKey);
}

function createPlaceholderLampiaoSheet(scene: Phaser.Scene, key: string, accentColor: string): void {
  const frameCount = 3;
  const canvas = document.createElement('canvas');
  canvas.width = TARGET_FRAME_W * frameCount;
  canvas.height = TARGET_FRAME_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  for (let i = 0; i < frameCount; i++) {
    const cx = i * TARGET_FRAME_W + TARGET_FRAME_W / 2;
    const baseY = TARGET_FRAME_H - BOTTOM_PADDING;
    const bob = i === 1 ? -4 : 0;

    // Boots & legs
    ctx.fillStyle = '#3b2416';
    ctx.fillRect(cx - 14, baseY - 34 + bob, 10, 34);
    ctx.fillRect(cx + 4, baseY - 34 + bob, 10, 34);

    // Torso (leather gibão)
    ctx.fillStyle = '#8a5628';
    ctx.fillRect(cx - 18, baseY - 82 + bob, 36, 48);

    // Bandolier / accent
    ctx.fillStyle = accentColor;
    ctx.fillRect(cx - 16, baseY - 76 + bob, 32, 8);

    // Head
    ctx.fillStyle = '#d9a477';
    ctx.fillRect(cx - 11, baseY - 104 + bob, 22, 22);

    // Iconic Cangaço leather hat
    ctx.fillStyle = '#5a361a';
    ctx.beginPath();
    ctx.moveTo(cx - 26, baseY - 102 + bob);
    ctx.lineTo(cx + 26, baseY - 102 + bob);
    ctx.lineTo(cx + 14, baseY - 122 + bob);
    ctx.lineTo(cx - 14, baseY - 122 + bob);
    ctx.closePath();
    ctx.fill();
  }

  const canvasTex = scene.textures.addCanvas(`${key}_ph_src`, canvas);
  if (canvasTex) {
    scene.textures.addSpriteSheet(
      key,
      canvasTex.getSourceImage() as unknown as HTMLImageElement,
      { frameWidth: TARGET_FRAME_W, frameHeight: TARGET_FRAME_H }
    );
  }
}

export function processLampiaoSprites(
  scene: Phaser.Scene,
  failedRawKeys: Set<string>
): void {
  const accentColors: Record<string, string> = {
    [TEXTURE_KEYS.LAMPIAO_IDLE]: '#d4a348',
    [TEXTURE_KEYS.LAMPIAO_WALK]: '#e3b857',
    [TEXTURE_KEYS.LAMPIAO_SLASH]: '#e85d35',
    [TEXTURE_KEYS.LAMPIAO_SHOOT]: '#f7c948',
    [TEXTURE_KEYS.LAMPIAO_JUMP_DASH]: '#64c2d9',
  };

  for (const { rawKey, targetKey } of SPRITE_MAPPING) {
    const failed = failedRawKeys.has(rawKey);
    const ok = !failed && buildNormalizedSpriteSheet(scene, rawKey, targetKey);
    if (!ok) {
      createPlaceholderLampiaoSheet(scene, targetKey, accentColors[targetKey] ?? '#d4a348');
    }
  }
}

export function processVolanteSprites(
  scene: Phaser.Scene,
  failedRawKeys: Set<string>
): void {
  const accentColors: Record<string, string> = {
    [TEXTURE_KEYS.VOLANTE_IDLE]: '#4b5e40',
    [TEXTURE_KEYS.VOLANTE_WALK]: '#5a6e4c',
    [TEXTURE_KEYS.VOLANTE_MELEE]: '#c94a38',
    [TEXTURE_KEYS.VOLANTE_SHOOT]: '#e6a23c',
  };

  for (const { rawKey, targetKey } of VOLANTE_MAPPING) {
    const failed = failedRawKeys.has(rawKey);
    const ok = !failed && buildNormalizedSpriteSheet(scene, rawKey, targetKey);
    if (!ok) {
      createPlaceholderLampiaoSheet(scene, targetKey, accentColors[targetKey] ?? '#4b5e40');
    }
  }
}

export function generateCommonTextures(scene: Phaser.Scene): void {
  // Ground shadow oval
  if (!scene.textures.exists(TEXTURE_KEYS.SHADOW_OVAL)) {
    const g = scene.add.graphics();
    g.fillStyle(0x000000, 0.42);
    g.fillEllipse(44, 14, 84, 24);
    g.generateTexture(TEXTURE_KEYS.SHADOW_OVAL, 88, 28);
    g.destroy();
  }

  // Training Dummy (Wooden Cangaço Target Post)
  if (!scene.textures.exists(TEXTURE_KEYS.TRAINING_DUMMY)) {
    const g = scene.add.graphics();
    // Wooden post
    g.fillStyle(0x4a2c18, 1);
    g.fillRect(38, 42, 16, 78);
    // Crossbar
    g.fillStyle(0x6b3e22, 1);
    g.fillRect(14, 52, 64, 14);
    // Straw/sack torso
    g.fillStyle(0xb88b4a, 1);
    g.fillRoundedRect(24, 44, 44, 48, 8);
    // Target bullseye
    g.fillStyle(0xc9302c, 1);
    g.fillCircle(46, 68, 13);
    g.fillStyle(0xf5e6c8, 1);
    g.fillCircle(46, 68, 7);
    g.fillStyle(0xc9302c, 1);
    g.fillCircle(46, 68, 3);
    // Dummy head & small hat
    g.fillStyle(0xc99c5d, 1);
    g.fillCircle(46, 28, 14);
    g.fillStyle(0x523118, 1);
    g.fillTriangle(24, 22, 68, 22, 46, 6);
    g.generateTexture(TEXTURE_KEYS.TRAINING_DUMMY, 92, 124);
    g.destroy();
  }

  // Peixeira slash arc VFX
  if (!scene.textures.exists(TEXTURE_KEYS.SLASH_ARC)) {
    const g = scene.add.graphics();
    g.lineStyle(7, 0xfff3d1, 0.95);
    g.beginPath();
    g.arc(36, 48, 38, -1.1, 1.1, false);
    g.strokePath();
    g.lineStyle(3, 0xffaa33, 0.85);
    g.beginPath();
    g.arc(34, 48, 32, -0.95, 0.95, false);
    g.strokePath();
    g.generateTexture(TEXTURE_KEYS.SLASH_ARC, 86, 96);
    g.destroy();
  }

  // Shotgun muzzle flash
  if (!scene.textures.exists(TEXTURE_KEYS.MUZZLE_FLASH)) {
    const g = scene.add.graphics();
    g.fillStyle(0xffd24c, 0.95);
    g.fillTriangle(4, 20, 44, 4, 28, 20);
    g.fillTriangle(4, 20, 44, 36, 28, 20);
    g.fillTriangle(4, 20, 52, 20, 26, 14);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(14, 20, 8);
    g.generateTexture(TEXTURE_KEYS.MUZZLE_FLASH, 56, 40);
    g.destroy();
  }

  // Bullet trail
  if (!scene.textures.exists(TEXTURE_KEYS.BULLET_TRAIL)) {
    const g = scene.add.graphics();
    g.fillStyle(0xffb833, 0.85);
    g.fillRoundedRect(0, 3, 28, 6, 3);
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(14, 4, 16, 4, 2);
    g.generateTexture(TEXTURE_KEYS.BULLET_TRAIL, 32, 12);
    g.destroy();
  }

  // Enemy rifle bullet trail
  if (!scene.textures.exists(TEXTURE_KEYS.ENEMY_BULLET_TRAIL)) {
    const g = scene.add.graphics();
    g.fillStyle(0xff3b30, 0.9);
    g.fillRoundedRect(0, 3, 26, 6, 3);
    g.fillStyle(0xffe0b2, 1);
    g.fillRoundedRect(12, 4, 14, 4, 2);
    g.generateTexture(TEXTURE_KEYS.ENEMY_BULLET_TRAIL, 28, 12);
    g.destroy();
  }

  // Dust puff
  if (!scene.textures.exists(TEXTURE_KEYS.DUST_PUFF)) {
    const g = scene.add.graphics();
    g.fillStyle(0xd9b382, 0.75);
    g.fillCircle(12, 12, 10);
    g.generateTexture(TEXTURE_KEYS.DUST_PUFF, 24, 24);
    g.destroy();
  }
}
