import Phaser from 'phaser';
import { InputState } from '../../core/types';

export interface VirtualTouchActions {
  melee: boolean;
  ranged: boolean;
  jump: boolean;
  dash: boolean;
}

export class InputManager {
  private scene: Phaser.Scene;
  private keys: {
    w: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    j: Phaser.Input.Keyboard.Key;
    z: Phaser.Input.Keyboard.Key;
    k: Phaser.Input.Keyboard.Key;
    x: Phaser.Input.Keyboard.Key;
    space: Phaser.Input.Keyboard.Key;
    shift: Phaser.Input.Keyboard.Key;
    l: Phaser.Input.Keyboard.Key;
  } | null = null;

  public touchMoveX = 0;
  public touchMoveY = 0;
  private touchQueued: VirtualTouchActions = {
    melee: false,
    ranged: false,
    jump: false,
    dash: false,
  };

  public isTouchDevice: boolean;
  public showTouchControls: boolean;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    this.showTouchControls = this.isTouchDevice;

    const kb = this.scene.input.keyboard;
    if (kb) {
      this.keys = {
        w: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
        a: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
        s: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
        d: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
        up: kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
        down: kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
        left: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
        right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
        j: kb.addKey(Phaser.Input.Keyboard.KeyCodes.J),
        z: kb.addKey(Phaser.Input.Keyboard.KeyCodes.Z),
        k: kb.addKey(Phaser.Input.Keyboard.KeyCodes.K),
        x: kb.addKey(Phaser.Input.Keyboard.KeyCodes.X),
        space: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
        shift: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
        l: kb.addKey(Phaser.Input.Keyboard.KeyCodes.L),
      };
    }
  }

  public queueTouchAction(action: keyof VirtualTouchActions): void {
    this.touchQueued[action] = true;
  }

  public setTouchVector(nx: number, ny: number): void {
    this.touchMoveX = Phaser.Math.Clamp(nx, -1, 1);
    this.touchMoveY = Phaser.Math.Clamp(ny, -1, 1);
  }

  public sampleInput(): InputState {
    let moveX = this.touchMoveX;
    let moveY = this.touchMoveY;
    let meleeJustPressed = this.touchQueued.melee;
    let rangedJustPressed = this.touchQueued.ranged;
    let jumpJustPressed = this.touchQueued.jump;
    let dashJustPressed = this.touchQueued.dash;

    this.touchQueued.melee = false;
    this.touchQueued.ranged = false;
    this.touchQueued.jump = false;
    this.touchQueued.dash = false;

    if (this.keys) {
      const kbLeft = this.keys.a.isDown || this.keys.left.isDown;
      const kbRight = this.keys.d.isDown || this.keys.right.isDown;
      const kbUp = this.keys.w.isDown || this.keys.up.isDown;
      const kbDown = this.keys.s.isDown || this.keys.down.isDown;

      const kbX = (kbRight ? 1 : 0) - (kbLeft ? 1 : 0);
      const kbY = (kbDown ? 1 : 0) - (kbUp ? 1 : 0);

      if (kbX !== 0) moveX = kbX;
      if (kbY !== 0) moveY = kbY;

      if (
        Phaser.Input.Keyboard.JustDown(this.keys.j) ||
        Phaser.Input.Keyboard.JustDown(this.keys.z)
      ) {
        meleeJustPressed = true;
      }
      if (
        Phaser.Input.Keyboard.JustDown(this.keys.k) ||
        Phaser.Input.Keyboard.JustDown(this.keys.x)
      ) {
        rangedJustPressed = true;
      }
      if (Phaser.Input.Keyboard.JustDown(this.keys.space)) {
        jumpJustPressed = true;
      }
      if (
        Phaser.Input.Keyboard.JustDown(this.keys.shift) ||
        Phaser.Input.Keyboard.JustDown(this.keys.l)
      ) {
        dashJustPressed = true;
      }
    }

    return {
      moveX,
      moveY,
      meleeJustPressed,
      rangedJustPressed,
      jumpJustPressed,
      dashJustPressed,
    };
  }
}
