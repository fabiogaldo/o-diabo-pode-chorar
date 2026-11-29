import Phaser from 'phaser';
import {
  generateCommonTextures,
  LAMPIAO_SPRITE_PATHS,
  processLampiaoSprites,
  processVolanteSprites,
  TEXTURE_KEYS,
  VOLANTE_SPRITE_PATHS,
} from '../AssetManifest';

export class BootScene extends Phaser.Scene {
  private failedRawKeys = new Set<string>();

  constructor() {
    super({ key: 'BootScene' });
  }

  public preload(): void {
    const { width, height } = this.scale;

    this.add
      .text(width / 2, height / 2 - 20, 'O DIABO PODE CHORAR', {
        fontFamily: 'Georgia, serif',
        fontSize: '30px',
        color: '#f5d27a',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    const statusText = this.add
      .text(width / 2, height / 2 + 24, 'Preparando o Sertão...', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#d9b382',
      })
      .setOrigin(0.5);

    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      this.failedRawKeys.add(file.key);
    });

    this.load.on('complete', () => {
      statusText.setText('Carregado!');
    });

    for (const [key, path] of Object.entries(LAMPIAO_SPRITE_PATHS)) {
      this.load.image(key, path);
    }
    for (const [key, path] of Object.entries(VOLANTE_SPRITE_PATHS)) {
      this.load.image(key, path);
    }
  }

  public create(): void {
    processLampiaoSprites(this, this.failedRawKeys);
    processVolanteSprites(this, this.failedRawKeys);
    generateCommonTextures(this);
    this.registerAnimations();

    this.scene.start('BattleScene');
  }

  private registerAnimations(): void {
    const idleFrames = this.textures.get(TEXTURE_KEYS.LAMPIAO_IDLE).frameTotal - 1;
    this.createAnim('anim_lampiao_idle', TEXTURE_KEYS.LAMPIAO_IDLE, 0, Math.max(0, idleFrames - 1), 6, -1);
    this.createAnim('anim_lampiao_walk', TEXTURE_KEYS.LAMPIAO_WALK, 0, 2, 10, -1);
    this.createAnim('anim_lampiao_slash', TEXTURE_KEYS.LAMPIAO_SLASH, 0, 2, 16, 0);
    this.createAnim('anim_lampiao_shoot', TEXTURE_KEYS.LAMPIAO_SHOOT, 0, 2, 16, 0);
    this.createAnim('anim_lampiao_jump', TEXTURE_KEYS.LAMPIAO_JUMP_DASH, 0, 1, 8, 0);
    this.createAnim('anim_lampiao_dash', TEXTURE_KEYS.LAMPIAO_JUMP_DASH, 1, 2, 14, 0);

    const vIdleFrames = this.textures.get(TEXTURE_KEYS.VOLANTE_IDLE).frameTotal - 1;
    this.createAnim('anim_volante_idle', TEXTURE_KEYS.VOLANTE_IDLE, 0, Math.max(0, vIdleFrames - 1), 6, -1);
    this.createAnim('anim_volante_walk', TEXTURE_KEYS.VOLANTE_WALK, 0, 2, 9, -1);
    this.createAnim('anim_volante_melee', TEXTURE_KEYS.VOLANTE_MELEE, 0, 2, 12, 0);
    this.createAnim('anim_volante_shoot', TEXTURE_KEYS.VOLANTE_SHOOT, 0, 2, 12, 0);
  }

  private createAnim(
    key: string,
    textureKey: string,
    start: number,
    end: number,
    frameRate: number,
    repeat: number
  ): void {
    if (this.anims.exists(key)) return;
    const tex = this.textures.get(textureKey);
    const maxFrame = Math.max(0, tex.frameTotal - 2);
    const clampedEnd = Math.min(end, maxFrame);
    const clampedStart = Math.min(start, clampedEnd);

    this.anims.create({
      key,
      frames: this.anims.generateFrameNumbers(textureKey, {
        start: clampedStart,
        end: clampedEnd,
      }),
      frameRate,
      repeat,
    });
  }
}
