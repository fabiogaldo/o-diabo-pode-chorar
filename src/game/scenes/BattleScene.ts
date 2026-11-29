import Phaser from 'phaser';
import { applyDamageToPlayer, createPlayerState, stepPlayerCombat } from '../../core/combatEngine';
import { applyDamageToEnemy, stepEnemyAI } from '../../core/enemyAI';
import { checkBody3DOverlap, checkHitbox3DOverlap, projectToScreen } from '../../core/math25d';
import {
  createStyleState,
  freezeStyleDecay,
  penalizeStyleOnDamage,
  registerStyleHit,
  stepStyleSystem,
} from '../../core/styleSystem';
import {
  DEFAULT_STAGE_BOUNDS,
  EnemyState,
  PlayerState,
  Projectile,
  StageBounds,
  StyleState,
} from '../../core/types';
import {
  createWaveManagerState,
  stepWaveManager,
  VOLANTE_ENCOUNTER_WAVES,
  WaveManagerState,
} from '../../core/waveManager';
import { TEXTURE_KEYS } from '../AssetManifest';
import { SynthAudio } from '../audio/SynthAudio';
import { InputManager } from '../input/InputManager';
import { HudScene } from './HudScene';

const ARENA_BOUNDS: StageBounds = {
  minX: 50,
  maxX: 1550,
  minGroundY: DEFAULT_STAGE_BOUNDS.minGroundY,
  maxGroundY: DEFAULT_STAGE_BOUNDS.maxGroundY,
};

interface EnemyVisual {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  hpBg: Phaser.GameObjects.Rectangle;
  hpFill: Phaser.GameObjects.Rectangle;
  aimLine: Phaser.GameObjects.Graphics;
  lastAnim: string;
}

export class BattleScene extends Phaser.Scene {
  private inputManager!: InputManager;
  private audio!: SynthAudio;
  private hudScene!: HudScene;

  private player!: PlayerState;
  private enemies: EnemyState[] = [];
  private projectiles: Projectile[] = [];
  private style!: StyleState;
  private waveManager!: WaveManagerState;

  private playerSprite!: Phaser.GameObjects.Sprite;
  private playerShadow!: Phaser.GameObjects.Image;
  private enemyVisuals = new Map<string, EnemyVisual>();
  private projectileSprites = new Map<number, Phaser.GameObjects.Image>();

  private hitStopRemainingMs = 0;
  private lastPlayedAnim = '';
  private restartKey: Phaser.Input.Keyboard.Key | null = null;

  constructor() {
    super({ key: 'BattleScene' });
  }

  public create(): void {
    this.audio = new SynthAudio();
    this.inputManager = new InputManager(this);

    this.input.keyboard?.on('keydown', () => this.audio.unlock());
    this.input.on('pointerdown', () => this.audio.unlock());
    this.restartKey = this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.R) ?? null;

    this.drawSertaoBackground();

    // Initialize pure 2.5D simulation entities
    this.player = createPlayerState(340, 400);
    this.enemies = [];
    this.projectiles = [];
    this.style = createStyleState();
    this.waveManager = createWaveManagerState();
    this.enemyVisuals.clear();
    this.projectileSprites.clear();
    this.hitStopRemainingMs = 0;
    this.lastPlayedAnim = '';

    // Ground shadow (always at y = groundY)
    this.playerShadow = this.add.image(this.player.x, this.player.groundY, TEXTURE_KEYS.SHADOW_OVAL);
    this.playerShadow.setDepth(1);

    // Lampião sprite anchored at bottom-center (0.5, 1.0)
    this.playerSprite = this.add
      .sprite(this.player.x, this.player.groundY, TEXTURE_KEYS.LAMPIAO_IDLE, 0)
      .setOrigin(0.5, 1.0);

    // Camera setup
    this.cameras.main.setBounds(0, 0, 1600, 540);
    this.cameras.main.startFollow(this.playerSprite, true, 0.12, 0.08, 0, 40);

    // Launch parallel HUD scene
    this.scene.launch('HudScene');
    this.hudScene = this.scene.get('HudScene') as HudScene;
    this.hudScene.bindInputManager(this.inputManager);

    this.syncVisuals();
  }

  private drawSertaoBackground(): void {
    const worldW = 1600;

    // Sky gradient bands
    const sky = this.add.graphics();
    sky.fillGradientStyle(0x522114, 0x522114, 0xd47635, 0xd47635, 1);
    sky.fillRect(0, 0, worldW, 290);

    // Blazing Sertão sun
    sky.fillStyle(0xffe082, 0.25);
    sky.fillCircle(480, 120, 74);
    sky.fillStyle(0xfff3b0, 0.85);
    sky.fillCircle(480, 120, 42);

    // Distant mesas / chapadas
    sky.fillStyle(0x7a391e, 1);
    sky.fillPoints(
      [
        new Phaser.Math.Vector2(0, 290),
        new Phaser.Math.Vector2(80, 210),
        new Phaser.Math.Vector2(240, 205),
        new Phaser.Math.Vector2(330, 290),
        new Phaser.Math.Vector2(520, 290),
        new Phaser.Math.Vector2(610, 185),
        new Phaser.Math.Vector2(820, 190),
        new Phaser.Math.Vector2(940, 290),
        new Phaser.Math.Vector2(1100, 290),
        new Phaser.Math.Vector2(1210, 200),
        new Phaser.Math.Vector2(1440, 205),
        new Phaser.Math.Vector2(1560, 290),
      ],
      true
    );

    // Caatinga cacti silhouettes along the back edge
    const cactiX = [120, 390, 720, 990, 1280, 1490];
    sky.fillStyle(0x3a4d22, 1);
    for (const cx of cactiX) {
      sky.fillRoundedRect(cx - 7, 224, 14, 68, 6);
      sky.fillRoundedRect(cx - 22, 240, 16, 9, 4);
      sky.fillRoundedRect(cx - 22, 222, 9, 24, 4);
      sky.fillRoundedRect(cx + 6, 248, 16, 9, 4);
      sky.fillRoundedRect(cx + 13, 232, 9, 24, 4);
    }

    // 2.5D Walkable Sertão Street Floor (groundY: 290..500)
    const floor = this.add.graphics();
    floor.fillGradientStyle(0xc48a47, 0xc48a47, 0x8f5927, 0x8f5927, 1);
    floor.fillRect(0, ARENA_BOUNDS.minGroundY, worldW, 540 - ARENA_BOUNDS.minGroundY);

    floor.lineStyle(3, 0x4f2c14, 0.9);
    floor.lineBetween(0, ARENA_BOUNDS.minGroundY, worldW, ARENA_BOUNDS.minGroundY);

    floor.lineStyle(1, 0x6b3e1b, 0.25);
    for (let y = 340; y <= 480; y += 45) {
      floor.lineBetween(0, y, worldW, y);
    }

    floor.fillStyle(0x6b3e1b, 0.35);
    for (let x = 60; x < worldW; x += 95) {
      floor.fillEllipse(x, 330 + ((x * 17) % 150), 14, 5);
    }

    floor.fillStyle(0x3d2210, 0.85);
    floor.fillRect(0, 514, worldW, 26);
  }

  public update(_time: number, delta: number): void {
    if (
      this.player.action === 'dead' &&
      this.restartKey &&
      Phaser.Input.Keyboard.JustDown(this.restartKey)
    ) {
      this.scene.restart();
      return;
    }

    const dtMs = Math.min(delta, 50);

    if (this.hitStopRemainingMs > 0) {
      this.hitStopRemainingMs = Math.max(0, this.hitStopRemainingMs - dtMs);
      this.pushHudUpdate();
      return;
    }

    // 1. Wave Manager progression (spawns Volantes from off-screen edges)
    const camLeft = this.cameras.main.scrollX;
    const camRight = camLeft + this.scale.width;
    const waveRes = stepWaveManager(
      this.waveManager,
      this.enemies,
      camLeft,
      camRight,
      dtMs,
      VOLANTE_ENCOUNTER_WAVES,
      ARENA_BOUNDS
    );
    for (const spawned of waveRes.spawnedEnemies) {
      this.enemies.push(spawned);
      this.createEnemyVisual(spawned);
    }

    // 2. Player combat & movement
    const input = this.inputManager.sampleInput();
    const prevAction = this.player.action;
    const playerRes = stepPlayerCombat(this.player, input, dtMs, ARENA_BOUNDS);

    if (playerRes.triggeredJump) {
      this.audio.playJump();
      this.spawnDust(this.player.x, this.player.groundY);
    }
    if (playerRes.triggeredDash) {
      this.audio.playDash();
      this.spawnDust(this.player.x, this.player.groundY);
    }
    if (playerRes.triggeredShot) {
      this.audio.playShotgun();
      freezeStyleDecay(this.style);
      this.spawnMuzzleFlash();
      this.cameras.main.shake(90, 0.004);
    }
    if (this.player.action !== prevAction) {
      if (this.player.action === 'attack_1') this.audio.playSlash(1);
      else if (this.player.action === 'attack_2') this.audio.playSlash(2);
      else if (this.player.action === 'attack_3') this.audio.playSlash(3);
      else if (this.player.action === 'air_slash') this.audio.playSlash(2);
    }

    // 3. Player Peixeira melee hitbox vs Volantes
    const atk = this.player.activeAttack;
    if (atk && atk.weapon === 'peixeira') {
      this.spawnSlashArc(atk.isFinisher);
      let anyHit = false;
      for (const enemy of this.enemies) {
        if (enemy.aiState === 'dead') continue;
        const hit = checkHitbox3DOverlap(atk.hitbox, {
          x: enemy.x,
          groundY: enemy.groundY,
          z: enemy.z,
          halfWidth: enemy.halfWidth,
          height: enemy.height,
        });
        if (hit) {
          const applied = applyDamageToEnemy(
            enemy,
            atk.damage,
            atk.knockbackX,
            atk.knockbackZ,
            atk.staggerMs,
            atk.id,
            false
          );
          if (applied) {
            anyHit = true;
            this.spawnDamagePopup(
              enemy.x,
              enemy.groundY - enemy.z - 90,
              atk.damage,
              atk.isFinisher
            );
            const styleRes = registerStyleHit(
              this.style,
              atk.moveId as 'peixeira_1' | 'peixeira_2' | 'peixeira_3' | 'peixeira_air',
              'peixeira',
              false
            );
            if (styleRes.rankedUp) {
              this.audio.playRankUp();
            }
          }
        }
      }
      if (anyHit) {
        this.audio.playHit(atk.isFinisher);
        if (atk.hitStopMs > 0) {
          this.hitStopRemainingMs = atk.hitStopMs;
        }
        if (atk.screenShake > 0) {
          this.cameras.main.shake(120, atk.screenShake * 0.0012);
        }
      }
    }

    // Spawn player projectiles
    for (const proj of playerRes.spawnedProjectiles) {
      this.addProjectile(proj);
    }

    // 4. Step Volante AI & handle their melee/ranged attacks
    for (const enemy of this.enemies) {
      const enemyRes = stepEnemyAI(enemy, this.player, dtMs, ARENA_BOUNDS);
      for (const proj of enemyRes.projectiles) {
        this.addProjectile(proj);
        this.audio.playShotgun();
      }
      if (enemyRes.attackBox) {
        const hitPlayer = checkHitbox3DOverlap(enemyRes.attackBox.hitbox, {
          x: this.player.x,
          groundY: this.player.groundY,
          z: this.player.z,
          halfWidth: this.player.halfWidth,
          height: this.player.height,
        });
        if (hitPlayer) {
          const damaged = applyDamageToPlayer(
            this.player,
            enemyRes.attackBox.damage,
            enemyRes.attackBox.knockbackX
          );
          if (damaged) {
            this.audio.playHit(false);
            this.cameras.main.shake(110, 0.006);
            penalizeStyleOnDamage(this.style);
          }
        }
      }
    }

    // 5. Step all projectiles (player & enemy)
    const dtSec = dtMs / 1000;
    for (const proj of this.projectiles) {
      if (!proj.active) continue;
      proj.x += proj.vx * dtSec;
      proj.groundY += proj.vy * dtSec;
      proj.lifetimeMs -= dtMs;

      if (
        proj.lifetimeMs <= 0 ||
        proj.x < ARENA_BOUNDS.minX - 60 ||
        proj.x > ARENA_BOUNDS.maxX + 60
      ) {
        proj.active = false;
      } else if (proj.ownerTeam === 'player') {
        for (const enemy of this.enemies) {
          if (enemy.aiState === 'dead') continue;
          const hit = checkBody3DOverlap(
            {
              x: proj.x,
              groundY: proj.groundY,
              z: proj.z,
              halfWidth: proj.halfWidth,
              height: proj.height,
            },
            {
              x: enemy.x,
              groundY: enemy.groundY,
              z: enemy.z,
              halfWidth: enemy.halfWidth,
              height: enemy.height,
            },
            proj.laneTolerance
          );
          if (hit) {
            const applied = applyDamageToEnemy(
              enemy,
              proj.damage,
              proj.knockbackX,
              enemy.z > 0 ? 140 : 0,
              proj.staggerMs,
              proj.id,
              true
            );
            if (applied) {
              proj.active = false;
              this.audio.playHit(false);
              this.spawnDamagePopup(
                enemy.x,
                enemy.groundY - enemy.z - 90,
                proj.damage,
                false
              );
              const styleRes = registerStyleHit(
                this.style,
                'espingarda_shot',
                'espingarda',
                proj.freezesStyleDecay
              );
              if (styleRes.rankedUp) {
                this.audio.playRankUp();
              }
              break;
            }
          }
        }
      } else {
        // Enemy rifle projectile vs Lampião (supports jumping over along Z!)
        const hitPlayer = checkBody3DOverlap(
          {
            x: proj.x,
            groundY: proj.groundY,
            z: proj.z,
            halfWidth: proj.halfWidth,
            height: proj.height,
          },
          {
            x: this.player.x,
            groundY: this.player.groundY,
            z: this.player.z,
            halfWidth: this.player.halfWidth,
            height: this.player.height,
          },
          proj.laneTolerance
        );
        if (hitPlayer) {
          proj.active = false;
          const damaged = applyDamageToPlayer(this.player, proj.damage, proj.knockbackX);
          if (damaged) {
            this.audio.playHit(false);
            this.cameras.main.shake(100, 0.005);
            penalizeStyleOnDamage(this.style);
          }
        }
      }

      const sprite = this.projectileSprites.get(proj.id);
      if (sprite) {
        if (!proj.active) {
          sprite.destroy();
          this.projectileSprites.delete(proj.id);
        } else {
          const pos = projectToScreen(proj.x, proj.groundY, proj.z);
          sprite.setPosition(pos.screenX, pos.screenY);
          sprite.setDepth(proj.groundY);
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.active);

    // Prune long-dead enemies & their visuals
    this.enemies = this.enemies.filter((e) => {
      if (e.aiState === 'dead' && e.stateTimerMs > 900) {
        this.destroyEnemyVisual(e.id);
        return false;
      }
      return true;
    });

    // Step style decay
    stepStyleSystem(this.style, dtMs);

    this.syncVisuals();
    this.pushHudUpdate();
  }

  private pushHudUpdate(): void {
    this.hudScene.updateHud({
      player: this.player,
      style: this.style,
      waveNumber: this.waveManager.currentWaveIndex + 1,
      totalWaves: VOLANTE_ENCOUNTER_WAVES.length,
      bannerText: this.waveManager.bannerText,
      allWavesCompleted: this.waveManager.allWavesCompleted,
    });
  }

  private addProjectile(proj: Projectile): void {
    this.projectiles.push(proj);
    const texKey =
      proj.ownerTeam === 'player'
        ? TEXTURE_KEYS.BULLET_TRAIL
        : TEXTURE_KEYS.ENEMY_BULLET_TRAIL;
    const img = this.add
      .image(proj.x, proj.groundY - proj.z, texKey)
      .setFlipX(proj.vx < 0)
      .setDepth(proj.groundY);
    this.projectileSprites.set(proj.id, img);
  }

  private createEnemyVisual(enemy: EnemyState): void {
    const shadow = this.add
      .image(enemy.x, enemy.groundY, TEXTURE_KEYS.SHADOW_OVAL)
      .setDepth(enemy.groundY - 1);

    const sprite = this.add
      .sprite(enemy.x, enemy.groundY, TEXTURE_KEYS.VOLANTE_IDLE, 0)
      .setOrigin(0.5, 1.0)
      .setDepth(enemy.groundY);

    if (enemy.type === 'volante_ranged') {
      sprite.setTint(0xd4e6ff); // Subtle cool tint to distinguish Ranged Troopers
    }

    const hpBg = this.add
      .rectangle(enemy.x, enemy.groundY - 134, 46, 6, 0x1a0e07, 0.85)
      .setOrigin(0.5, 0.5)
      .setDepth(enemy.groundY + 2);
    const hpFill = this.add
      .rectangle(enemy.x - 22, enemy.groundY - 134, 44, 4, 0xe53935)
      .setOrigin(0, 0.5)
      .setDepth(enemy.groundY + 3);

    const aimLine = this.add.graphics().setDepth(enemy.groundY + 4);

    this.enemyVisuals.set(enemy.id, {
      sprite,
      shadow,
      hpBg,
      hpFill,
      aimLine,
      lastAnim: '',
    });
  }

  private destroyEnemyVisual(id: string): void {
    const vis = this.enemyVisuals.get(id);
    if (!vis) return;
    vis.sprite.destroy();
    vis.shadow.destroy();
    vis.hpBg.destroy();
    vis.hpFill.destroy();
    vis.aimLine.destroy();
    this.enemyVisuals.delete(id);
  }

  private syncVisuals(): void {
    // Sync Lampião
    const pScreen = projectToScreen(this.player.x, this.player.groundY, this.player.z);
    this.playerSprite.setPosition(pScreen.screenX, pScreen.screenY);
    this.playerSprite.setFlipX(this.player.facing === -1);
    this.playerSprite.setDepth(this.player.groundY);

    if (this.player.action === 'hurt') {
      this.playerSprite.setTint(0xff6655);
      this.playerSprite.setTintFill();
    } else {
      this.playerSprite.clearTint();
    }

    const pShadowScale = Math.max(0.45, 1 - this.player.z / 240);
    this.playerShadow.setPosition(this.player.x, this.player.groundY);
    this.playerShadow.setScale(pShadowScale);
    this.playerShadow.setDepth(this.player.groundY - 1);

    this.playerSprite.setAlpha(
      this.player.action === 'dash'
        ? 0.65
        : this.player.invulnTimerMs > 0 && Math.floor(this.time.now / 60) % 2 === 0
          ? 0.55
          : 1
    );

    let desiredAnim = 'anim_lampiao_idle';
    if (this.player.action === 'move') desiredAnim = 'anim_lampiao_walk';
    else if (
      this.player.action === 'attack_1' ||
      this.player.action === 'attack_2' ||
      this.player.action === 'attack_3' ||
      this.player.action === 'air_slash'
    ) {
      desiredAnim = 'anim_lampiao_slash';
    } else if (this.player.action === 'shoot') {
      desiredAnim = 'anim_lampiao_shoot';
    } else if (this.player.action === 'jump') {
      desiredAnim = 'anim_lampiao_jump';
    } else if (this.player.action === 'dash') {
      desiredAnim = 'anim_lampiao_dash';
    }

    if (desiredAnim !== this.lastPlayedAnim || !this.playerSprite.anims.isPlaying) {
      this.lastPlayedAnim = desiredAnim;
      this.playerSprite.play(desiredAnim, true);
    }

    // Sync Volantes
    for (const enemy of this.enemies) {
      const vis = this.enemyVisuals.get(enemy.id);
      if (!vis) continue;

      const eScreen = projectToScreen(enemy.x, enemy.groundY, enemy.z);
      vis.sprite.setPosition(eScreen.screenX, eScreen.screenY);
      vis.sprite.setFlipX(enemy.facing === -1);
      vis.sprite.setDepth(enemy.groundY);

      const shadowScale = Math.max(0.45, 1 - enemy.z / 240);
      vis.shadow.setPosition(enemy.x, enemy.groundY);
      vis.shadow.setScale(shadowScale);
      vis.shadow.setDepth(enemy.groundY - 1);

      // Damage flash & death fade
      if (enemy.aiState === 'dead') {
        const fade = Math.max(0, 1 - enemy.stateTimerMs / 900);
        vis.sprite.setAlpha(fade);
        vis.shadow.setAlpha(fade);
        vis.hpBg.setVisible(false);
        vis.hpFill.setVisible(false);
        vis.aimLine.clear();
        continue;
      }

      if (enemy.hurtFlashMs > 0) {
        vis.sprite.setTint(0xffffff);
        vis.sprite.setTintFill();
      } else if (enemy.aiState === 'telegraph') {
        vis.sprite.clearTint();
        vis.sprite.setTint(0xffaa66);
      } else if (enemy.type === 'volante_ranged') {
        vis.sprite.clearTint();
        vis.sprite.setTint(0xd4e6ff);
      } else {
        vis.sprite.clearTint();
      }

      // Overhead HP bar
      const hpY = eScreen.screenY - 134;
      const ratio = Phaser.Math.Clamp(enemy.hp / enemy.maxHp, 0, 1);
      vis.hpBg.setPosition(eScreen.screenX, hpY).setDepth(enemy.groundY + 2);
      vis.hpFill
        .setPosition(eScreen.screenX - 22, hpY)
        .setSize(44 * ratio, 4)
        .setDepth(enemy.groundY + 3);

      // Telegraph aiming line for Ranged Volante
      vis.aimLine.clear();
      if (enemy.type === 'volante_ranged' && enemy.aiState === 'telegraph') {
        const pulse = 0.45 + 0.45 * Math.sin(this.time.now * 0.03);
        vis.aimLine.lineStyle(2, 0xff3b30, pulse);
        vis.aimLine.lineBetween(
          eScreen.screenX + enemy.facing * 26,
          eScreen.screenY - 58,
          eScreen.screenX + enemy.facing * 440,
          eScreen.screenY - 58
        );
      }

      // Animation selection
      let eAnim = 'anim_volante_idle';
      if (enemy.aiState === 'chase' || enemy.aiState === 'reposition') {
        if (Math.abs(enemy.vx) > 5 || Math.abs(enemy.vy) > 5) {
          eAnim = 'anim_volante_walk';
        }
      } else if (enemy.aiState === 'attack') {
        eAnim = enemy.type === 'volante_ranged' ? 'anim_volante_shoot' : 'anim_volante_melee';
      }

      if (eAnim !== vis.lastAnim || !vis.sprite.anims.isPlaying) {
        vis.lastAnim = eAnim;
        vis.sprite.play(eAnim, true);
      }
    }
  }

  private spawnSlashArc(isFinisher: boolean): void {
    const dir = this.player.facing;
    const arc = this.add
      .image(
        this.player.x + dir * 48,
        this.player.groundY - this.player.z - 52,
        TEXTURE_KEYS.SLASH_ARC
      )
      .setFlipX(dir === -1)
      .setScale(isFinisher ? 1.35 : 0.95)
      .setTint(isFinisher ? 0xffaa33 : 0xffffff)
      .setDepth(this.player.groundY + 5);

    this.tweens.add({
      targets: arc,
      alpha: 0,
      scaleX: arc.scaleX * 1.2,
      duration: 140,
      onComplete: () => arc.destroy(),
    });
  }

  private spawnMuzzleFlash(): void {
    const dir = this.player.facing;
    const flash = this.add
      .image(
        this.player.x + dir * 44,
        this.player.groundY - this.player.z - 56,
        TEXTURE_KEYS.MUZZLE_FLASH
      )
      .setFlipX(dir === -1)
      .setDepth(this.player.groundY + 5);

    this.tweens.add({
      targets: flash,
      alpha: 0,
      scale: 1.3,
      duration: 95,
      onComplete: () => flash.destroy(),
    });
  }

  private spawnDust(x: number, groundY: number): void {
    const puff = this.add
      .image(x, groundY, TEXTURE_KEYS.DUST_PUFF)
      .setDepth(groundY - 2)
      .setAlpha(0.75);

    this.tweens.add({
      targets: puff,
      alpha: 0,
      scale: 1.6,
      y: groundY - 12,
      duration: 240,
      onComplete: () => puff.destroy(),
    });
  }

  private spawnDamagePopup(x: number, y: number, damage: number, heavy: boolean): void {
    const txt = this.add
      .text(x + Phaser.Math.Between(-14, 14), y, `${damage}`, {
        fontFamily: 'Georgia, serif',
        fontSize: heavy ? '24px' : '18px',
        color: heavy ? '#ffd54f' : '#ffffff',
        fontStyle: 'bold',
        stroke: '#1a0e07',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(1000);

    this.tweens.add({
      targets: txt,
      y: y - 34,
      alpha: 0,
      duration: 480,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy(),
    });
  }
}
