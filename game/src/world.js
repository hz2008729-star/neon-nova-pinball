// The game's rules and state, with no drawing and no browser in it: the ball,
// the flippers, the bumpers, targets, rollovers, spinner and ramp, scoring,
// combos, multipliers, the jackpot, ball save and the three-ball game.
// step() advances one fixed step and returns EVENT_* flags, so the caller can
// react without the world knowing about screens or sound. Sounds and floating
// text are queued on state.events / state.texts for the caller to consume.
// Nothing here allocates after createWorld returns, apart from those queues.
import {
  BALL, BALLS_PER_GAME, BUMPER, COMBO, DIFFICULTY, FLIPPER, JACKPOT, MULTIPLIER,
  PLUNGER, RAMP, ROLLOVER, SLING, SPINNER, STEP, TABLE, TARGET,
} from './config.js';
import { capSpeed, collideCircle, collideFlipper, collideSegment, flipperTip, integrateBall, moveFlipper } from './physics.js';
import { createTable, rampPoint } from './table.js';

export const EVENT_OVER = 1;

const PHASE_TITLE = 'title';
const PHASE_COUNTDOWN = 'countdown';
const PHASE_SERVE = 'serve';
const PHASE_PLAY = 'play';
const PHASE_RAMP = 'ramp';
const PHASE_OVER = 'over';

function parkBall(state) {
  state.ball.x = state.table.plunger.x;
  state.ball.y = state.table.plunger.restY;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.trail.length = 0;
}

export function createWorld(random, difficultyKey = 'arcade') {
  const state = {
    random,
    difficultyKey,
    phase: PHASE_TITLE,
    time: 0,
    score: 0,
    ballsLeft: BALLS_PER_GAME,
    ballNumber: 1,
    multiplier: 1,
    combo: 0,
    comboTimer: 0,
    jackpotCount: 0,
    jackpotRearm: 0, // seconds after a jackpot during which N-O-V-A cannot relight
    comboLettersThisBall: 0, // v3: letters earned from combo milestones this ball (max 1)
    saveTimer: 0,
    savesUsed: 0, // Ball save works twice per ball: the second save re-arms a full window.
    countdownT: 0,
    countdownShown: 4,
    ballStartT: 0, // game time the current ball was launched, for ball-life stats
    plungerCharge: 0,
    rampT: 0,
    rampFrom: null,
    shake: 0,
    flash: 0,
    stuckTimer: 0,
    ball: { x: PLUNGER.x, y: PLUNGER.restY, vx: 0, vy: 0, r: BALL.radius },
    prevBallX: PLUNGER.x,
    table: createTable(),
    trail: [],
    texts: [],
    events: [],
    banner: null,
    stats: { bumperHits: 0, rampHits: 0, jackpots: 0, banks: 0, maxCombo: 0, ballDurations: [] },
  };
  parkBall(state);

  function addText(x, y, text, color = '#eef1ff', size = 20) {
    if (state.texts.length > 24) state.texts.shift();
    // v3: keep floating texts from stacking on each other — a new text that
    // would land on a live one is nudged up (with a small sideways step)
    // until it has clear air, so a burst of hits stays readable.
    // v8: the same nudge also steers clear of the N-O-V-A rollover lamps.
    // Texts rise 32px/s after spawning, so a sling-hit COMBO spawned just
    // below the lamp row (y ~574) used to drift straight up through the N
    // lamp (y 545) and sit on it (play frame, seed 1). A text spawning
    // within a lamp's box is nudged up past the lamp row instead; rising
    // then carries it away from the lamps, never through them.
    let nx = x;
    let ny = y;
    let tries = 0;
    const hitsLamp = (px, py) => state.table.rollovers.some(
      (r) => Math.abs(r.x - px) < 62 && Math.abs(r.y - py) < 34,
    );
    while (tries < 4 && (state.texts.some(
      (t) => Math.abs(t.x - nx) < 110 && Math.abs(t.y - ny) < (size + t.size) / 2 + 6,
    ) || hitsLamp(nx, ny))) {
      tries += 1;
      ny -= 28;
      nx = x + (tries % 2 === 0 ? 14 : -14);
    }
    state.texts.push({ x: nx, y: ny, text, color, size, life: 1 });
  }

  function addScore(base, x, y, label) {
    if (state.comboTimer > 0) state.combo += 1;
    else state.combo = 1;
    state.comboTimer = COMBO.window;
    if (state.combo > state.stats.maxCombo) state.stats.maxCombo = state.combo;
    const bonus = COMBO.stepBonus * (state.combo - 1);
    const points = base * state.multiplier + bonus;
    state.score += points;
    // v3: combo milestones light N-O-V-A letters, so a weak player who
    // chains hits still earns the jackpot chase. Milestones at every
    // multiple of 5 (x5, x10, x15, ...): measured on v2, a sloppy pilot
    // peaks at x7–x13 a ball and lights only 1–2 letters a game, so an
    // x10-only rung would almost never fire for them (0–1 times a game)
    // and never complete the set. One letter per ball at most, and nothing
    // lights while the jackpot is rearming, so a strong pilot cannot farm it.
    if (state.combo >= 5 && state.combo % 5 === 0 && state.comboLettersThisBall < 1) {
      const lit = lightNextLetter();
      if (lit) {
        state.comboLettersThisBall += 1;
        addText(lit.x, lit.y - 24, lit.letter, '#ffc93c', 20);
      }
    }
    addText(x, y, `+${points}`, '#ffc93c', 20);
    if (state.combo >= 3) addText(x, y - 26, `COMBO x${state.combo}`, '#22e6ff', 16);
    else if (label) addText(x, y - 26, label, '#8b93c3', 14);
    return points;
  }

  function showBanner(text, seconds = 1.6, color = '#ffc93c') {
    state.banner = { text, timer: seconds, color };
  }

  /** Pay out the jackpot and reset the N-O-V-A lights for the next chase. */
  function awardJackpot() {
    state.score += JACKPOT;
    state.jackpotCount += 1;
    state.stats.jackpots += 1;
    state.flash = 1;
    state.shake = 0.5;
    addText(640, 300, `JACKPOT +${JACKPOT}`, '#ffc93c', 34);
    showBanner('JACKPOT!', 2.2, '#ffc93c');
    state.events.push('jackpot');
    state.jackpotRearm = 15; // the lights recharge before the next chase can start
    for (const r of state.table.rollovers) r.lit = false;
  }

  /**
   * Light one N-O-V-A letter — the `specific` rollover, or the next unlit
   * one — and pay the jackpot if that completes the set. Nothing lights
   * while the jackpot is rearming. Returns the letter that was lit, or
   * null when nothing could light. Rollover passes, the target bank and
   * the combo milestones all light letters through here, so the "find the
   * next dark letter, light it, complete the set" rule lives in one place.
   */
  function lightNextLetter(specific) {
    if (state.jackpotRearm > 0) return null;
    const target = specific ?? state.table.rollovers.find((r) => !r.lit);
    if (!target || target.lit) return null;
    target.lit = true;
    if (state.table.rollovers.every((r) => r.lit)) awardJackpot();
    return target;
  }

  function serveBall(message) {
    state.phase = PHASE_SERVE;
    state.plungerCharge = 0;
    parkBall(state);
    if (message) showBanner(message);
  }

  function drainBall() {
    if (state.saveTimer > 0 && state.savesUsed < 2) {
      state.savesUsed += 1;
      state.events.push('save');
      showBanner('BALL SAVED', 1.6, '#39ff88');
      serveBall();
      return;
    }
    state.events.push('drain');
    // Record how long this ball lived (launch to loss; a ball save keeps
    // the same ball going, so the clock keeps running through it).
    if (state.ballStartT > 0) {
      state.stats.ballDurations.push(Math.round((state.time - state.ballStartT) * 10) / 10);
      state.ballStartT = 0;
    }
    state.ballsLeft -= 1;
    state.savesUsed = 0;
    state.comboLettersThisBall = 0; // a new ball gets its own combo-letter allowance
    state.multiplier = 1;
    state.combo = 0;
    state.comboTimer = 0;
    // v2: N-O-V-A lights now persist across balls — losing a ball no longer
    // wipes the jackpot chase, so a game usually completes the set.
    if (state.ballsLeft <= 0) {
      state.texts.length = 0; // no floating score text left over the game-over card
      state.banner = null;
      state.phase = PHASE_OVER;
      state.events.push('gameover');
      return EVENT_OVER;
    }
    state.ballNumber = BALLS_PER_GAME - state.ballsLeft + 1;
    serveBall(`BALL ${state.ballNumber}`);
    return 0;
  }

  function reset(difficulty) {
    state.difficultyKey = difficulty;
    const tuning = DIFFICULTY[difficulty];
    for (const flipper of state.table.flippers) flipper.flipSpeed = FLIPPER.flipSpeed * tuning.flipperPower;
    state.score = 0;
    state.ballsLeft = BALLS_PER_GAME;
    state.ballNumber = 1;
    state.multiplier = 1;
    state.combo = 0;
    state.comboTimer = 0;
    state.jackpotCount = 0;
    state.jackpotRearm = 0;
    state.comboLettersThisBall = 0;
    state.saveTimer = 0;
    state.savesUsed = 0;
    state.plungerCharge = 0;
    state.rampT = 0;
    state.shake = 0;
    state.flash = 0;
    state.stuckTimer = 0;
    state.ballStartT = 0;
    state.time = 0;
    state.texts.length = 0;
    state.events.length = 0;
    state.banner = null;
    state.stats = { bumperHits: 0, rampHits: 0, jackpots: 0, banks: 0, maxCombo: 0, ballDurations: [] };
    state.table = createTable();
    for (const flipper of state.table.flippers) flipper.flipSpeed = FLIPPER.flipSpeed * tuning.flipperPower;
    state.phase = PHASE_COUNTDOWN;
    state.countdownT = 1.8;
    state.countdownShown = 4;
    parkBall(state);
  }

  function launchBall() {
    const power = PLUNGER.minPower + (PLUNGER.maxPower - PLUNGER.minPower) * state.plungerCharge;
    state.ball.vy = -power;
    state.ball.vx = 0;
    state.plungerCharge = 0;
    // Only the first launch of a ball starts its life clock; a re-serve
    // after a ball save keeps the same ball (and clock) going.
    if (!state.ballStartT) state.ballStartT = state.time;
    state.phase = PHASE_PLAY;
    const saveSeconds = DIFFICULTY[state.difficultyKey].ballSaveSeconds;
    state.saveTimer = state.savesUsed === 0 ? saveSeconds : state.savesUsed === 1 ? saveSeconds : 0;
    state.events.push('launch');
  }

  function stepBall(dt, input) {
    const table = state.table;
    const ball = state.ball;
    const tuning = DIFFICULTY[state.difficultyKey];

    state.prevBallX = ball.x;

    // Substep the physics so a fast ball never moves more than ~6px between
    // collision passes: one 1/60s step at full speed is ~27px, enough to
    // tunnel through a thin wall and be pushed out on the wrong side of it.
    const estSpeed = Math.hypot(ball.vx, ball.vy) + tuning.gravity * dt;
    const substeps = Math.max(1, Math.ceil((estSpeed * dt) / 6));
    const sdt = dt / substeps;
    for (let n = 0; n < substeps; n += 1) {
      // Flippers snap up while held and fall back when released.
      moveFlipper(table.flippers[0], input.left, sdt);
      moveFlipper(table.flippers[1], input.right, sdt);

      integrateBall(ball, sdt, tuning.gravity);
      capSpeed(ball, BALL.maxSpeed);

      // The arched top: the ball stays inside the circle while it is up there.
      if (ball.y < table.arch.cy + 40) {
        const dx = ball.x - table.arch.cx;
        const dy = ball.y - table.arch.cy;
        const dist = Math.hypot(dx, dy);
        const maxDist = table.arch.r - ball.r;
        if (dist > maxDist && dist > 0) {
          const nx = dx / dist;
          const ny = dy / dist;
          ball.x = table.arch.cx + nx * maxDist;
          ball.y = table.arch.cy + ny * maxDist;
          const vn = ball.vx * nx + ball.vy * ny;
          if (vn > 0) {
            ball.vx -= 1.45 * vn * nx;
            ball.vy -= 1.45 * vn * ny;
          }
        }
      }

      // Walls, slingshots, posts, bumpers, targets, flippers.
      for (const seg of table.segments) {
        if (collideSegment(ball, seg.x1, seg.y1, seg.x2, seg.y2, seg.rest)) {
          state.events.push('wall');
        }
      }
      for (const sling of table.slings) {
        if (sling.cool > 0) continue;
        const pts = sling.points;
        let hit = null;
        for (let i = 0; i < 3; i += 1) {
          const a = pts[i];
          const b = pts[(i + 1) % 3];
          hit = collideSegment(ball, a.x, a.y, b.x, b.y, 0.4) || hit;
        }
        if (hit) {
          ball.vx += hit.nx * SLING.kick;
          ball.vy += hit.ny * SLING.kick;
          sling.flash = 0.25;
          sling.cool = 0.12;
          addScore(SLING.points, ball.x, ball.y - 20, 'SLING');
          state.events.push('sling');
        }
      }
      for (const post of table.posts) collideCircle(ball, post.x, post.y, post.r, 0.5);
      for (const bumper of table.bumpers) {
        if (bumper.cool > 0) continue;
        if (collideCircle(ball, bumper.x, bumper.y, bumper.r, BUMPER.kick)) {
          bumper.flash = 0.35;
          bumper.cool = 0.08;
          state.stats.bumperHits += 1;
          state.shake = Math.max(state.shake, 0.12);
          addScore(BUMPER.points, bumper.x, bumper.y - 34, 'BUMP');
          state.events.push('bumper');
        }
      }
      // v10: cumulative TARGET BANK. A hit target latches down until the
      // whole bank completes, so the bank is three cumulative hits, not
      // three hits inside one short window. A downed target is NOT a
      // bounce surface (like a real drop target: the ball rolls over it)
      // — the first v10 build kept downed targets solid and the ball
      // balanced on their crowns (maxStuck 2.5s) while silent bounces
      // broke every combo chain (good pilot 1.47M -> 0.65M). The 12s
      // diagnosis still bounds this: the down window is only safe while
      // banks complete promptly, which is why the outer targets had to
      // move into the traffic lanes (table.js). The bank resets on
      // completion so the next one can be built; the multiplier keeps
      // climbing until the ball drains.
      for (const target of table.targets) {
        if (target.down) continue;
        if (collideCircle(ball, target.x, target.y, target.r, 0.6)) {
          target.down = true;
          target.downTimer = TARGET.burstSeconds; // hit starburst window only
          addScore(TARGET.points, target.x, target.y - 28, 'TARGET');
          state.events.push('target');
          if (table.targets.every((t) => t.down)) {
            state.stats.banks += 1;
            state.score += TARGET.bankBonus;
            addText(640, 420, `BANK +${TARGET.bankBonus}`, '#39ff88', 26);
            if (state.multiplier < MULTIPLIER.max) {
              state.multiplier += 1;
              showBanner(`MULTIPLIER x${state.multiplier}`, 1.6, '#22e6ff');
            }
            // v2: completing the bank also lights the next N-O-V-A letter,
            // so the jackpot stays in reach on a ball that never crosses
            // the rollover lane.
            const lit = lightNextLetter();
            if (lit) addText(lit.x, lit.y - 24, lit.letter, '#ffc93c', 20);
            state.events.push('ramp');
            for (const t of table.targets) {
              t.down = false;
              t.downTimer = 0;
            }
          }
        }
      }
      collideFlipper(ball, table.flippers[0]);
      collideFlipper(ball, table.flippers[1]);
    }

    // Rollover lights: pass over one to light its letter. Nothing lights
    // while the jackpot is rearming after a payout.
    for (const rollover of table.rollovers) {
      if (rollover.lit || state.jackpotRearm > 0) continue;
      const dist = Math.hypot(ball.x - rollover.x, ball.y - rollover.y);
      if (dist < rollover.r + ball.r + 2) {
        lightNextLetter(rollover);
        addScore(ROLLOVER.points, rollover.x, rollover.y - 24, rollover.letter);
        state.events.push('rollover');
      }
    }

    // Catch assist: a slow ball settling onto a resting flipper is damped
    // and eased back toward the pivot, so it lingers on the flipper instead
    // of rolling straight off the tip into the drain. Gravity still wins
    // eventually, so the ball can never get stuck — it just gets more time.
    // Only while the flipper is still; a flipping flipper plays untouched.
    for (const flipper of table.flippers) {
      if (Math.abs(flipper.angVel) > 2) continue;
      const tip = flipperTip(flipper);
      const fdx = tip.x - flipper.px;
      const fdy = tip.y - flipper.py;
      const lenSq = fdx * fdx + fdy * fdy;
      let ft = lenSq === 0 ? 0 : ((ball.x - flipper.px) * fdx + (ball.y - flipper.py) * fdy) / lenSq;
      ft = Math.max(0, Math.min(1, ft));
      const cx = flipper.px + fdx * ft;
      const cy = flipper.py + fdy * ft;
      const dist = Math.hypot(ball.x - cx, ball.y - cy);
      const spd = Math.hypot(ball.vx, ball.vy);
      // Never hold the ball near the tip or below the flipper: that is the
      // drain gap, and a ball hovering there would never drain. Only a ball
      // sitting on top of the flipper, well away from the tip, gets caught.
      if (ft > 0.7 || ball.y > cy + 2) continue;
      if (dist < ball.r + flipper.radius + 3 && spd < 320) {
        const damp = Math.max(0, 1 - 1.2 * dt);
        ball.vx *= damp;
        ball.vy *= damp;
        const px = flipper.px - ball.x;
        const py = flipper.py - ball.y;
        const pd = Math.hypot(px, py) || 1;
        ball.vx += (px / pd) * 220 * dt;
        ball.vy += (py / pd) * 220 * dt;
      }
    }

    // Spinner: crossing its slot line while moving spins it.
    const spinner = table.spinner;
    const crossed = (state.prevBallX < spinner.x && ball.x >= spinner.x)
      || (state.prevBallX > spinner.x && ball.x <= spinner.x);
    if (crossed && ball.y > spinner.yMin && ball.y < spinner.yMax && Math.abs(ball.vx) > 60) {
      spinner.spin += 1;
      spinner.flash = 0.3;
      addScore(SPINNER.points, spinner.x, spinner.yMin - 16, 'SPIN');
      state.events.push('spinner');
    }

    // Ramp: enter its mouth fast and the ball rides the neon arc. Only a
    // ball travelling UP can enter: a ball falling down the right side must
    // reach the flippers first, so the ramp can never trap the ball in a
    // loop that never touches the flippers.
    const ramp = table.ramp;
    const rampDist = Math.hypot(ball.x - ramp.enterX, ball.y - ramp.enterY);
    const speed = Math.hypot(ball.vx, ball.vy);
    if (ramp.cool <= 0 && ball.vy < 0 && rampDist < ramp.enterR && speed > RAMP.minSpeed) {
      state.phase = PHASE_RAMP;
      state.rampT = 0;
      ramp.flash = 0.5;
      ramp.cool = 2.5; // A ride needs a fresh approach, never a loop.
      state.stats.rampHits += 1;
      addScore(RAMP.points, ramp.enterX, ramp.enterY - 40, 'RAMP');
      state.events.push('ramp');
    }

    // Ball trail, for the motion blur the renderer draws.
    state.trail.push({ x: ball.x, y: ball.y });
    if (state.trail.length > 14) state.trail.shift();

    // A ball that somehow comes to rest gets a nudge, never a stall. A ball
    // that fell back into the shooter lane is served again instead: it can
    // never drain from there, and the player should not be stuck either.
    if (speed < 25) {
      state.stuckTimer += dt;
      if (state.stuckTimer > 2.5) {
        state.stuckTimer = 0;
        if (ball.x > TABLE.laneX) {
          serveBall('SERVE AGAIN');
          return 0;
        }
        ball.vx += (state.random() - 0.5) * 400;
        ball.vy -= 260;
      }
    } else {
      state.stuckTimer = 0;
    }

    if (ball.y - ball.r > TABLE.drainY) return drainBall();
    return 0;
  }

  function decayTimers(dt) {
    const table = state.table;
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }
    if (state.jackpotRearm > 0) state.jackpotRearm -= dt;
    if (state.saveTimer > 0) state.saveTimer -= dt;
    if (state.shake > 0) state.shake -= dt;
    if (state.flash > 0) state.flash -= dt;
    if (state.banner) {
      state.banner.timer -= dt;
      if (state.banner.timer <= 0) state.banner = null;
    }
    for (const bumper of table.bumpers) {
      if (bumper.flash > 0) bumper.flash -= dt;
      if (bumper.cool > 0) bumper.cool -= dt;
    }
    for (const target of table.targets) {
      // v10: downTimer is only the hit-starburst window now; a latched
      // target stays down until the bank completes (world.js resets it
      // there), never pops back up on its own.
      if (target.downTimer > 0) target.downTimer -= dt;
    }
    for (const sling of table.slings) {
      if (sling.flash > 0) sling.flash -= dt;
      if (sling.cool > 0) sling.cool -= dt;
    }
    if (table.spinner.flash > 0) table.spinner.flash -= dt;
    if (table.spinner.spin > 0) table.spinner.spin = Math.max(0, table.spinner.spin - dt * 2);
    if (table.ramp.flash > 0) table.ramp.flash -= dt;
    if (table.ramp.cool > 0) table.ramp.cool -= dt;
    table.spinner.angle += dt * (2 + table.spinner.spin * 14);
    for (const text of state.texts) {
      text.life -= dt * 0.9;
      text.y -= 32 * dt;
    }
    state.texts = state.texts.filter((t) => t.life > 0);
  }

  return {
    state,
    reset,
    /** Begin a fresh game at the chosen difficulty. */
    startGame(difficulty) {
      reset(difficulty);
    },
    /**
     * Advance one fixed step. `input` is { left, right, plungerHeld,
     * plungerReleased, confirm, restart, diffArcade, diffPro }.
     * Returns EVENT_OVER when the last ball drains.
     */
    step(dt, input) {
      state.time += dt;
      decayTimers(dt);
      if (state.phase === PHASE_TITLE) {
        // Attract mode: the lights chase and the bumpers twinkle.
        if (state.random() < dt * 0.6) {
          const bumper = state.table.bumpers[Math.floor(state.random() * 3)];
          bumper.flash = 0.3;
        }
        return 0;
      }
      if (state.phase === PHASE_COUNTDOWN) {
        const shown = Math.ceil(state.countdownT / 0.6);
        if (shown !== state.countdownShown) {
          state.countdownShown = shown;
          state.events.push(shown > 0 ? 'countdown' : 'go');
        }
        state.countdownT -= dt;
        if (state.countdownT <= 0) serveBall();
        return 0;
      }
      if (state.phase === PHASE_SERVE) {
        if (input.plungerHeld) {
          state.plungerCharge = Math.min(1, state.plungerCharge + dt / PLUNGER.chargeSeconds);
        } else if (input.plungerReleased && state.plungerCharge > 0.02) {
          launchBall();
        } else if (input.plungerReleased) {
          // A tap still launches, just weakly.
          state.plungerCharge = 0.15;
          launchBall();
        }
        return 0;
      }
      if (state.phase === PHASE_RAMP) {
        state.rampT += dt / RAMP.seconds;
        const point = rampPoint(Math.min(1, state.rampT));
        state.ball.x = point.x;
        state.ball.y = point.y;
        state.trail.push({ x: point.x, y: point.y });
        if (state.trail.length > 14) state.trail.shift();
        if (state.rampT >= 1) {
          // Drop the ball back into the middle of the table, toward the
          // bumpers, so a ride ends in play instead of another orbit.
          state.ball.vx = 200;
          state.ball.vy = 400;
          state.phase = PHASE_PLAY;
        }
        return 0;
      }
      if (state.phase === PHASE_PLAY) {
        return stepBall(dt, input);
      }
      return 0; // PHASE_OVER: the table sits still until the next game.
    },
  };
}

export { PHASE_TITLE, PHASE_COUNTDOWN, PHASE_SERVE, PHASE_PLAY, PHASE_RAMP, PHASE_OVER };
