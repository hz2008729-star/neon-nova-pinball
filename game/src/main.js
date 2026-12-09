// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the random pattern. ?shot=start|play|end|jackpot (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
// ?shot=jackpot freezes on a golden frame: MULTIPLIER x2 + 5 jackpots won
// with the ball mid-ramp (seed 3: ~3588750 / COMBO x35 / WON x5 / DONE x9),
// falling back to the 5-jackpot "one letter to go" ride, then the first
// JACKPOT payout +20 steps (0.33s) on seeds that never reach it.
// v11: the x2 predicate no longer fires on any seed — banks complete so
// fast now that by jackpot 5 the multiplier is past x2 (probe-v11-x2best:
// the best literal-x2 frame anywhere is 892750 / WON x3 / DONE x4, a
// cover regression). The cover now comes from the golden(5) fallback,
// seed 6: 4108750 / MULTIPLIER x5 / COMBO x130 / WON x5 / DONE x12 —
// the raised-multiplier evidence, one step higher than v10's x2.
// ?demo=1 plays a full game with the autopilot (ff=N fast-forwards N steps a frame) and
// exposes window.__match for the playtest harness.
import { BEST_KEY, FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_OVER } from './world.js';
import { ACTION_CONFIRM, ACTION_DIFF_ARCADE, ACTION_DIFF_PRO, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createPilot, pilotInput, stageShot } from './shots.js';
import { ensureAudio, playSound } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

/** Difficulty buttons on the title screen, in logical coordinates. */
const DIFF_BUTTONS = [
  { key: 'arcade', x1: 986, x2: 1114, y1: 524, y2: 568 },
  { key: 'pro', x1: 1126, x2: 1254, y1: 524, y2: 568 },
];

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const demo = params.get('demo') === '1';
const ff = Math.max(1, Math.min(20, Number.parseInt(params.get('ff') ?? '1', 10) || 1));
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
// v3: ?skill=N steers the demo autopilot (0..1, default 0.9), so a weak
// pilot's full game can be verified in the browser too, not just in Node.
const skillParam = Number.parseFloat(params.get('skill') ?? '0.9');
const skill = Number.isFinite(skillParam) ? Math.max(0, Math.min(1, skillParam)) : 0.9;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed), 'arcade');
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      window.__shotInfo = {
        screen: scene.screen,
        phase: world.state.phase,
        score: world.state.score,
        jackpots: world.state.jackpotCount,
        maxCombo: world.state.stats.maxCombo,
        ballsLeft: world.state.ballsLeft,
        ball: { x: Math.round(world.state.ball.x), y: Math.round(world.state.ball.y) },
        texts: world.state.texts.map((t) => t.text),
      };
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let difficulty = 'arcade';
  let accumulator = 0;
  let last = performance.now();
  let prevPlungerHeld = false;
  const pilot = demo ? createPilot(skill) : null;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each drain.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    ensureAudio();
    world.startGame(difficulty);
    screen = SCREEN_PLAY;
    announce(`Playing Neon Nova Pinball on ${difficulty}. 3 balls.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  /** Logical playfield coordinates of the last pointer press, or null. */
  function pointerLogical() {
    const p = input.pointer();
    if (!p.down && !p.x) return null;
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return { x: (p.x - rect.left - ox) / scale, y: (p.y - rect.top - oy) / scale };
  }

  function handleActions() {
    const actions = input.takeActions();
    const pointer = pointerLogical();
    let diffClicked = null;
    if (pointer) {
      for (const button of DIFF_BUTTONS) {
        if (pointer.x >= button.x1 && pointer.x <= button.x2 && pointer.y >= button.y1 && pointer.y <= button.y2) {
          diffClicked = button.key;
        }
      }
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_DIFF_ARCADE) difficulty = 'arcade';
      if (actions & ACTION_DIFF_PRO) difficulty = 'pro';
      if (diffClicked) {
        difficulty = diffClicked;
        playSound('click');
        return; // Picking a difficulty is not starting the game.
      }
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
    } else if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function drainSounds() {
    const events = world.state.events;
    for (const event of events) playSound(event);
    events.length = 0;
  }

  function step() {
    let events = 0;
    if (screen === SCREEN_TITLE) {
      const idle = { left: false, right: false, plungerHeld: false, plungerReleased: false, confirm: false, restart: false, diffArcade: false, diffPro: false };
      world.step(STEP, idle);
      return;
    }
    const flipper = input.flipperState();
    const held = input.plungerHeld();
    const stepInput = demo
      ? pilotInput(pilot, world.state, STEP)
      : {
          left: flipper.left,
          right: flipper.right,
          plungerHeld: held,
          plungerReleased: prevPlungerHeld && !held,
          confirm: false,
          restart: false,
          diffArcade: false,
          diffPro: false,
        };
    prevPlungerHeld = held;
    events = world.step(STEP, stepInput);
    drainSounds();
    if (events & EVENT_OVER) endGame();
    else if (world.state.phase === 'serve' && world.state.banner) announce(world.state.banner.text);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      if (demo) {
        // Fast-forward: run ff steps every frame regardless of wall time,
        // so a demo game finishes in seconds, not minutes.
        for (let steps = 0; steps < ff && (screen === SCREEN_TITLE || screen === SCREEN_PLAY); steps += 1) step();
        accumulator = 0;
      } else {
        while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
          step();
          accumulator -= STEP;
        }
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the ball drain unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // The playtest harness reads this to know when a demo game is over.
  window.__match = {
    screen: () => screen,
    phase: () => world.state.phase,
    score: () => world.state.score,
    clock: () => Math.round(world.state.time * 10) / 10,
    ballsLeft: () => world.state.ballsLeft,
    stats: () => ({ ...world.state.stats }),
  };

  if (demo) startGame();
  announce('Neon Nova Pinball. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
