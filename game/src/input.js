// Keyboard and pointer input for a pinball table. Held keys (or a held mouse
// button on one half of the screen) drive the flippers; one-shot presses
// (start, restart, pause, difficulty) are queued as bit flags and taken once
// by the loop, so a press between two frames is never lost or counted twice.
// Space doubles as the plunger: hold to charge, release to launch.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_DIFF_ARCADE = 8;
export const ACTION_DIFF_PRO = 16;

const LEFT_KEYS = new Set(['KeyZ', 'ArrowLeft']);
const RIGHT_KEYS = new Set(['KeyM', 'ArrowRight', 'Slash']);
const PLUNGER_KEYS = new Set(['Space', 'ArrowDown']);
const CONFIRM_KEYS = new Set(['Enter']);
const PAUSE_KEYS = new Set(['KeyP', 'Escape']);
const RESTART_KEYS = new Set(['KeyR']);
const DIFF_ARCADE_KEYS = new Set(['Digit1']);
const DIFF_PRO_KEYS = new Set(['Digit2', 'KeyD']);

export function createInput(target) {
  let left = false;
  let right = false;
  let plunger = false;
  let actions = 0;
  // The last pointer position, in canvas CSS pixels, for title-screen buttons.
  let pointer = { x: 0, y: 0, down: false };
  let pointerSide = null; // 'left' | 'right' while a pointer is held

  window.addEventListener('keydown', (event) => {
    if (LEFT_KEYS.has(event.code)) left = true;
    else if (RIGHT_KEYS.has(event.code)) right = true;
    else if (PLUNGER_KEYS.has(event.code)) {
      plunger = true;
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (CONFIRM_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (DIFF_ARCADE_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_DIFF_ARCADE;
    } else if (DIFF_PRO_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_DIFF_PRO;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT_KEYS.has(event.code)) left = false;
    else if (RIGHT_KEYS.has(event.code)) right = false;
    else if (PLUNGER_KEYS.has(event.code)) plunger = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    plunger = false;
    pointerSide = null;
  });

  function pointerSideFor(clientX) {
    const rect = target.getBoundingClientRect();
    return clientX - rect.left < rect.width / 2 ? 'left' : 'right';
  }

  target.addEventListener('pointerdown', (event) => {
    pointer = { x: event.clientX, y: event.clientY, down: true };
    pointerSide = pointerSideFor(event.clientX);
    if (pointerSide === 'left') left = true;
    else right = true;
    // A click is also a confirm (start / play again), and a plunger press
    // when the ball is waiting in the shooter lane.
    actions |= ACTION_CONFIRM;
    event.preventDefault();
  });
  target.addEventListener('pointerup', (event) => {
    pointer.down = false;
    if (pointerSide === 'left') left = false;
    else if (pointerSide === 'right') right = false;
    pointerSide = null;
    event.preventDefault();
  });
  target.addEventListener('pointercancel', () => {
    left = false;
    right = false;
    pointerSide = null;
  });

  return {
    /** Held flipper state, as the world reads it each step. */
    flipperState() {
      return { left, right };
    },
    /** Is the plunger key (or Space) held right now? */
    plungerHeld() {
      return plunger;
    },
    /** Where the last pointer press landed, in canvas CSS pixels. */
    pointer() {
      return pointer;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
