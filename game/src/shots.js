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
import { rampPoint } from './table.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { EVENT_OVER, PHASE_RAMP } from './world.js';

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
 * Freeze-frame float cleanup for the jackpot cover (staging only — the
 * world.js text generation is untouched, and the live game never runs
 * this). Keep the JACKPOT line if one is live, plus the freshest other
 * text(s), so the cover shows 1-2 focal points instead of a stack of
 * +points/COMBO pairs. Original order is preserved.
 */
function pruneShotTexts(state) {
  if (state.texts.length <= 2) return;
  const jackpot = state.texts.filter((t) => t.text.startsWith('JACKPOT'));
  const others = state.texts.filter((t) => !t.text.startsWith('JACKPOT'));
  others.sort((a, b) => b.life - a.life);
  const keep = new Set([
    ...jackpot.slice(0, 1),
    ...others.slice(0, jackpot.length > 0 ? 1 : 2),
  ]);
  state.texts = state.texts.filter((t) => keep.has(t));
}

/**
 * Set `world` to the named scene (start, play or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */

/**
 * v9: impact freeze for the jackpot cover (staging only — the world.js
 * text generation is untouched, and the live game never runs this). The
 * golden frame freezes mid-ramp long after the 5th jackpot paid, so its
 * natural flash has decayed to nothing; re-light the hit so the still
 * reads as an impact, not a coast:
 * - state.flash back to 0.7 (the gold wash, same level as the +20-step
 *   fallback frame's 0.67) and ramp.flash to 0.5 (full burst ring + 10
 *   sparks at the mouth, and the ball impact ring in render.js);
 * - rebuild the trail along the ramp behind the ball (rampPoint,
 *   oldest first) so the ride reads as a heavy, fast streak instead of
 *   a lone dot. Numbers (score/combo/jackpots) are untouched — all real.
 */
function stageImpactFreeze(state) {
  state.flash = 0.7;
  state.table.ramp.flash = 0.5;
  const t0 = Math.max(0, state.rampT - 0.28);
  const trail = [];
  for (let i = 0; i < 14; i += 1) {
    const p = rampPoint(t0 + ((state.rampT - t0) * i) / 13);
    trail.push({ x: p.x, y: p.y });
  }
  state.trail = trail;
}

/**
 * v8.1: cover-frame float placement (staging only — the world.js text
 * generation is untouched, and the live game never runs this). The
 * golden frame's two kept texts spawn at the ramp mouth (868, ~237/263),
 * where they sit on the ramp band's right edge, squeezed between the
 * band and the right wall. Re-centre the pair in the table's open
 * middle (640, 392/418): clear of the ramp band (~200px), the ball, the
 * bumper cluster (78px below the cyan bumper), the starburst rays
 * (16px below the lowest ray tip), the target bank (27px above the
 * middle target) and every rollover lamp. The pair keeps its 26px
 * vertical spacing and original order (COMBO above +points).
 */
function placeShotTexts(state) {
  const combo = state.texts.find((t) => t.text.startsWith('COMBO'));
  const points = state.texts.find((t) => t.text.startsWith('+'));
  if (combo) { combo.x = 640; combo.y = 392; }
  if (points) { points.x = 640; points.y = 418; }
}
export function stageShot(name, world) {
  world.reset('arcade');
  if (name !== 'play' && name !== 'end' && name !== 'jackpot') {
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
      // v8: 15000 keeps the same frame family as the v7 1500 threshold
      // under the x10 score rescale.
      if (s.phase === 'play' && s.score >= 15000 && s.ball.y < 450 && (bumperLit || s.texts.length > 0)) {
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

  if (name === 'jackpot') {
    // v10: golden cover frame — the first MULTIPLIER x2 ramp ride of a
    // strong game. The predicate is deterministic per seed: multiplier
    // exactly x2 (one bank completed on this ball, so MISSIONS reads
    // TARGET BANK DONE xN with two pink pips lit), 5+ jackpots already
    // won, ball mid-ramp (rampT 0.2-0.3). Seed 3 freezes at ~3,588,750 /
    // COMBO x35 / WON x5 / DONE x9 — the bank rule's closed-loop
    // evidence (x2 + DONE) in the same frame as a big score, instead of
    // the v7-v9 cover where the multiplier always read x1. The x2
    // window recurs every ball (the multiplier resets on drain), so the
    // jp>=5 gate picks the late, strong window rather than the first
    // bank of ball 1 (~186k). Two older attempts follow for seeds that
    // never reach it.
    // v11: this predicate no longer fires on any seed (probe-v11-x2hunt /
    // probe-v11-x2best): the right target now sits on the rising lane,
    // banks complete so fast that by jackpot 5 the multiplier on the
    // ball is x3-x5, never x2 at a ramp ride. The best literal-x2 frame
    // anywhere in the staged stream is 892750 / WON x3 / DONE x4
    // (seed 2, game 4) — a cover regression, so it was NOT chased.
    // The v11 cover comes from golden(5) below, seed 6: 4108750 /
    // MULTIPLIER x5 / COMBO x130 / WON x5 / DONE x12 — same evidence,
    // one multiplier step higher. The predicate stays: it is the
    // honest "first step off x1" frame and may fire again if bank
    // pacing changes.
    // Note: MULTIPLIER x3-x5 is reachable too (4 banks on one ball), but
    // x2 is the frame the review asked for — the first step off x1 — and
    // it is the one that recurs most often.
    // v9: the freeze also re-lights the impact (stageImpactFreeze) —
    // gold wash + ramp burst + heavy trail — so the still shows the hit.
    const GOLD_LIMIT_SECONDS = 240;
    const goldenX2 = () => {
      world.startGame('arcade');
      const pilot = createPilot(0.9);
      for (let elapsed = 0; elapsed < GOLD_LIMIT_SECONDS; elapsed += STEP) {
        const ev = world.step(STEP, pilotInput(pilot, world.state, STEP));
        const s = world.state;
        if (s.multiplier === 2 && s.jackpotCount >= 5 && s.phase === PHASE_RAMP && s.rampT >= 0.2 && s.rampT <= 0.3) {
          pruneShotTexts(s);
          placeShotTexts(s);
          stageImpactFreeze(s); // v9: freeze the hit, not the coast
          return true;
        }
        if (ev === EVENT_OVER || s.phase === 'over') return false;
      }
      return false;
    };
    const golden = (minJp) => {
      world.startGame('arcade');
      const pilot = createPilot(0.9);
      for (let elapsed = 0; elapsed < GOLD_LIMIT_SECONDS; elapsed += STEP) {
        const ev = world.step(STEP, pilotInput(pilot, world.state, STEP));
        const s = world.state;
        const lit = s.table.rollovers.filter((r) => r.lit).length;
        if (s.jackpotCount >= minJp && lit >= 3 && s.phase === PHASE_RAMP && s.rampT >= 0.2 && s.rampT <= 0.3) {
          pruneShotTexts(s);
          placeShotTexts(s);
          stageImpactFreeze(s); // v9: freeze the hit, not the coast
          return true;
        }
        if (ev === EVENT_OVER || s.phase === 'over') return false;
      }
      return false;
    };
    if (!goldenX2() && !golden(5) && !golden(1)) {
      // Legacy fallback: first jackpot +20 steps (v7 round-1 cover).
      world.startGame('arcade');
      const pilot = createPilot(0.9);
      // Play until the first JACKPOT pays out, then freeze 20 steps (0.33s)
      // later: the ball is on the ramp (888,334 on 7 of 8 seeds), the ramp
      // flash is at full 0.5 with its spark burst, the gold wash is still
      // strong (flash 0.67), the JACKPOT! banner is up and the floating
      // "JACKPOT +50000" text is in the air — the table's big moment, with
      // the whole table still visible (no overlay card). Probe-verified in
      // Node across seeds 1-8 (probe-v7b): +20 is the sweet spot; +10 has
      // the ball lower and no ramp flash yet, +30+ fades the flash and the
      // sparks. If the game ends first (should not happen: the first
      // jackpot lands at 12-21s on every seed), restart and keep going.
      const JACKPOT_FREEZE_STEPS = 20;
      const JACKPOT_LIMIT_SECONDS = 120;
      let frozen = false;
      for (let elapsed = 0; elapsed < JACKPOT_LIMIT_SECONDS && !frozen; elapsed += STEP) {
        const hadJackpot = world.state.jackpotCount >= 1;
        world.step(STEP, pilotInput(pilot, world.state, STEP));
        if (world.state.jackpotCount >= 1 && !hadJackpot) {
          for (let i = 0; i < JACKPOT_FREEZE_STEPS; i += 1) {
            world.step(STEP, pilotInput(pilot, world.state, STEP));
          }
          pruneShotTexts(world.state);
          placeShotTexts(world.state);
          stageImpactFreeze(world.state); // v9: same freeze as the golden path
          frozen = true;
        }
        if (world.state.phase === 'over') {
          world.startGame('arcade');
          pilot.plungerHoldTime = 0;
          pilot.plungerReleased = false;
        }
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
