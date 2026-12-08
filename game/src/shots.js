// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh world, steered by a simple autopilot, so the
// frame is what a real game looks like and the same seed always gives the
// same frame. The autopilot is also the demo driver the playtest harness
// uses (?demo=1) to play a full game to GAME OVER.
//
// The pilot watches the ball: when it falls toward a flipper it decides once
// whether to flip (a good pilot almost always does, a sloppy one often
// doesn't), and it charges the plunger for half a second before launching.
import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 3;
const PLAY_TIMEOUT_SECONDS = 90;
const END_LIMIT_SECONDS = 600;

/** A fresh pilot. `skill` is the chance it flips when a ball comes down. */
export function createPilot(skill) {
  return {
    skill,
    prevY: 0,
    planLeft: false,
    planRight: false,
    decided: false,
    plungerHoldTime: 0,
    plungerReleased: false,
    confirmSent: false,
  };
}

/**
 * One step of pilot input for the world. Returns the same shape the real
 * input produces: { left, right, plungerHeld, plungerReleased, confirm,
 * restart, diffArcade, diffPro }.
 */
export function pilotInput(pilot, state, dt) {
  const input = {
    left: false,
    right: false,
    plungerHeld: false,
    plungerReleased: false,
    confirm: false,
    restart: false,
    diffArcade: false,
    diffPro: false,
  };
  const ball = state.ball;
  if (state.phase === 'title' || state.phase === 'over') {
    if (!pilot.confirmSent) {
      input.confirm = true;
      pilot.confirmSent = true;
    }
    return input;
  }
  if (state.phase === 'serve') {
    // A fresh serve (after a drain) must re-arm the plunger: the release flag
    // from the previous ball would otherwise leave the ball parked forever.
    if (pilot.plungerReleased) {
      pilot.plungerHoldTime = 0;
      pilot.plungerReleased = false;
    }
    pilot.plungerHoldTime += dt;
    if (pilot.plungerHoldTime < 0.5) {
      input.plungerHeld = true;
    } else if (!pilot.plungerReleased) {
      input.plungerReleased = true;
      pilot.plungerReleased = true;
    }
    return input;
  }
  if (state.phase !== 'play') return input;

  // Decide once, as the ball crosses y=620 falling, whether to flip at all.
  // The flip itself waits until the ball is right over a flipper (y>630):
  // flipping too early leaves the flipper already up when the ball arrives,
  // and the ball just rolls off it into the drain.
  if (ball.vy > 0 && pilot.prevY <= 620 && ball.y > 620) {
    const roll = state.random();
    pilot.planLeft = roll < pilot.skill;
    pilot.planRight = roll < pilot.skill;
    pilot.decided = true;
  }
  pilot.prevY = ball.y;
  if (ball.y < 560) pilot.decided = false;

  if (pilot.decided && ball.vy > 40 && ball.y > 630) {
    // One flipper only: the one the ball is over. Flipping both at once
    // opens the drain gap wide and drops a centred ball straight through.
    if (ball.x <= 640 && ball.x > 420 && pilot.planLeft) input.left = true;
    else if (ball.x > 640 && ball.x < 860 && pilot.planRight) input.right = true;
  }
  return input;
}

function simulate(world, pilot, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, pilotInput(pilot, world.state, STEP));
    if (events) return events;
  }
  return 0;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset('arcade');
  if (name !== 'play' && name !== 'end') {
    // Title: a few seconds of attract mode, bumpers twinkling, ball parked.
    world.state.phase = 'title';
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      world.step(STEP, { left: false, right: false, plungerHeld: false, plungerReleased: false, confirm: false, restart: false, diffArcade: false, diffPro: false });
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }

  if (name === 'play') {
    world.startGame('arcade');
    const pilot = createPilot(0.9);
    // Play until the frame is worth showing: a real score, the ball high on
    // the table, a bumper lit up recently, some floating text in the air.
    for (let elapsed = 0; elapsed < PLAY_TIMEOUT_SECONDS; elapsed += STEP) {
      world.step(STEP, pilotInput(pilot, world.state, STEP));
      const s = world.state;
      const bumperLit = s.table.bumpers.some((b) => b.flash > 0.1);
      if (s.phase === 'play' && s.score >= 1500 && s.ball.y < 450 && (bumperLit || s.texts.length > 0)) {
        break;
      }
      if (s.phase === 'over') {
        // A great pilot still loses eventually; restart and keep going.
        world.startGame('arcade');
        pilot.plungerHoldTime = 0;
        pilot.plungerReleased = false;
      }
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }

  // End: a middling pilot plays until the last ball drains, so the
  // game-over card shows a real game with a jackpot in it (v3: was 0.22,
  // whose card always read Jackpots 0).
  world.startGame('arcade');
  const pilot = createPilot(0.6);
  for (let elapsed = 0; elapsed < END_LIMIT_SECONDS; elapsed += STEP) {
    // (No pilot reset here: pilotInput re-arms the plunger itself when a new
    // serve begins. Resetting it every step would leave the ball parked in
    // the shooter lane forever and the game would never be played.)
    if (world.step(STEP, pilotInput(pilot, world.state, STEP))) break;
  }
  if (world.state.phase !== 'over') {
    // Safety net: the frame must be a game-over screen.
    world.state.phase = 'over';
  }
  return { screen: SCREEN_OVER, best: world.state.score };
}
