// Input: keyboard + mouse, in one place. The world asks "is this held?"
// or "was this clicked?" — it never touches a DOM event itself.
// Keys: arrows or WASD to drive, Space to brake, R to restart, P pause,
// M mute, Enter to start. Mouse: every button on the title and results
// screens, and the pause button in the corner.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };
    this.pressed = new Set(); // keys pressed since last consume
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(e.key.toLowerCase());
      this.keys.add(e.key.toLowerCase());
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => { this.keys.clear(); });
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    });
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.clickX = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.clickY = (e.clientY - r.top) * (canvas.height / r.height);
      this.mouse.clicked = true;
    });
  }

  held(...names) {
    return names.some((n) => this.keys.has(n));
  }

  // True once per physical press; the world calls this every frame.
  wasPressed(...names) {
    for (const n of names) {
      if (this.pressed.has(n)) { this.pressed.delete(n); return true; }
    }
    return false;
  }

  // True once per click; returns the click point, or null.
  takeClick() {
    if (!this.mouse.clicked) return null;
    this.mouse.clicked = false;
    return { x: this.mouse.clickX, y: this.mouse.clickY };
  }

  // Driving input for the player car, from the keys currently held.
  drive() {
    return {
      throttle: this.held('arrowup', 'w') ? 1 : 0,
      brake: (this.held('arrowdown', 's') || this.held(' ')) ? 1 : 0,
      steer: (this.held('arrowleft', 'a') ? -1 : 0) + (this.held('arrowright', 'd') ? 1 : 0),
    };
  }

  endFrame() {
    this.pressed.clear();
  }
}
