// Keyboard + touch input. Touch widgets live in main.ts and feed this class.

const MOVE_KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};
const ATTACK_KEYS = new Set(['KeyJ', 'Space', 'KeyZ']);
const DASH_KEYS = new Set(['KeyK', 'ShiftLeft', 'ShiftRight', 'KeyX']);

export class Input {
  enabled = false;
  private keys = new Set<string>();
  private joyX = 0;
  private joyY = 0;
  private touchAttack = false;
  private dashQueued = false;

  constructor() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.enabled) return;
    if (e.code in MOVE_KEYS || ATTACK_KEYS.has(e.code) || DASH_KEYS.has(e.code)) {
      e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (DASH_KEYS.has(e.code)) this.dashQueued = true;
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.touchAttack = false;
  };

  clear(): void {
    this.keys.clear();
    this.joyX = 0;
    this.joyY = 0;
    this.touchAttack = false;
    this.dashQueued = false;
  }

  setJoystick(x: number, y: number): void {
    this.joyX = x;
    this.joyY = y;
  }

  setTouchAttack(down: boolean): void {
    this.touchAttack = down;
  }

  get attackHeld(): boolean {
    if (!this.enabled) return false;
    if (this.touchAttack) return true;
    for (const code of this.keys) {
      if (ATTACK_KEYS.has(code)) return true;
    }
    return false;
  }

  queueDash(): void {
    if (this.enabled) this.dashQueued = true;
  }

  consumeDash(): boolean {
    if (!this.enabled) {
      this.dashQueued = false;
      return false;
    }
    const v = this.dashQueued;
    this.dashQueued = false;
    return v;
  }

  /** Returns a movement vector with length 0..1. Keyboard input overrides touch. */
  getMove(): { x: number; y: number } {
    if (!this.enabled) return { x: 0, y: 0 };
    let kx = 0;
    let ky = 0;
    for (const code of this.keys) {
      const dir = MOVE_KEYS[code];
      if (dir) {
        kx += dir[0];
        ky += dir[1];
      }
    }
    const klen = Math.hypot(kx, ky);
    if (klen > 0) return { x: kx / klen, y: ky / klen };
    return { x: this.joyX, y: this.joyY };
  }
}
