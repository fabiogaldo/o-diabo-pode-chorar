import Phaser from 'phaser';
import { getRankDefinition, STYLE_RANKS } from '../../core/styleSystem';
import { PlayerState, StyleRankTier, StyleState } from '../../core/types';
import { InputManager } from '../input/InputManager';

export interface HudSnapshot {
  player: PlayerState;
  style: StyleState;
  waveNumber: number;
  totalWaves: number;
  bannerText: string | null;
  allWavesCompleted: boolean;
}

const RANK_COLORS: Record<StyleRankTier, string> = {
  D: '#9e9e9e',
  C: '#64b5f6',
  B: '#81c784',
  A: '#ffb74d',
  S: '#ff7043',
  SS: '#ef5350',
  SSS: '#ffd54f',
};

export class HudScene extends Phaser.Scene {
  private inputManager: InputManager | null = null;

  private hpFill!: Phaser.GameObjects.Rectangle;
  private hpText!: Phaser.GameObjects.Text;
  private rankLetter!: Phaser.GameObjects.Text;
  private rankLabel!: Phaser.GameObjects.Text;
  private styleBarFill!: Phaser.GameObjects.Rectangle;
  private scoreText!: Phaser.GameObjects.Text;
  private waveText!: Phaser.GameObjects.Text;
  private bannerTextObj!: Phaser.GameObjects.Text;
  private gameOverOverlay!: Phaser.GameObjects.Container;
  private lastRankTier: StyleRankTier = 'D';
  private lastBannerText: string | null = null;

  private touchContainer!: Phaser.GameObjects.Container;
  private joyBase!: Phaser.GameObjects.Arc;
  private joyKnob!: Phaser.GameObjects.Arc;
  private joyPointerId: number | null = null;
  private joyOrigin = { x: 115, y: 425 };

  constructor() {
    super({ key: 'HudScene' });
  }

  public bindInputManager(manager: InputManager): void {
    this.inputManager = manager;
    if (this.touchContainer) {
      this.touchContainer.setVisible(manager.showTouchControls);
    }
  }

  public create(): void {
    const { width } = this.scale;

    // Top-left: Lampião HP
    this.add.rectangle(16, 16, 250, 52, 0x160d07, 0.72).setOrigin(0, 0).setStrokeStyle(1, 0x8a5a2b);
    this.add.text(26, 22, 'LAMPIÃO', {
      fontFamily: 'Georgia, serif',
      fontSize: '13px',
      color: '#f5d27a',
      fontStyle: 'bold',
    });

    this.add.rectangle(26, 42, 220, 14, 0x3b1d12).setOrigin(0, 0);
    this.hpFill = this.add.rectangle(26, 42, 220, 14, 0xd9483b).setOrigin(0, 0);
    this.hpText = this.add.text(244, 22, '120 / 120', {
      fontFamily: 'monospace',
      fontSize: '11px',
      color: '#f5e6c8',
    }).setOrigin(1, 0);

    // Controls legend
    this.add.text(16, 74, 'WASD/Setas: Mover  |  J/Z: Peixeira  |  K/X: Espingarda  |  Espaço: Pular  |  Shift/L: Esquiva', {
      fontFamily: 'monospace',
      fontSize: '10px',
      color: '#f5e6c8',
      backgroundColor: '#160d07aa',
      padding: { x: 6, y: 3 },
    });

    // Top-right: Style Rank Meter (D -> SSS)
    this.add.rectangle(width - 16, 16, 240, 86, 0x160d07, 0.78).setOrigin(1, 0).setStrokeStyle(1, 0x8a5a2b);

    this.rankLetter = this.add.text(width - 236, 22, 'D', {
      fontFamily: 'Georgia, serif',
      fontSize: '40px',
      color: RANK_COLORS.D,
      fontStyle: 'bold',
    }).setOrigin(0, 0);

    this.rankLabel = this.add.text(width - 28, 28, 'DESEJADO', {
      fontFamily: 'Georgia, serif',
      fontSize: '14px',
      color: '#f5e6c8',
      fontStyle: 'bold',
    }).setOrigin(1, 0);

    this.add.rectangle(width - 28, 56, 148, 8, 0x3b2416).setOrigin(1, 0);
    this.styleBarFill = this.add.rectangle(width - 176, 56, 0, 8, 0xffb74d).setOrigin(0, 0);

    this.scoreText = this.add.text(width - 28, 74, 'PONTOS: 0', {
      fontFamily: 'monospace',
      fontSize: '12px',
      color: '#f5d27a',
    }).setOrigin(1, 0);

    // Top-center: Wave counter
    this.waveText = this.add
      .text(width / 2, 22, 'ONDA 1 / 2', {
        fontFamily: 'Georgia, serif',
        fontSize: '18px',
        color: '#f5d27a',
        fontStyle: 'bold',
        backgroundColor: '#160d07bb',
        padding: { x: 12, y: 6 },
      })
      .setOrigin(0.5, 0);

    // Centered Wave Banner
    this.bannerTextObj = this.add
      .text(width / 2, 165, '', {
        fontFamily: 'Georgia, serif',
        fontSize: '36px',
        color: '#ffd54f',
        fontStyle: 'bold',
        stroke: '#1a0e07',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setAlpha(0);

    // Game Over Overlay (hidden until defeat)
    const goBg = this.add.rectangle(width / 2, 270, 420, 150, 0x160d07, 0.9).setStrokeStyle(2, 0xd9483b);
    const goTitle = this.add.text(width / 2, 240, 'DERROTA NO SERTÃO', {
      fontFamily: 'Georgia, serif',
      fontSize: '28px',
      color: '#ff6b5b',
      fontStyle: 'bold',
    }).setOrigin(0.5);
    const goHint = this.add.text(width / 2, 292, 'Pressione R para tentar novamente', {
      fontFamily: 'monospace',
      fontSize: '14px',
      color: '#f5e6c8',
    }).setOrigin(0.5);
    this.gameOverOverlay = this.add.container(0, 0, [goBg, goTitle, goHint]).setVisible(false);

    // Touch UI toggle button (useful on desktop testing)
    const toggleBtn = this.add
      .text(width - 16, 108, '[ TOUCH UI ]', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: '#f5d27a',
        backgroundColor: '#2a180d',
        padding: { x: 6, y: 4 },
      })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true });

    toggleBtn.on('pointerdown', () => {
      if (!this.inputManager) return;
      this.inputManager.showTouchControls = !this.inputManager.showTouchControls;
      this.touchContainer.setVisible(this.inputManager.showTouchControls);
    });

    this.buildTouchControls();
    if (this.inputManager) {
      this.touchContainer.setVisible(this.inputManager.showTouchControls);
    }
  }

  private buildTouchControls(): void {
    const { width, height } = this.scale;
    this.touchContainer = this.add.container(0, 0);

    // Left virtual joystick
    this.joyOrigin = { x: 110, y: height - 105 };
    this.joyBase = this.add
      .circle(this.joyOrigin.x, this.joyOrigin.y, 52, 0x160d07, 0.45)
      .setStrokeStyle(2, 0xf5d27a, 0.7);
    this.joyKnob = this.add
      .circle(this.joyOrigin.x, this.joyOrigin.y, 24, 0xf5d27a, 0.65);

    const joyZone = this.add
      .zone(0, height * 0.45, width * 0.45, height * 0.55)
      .setOrigin(0, 0)
      .setInteractive();

    joyZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.joyPointerId !== null) return;
      this.joyPointerId = pointer.id;
      this.joyOrigin = { x: pointer.x, y: pointer.y };
      this.joyBase.setPosition(pointer.x, pointer.y);
      this.joyKnob.setPosition(pointer.x, pointer.y);
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (pointer.id !== this.joyPointerId || !this.inputManager) return;
      const dx = pointer.x - this.joyOrigin.x;
      const dy = pointer.y - this.joyOrigin.y;
      const maxR = 46;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxR);
      const angle = Math.atan2(dy, dx);
      this.joyKnob.setPosition(
        this.joyOrigin.x + Math.cos(angle) * clamped,
        this.joyOrigin.y + Math.sin(angle) * clamped
      );
      const nx = dist > 6 ? (dx / Math.max(dist, maxR)) : 0;
      const ny = dist > 6 ? (dy / Math.max(dist, maxR)) : 0;
      this.inputManager.setTouchVector(nx, ny);
    });

    const releaseJoy = (pointer: Phaser.Input.Pointer) => {
      if (pointer.id !== this.joyPointerId) return;
      this.joyPointerId = null;
      this.joyOrigin = { x: 110, y: height - 105 };
      this.joyBase.setPosition(this.joyOrigin.x, this.joyOrigin.y);
      this.joyKnob.setPosition(this.joyOrigin.x, this.joyOrigin.y);
      this.inputManager?.setTouchVector(0, 0);
    };
    this.input.on('pointerup', releaseJoy);
    this.input.on('pointerupoutside', releaseJoy);

    this.touchContainer.add([this.joyBase, this.joyKnob, joyZone]);

    // Right-side 4 arcade buttons
    const makeBtn = (
      x: number,
      y: number,
      radius: number,
      label: string,
      color: number,
      action: 'melee' | 'ranged' | 'jump' | 'dash'
    ) => {
      const bg = this.add
        .circle(x, y, radius, color, 0.55)
        .setStrokeStyle(2, 0xf5e6c8, 0.8)
        .setInteractive();
      const txt = this.add
        .text(x, y, label, {
          fontFamily: 'monospace',
          fontSize: radius > 30 ? '13px' : '11px',
          color: '#ffffff',
          fontStyle: 'bold',
        })
        .setOrigin(0.5);

      bg.on('pointerdown', () => {
        bg.setFillStyle(color, 0.9);
        this.inputManager?.queueTouchAction(action);
      });
      bg.on('pointerup', () => bg.setFillStyle(color, 0.55));
      bg.on('pointerout', () => bg.setFillStyle(color, 0.55));

      this.touchContainer.add([bg, txt]);
    };

    makeBtn(width - 92, height - 92, 36, 'PEIXEIRA', 0xd9483b, 'melee');
    makeBtn(width - 172, height - 68, 28, 'TIRO', 0xe69f24, 'ranged');
    makeBtn(width - 160, height - 140, 26, 'PULO', 0x3b82c4, 'jump');
    makeBtn(width - 78, height - 170, 26, 'DASH', 0x4ca66b, 'dash');
  }

  public updateHud(snapshot: HudSnapshot): void {
    const { player, style, waveNumber, totalWaves, bannerText, allWavesCompleted } = snapshot;
    const hpRatio = Phaser.Math.Clamp(player.hp / player.maxHp, 0, 1);
    this.hpFill.width = 220 * hpRatio;
    this.hpText.setText(`${player.hp} / ${player.maxHp}`);

    if (allWavesCompleted) {
      this.waveText.setText('ONDAS CONCLUÍDAS');
    } else {
      const displayWave = Math.min(totalWaves, Math.max(1, waveNumber));
      this.waveText.setText(`ONDA ${displayWave} / ${totalWaves}`);
    }

    if (bannerText !== this.lastBannerText) {
      this.lastBannerText = bannerText;
      if (bannerText) {
        this.bannerTextObj.setText(bannerText);
        this.bannerTextObj.setAlpha(1).setScale(1.18);
        this.tweens.add({
          targets: this.bannerTextObj,
          scale: 1,
          duration: 220,
          ease: 'Back.easeOut',
        });
      } else {
        this.tweens.add({
          targets: this.bannerTextObj,
          alpha: 0,
          duration: 240,
        });
      }
    }

    this.gameOverOverlay.setVisible(player.action === 'dead');

    const rankDef = getRankDefinition(style.tier);
    this.rankLetter.setText(style.tier);
    this.rankLetter.setColor(RANK_COLORS[style.tier]);
    this.rankLabel.setText(rankDef.label.toUpperCase());
    this.scoreText.setText(`PONTOS: ${style.totalScore}`);

    if (style.tier !== this.lastRankTier) {
      this.lastRankTier = style.tier;
      this.tweens.add({
        targets: this.rankLetter,
        scale: { from: 1.38, to: 1 },
        duration: 180,
        ease: 'Back.easeOut',
      });
    }

    // Compute progress within current tier
    const idx = STYLE_RANKS.findIndex((r) => r.tier === style.tier);
    const curMin = rankDef.minPoints;
    const nextRank = STYLE_RANKS[idx + 1];
    const nextMin = nextRank ? nextRank.minPoints : style.maxPoints;
    const progress = Phaser.Math.Clamp(
      (style.points - curMin) / Math.max(1, nextMin - curMin),
      0,
      1
    );
    this.styleBarFill.width = 148 * progress;
  }
}
