// The Neon Nova table layout: every wall, bumper, target, lane, sling and the
// ramp, as data the physics and the renderer both read. The table is a
// portrait playfield (x 330..950, y 20..780) inside the 1280x800 frame, with
// the plunger lane down its right edge and the drain between the flippers.
import { BUMPER, FLIPPER, PLUNGER, ROLLOVER, TABLE, TARGET } from './config.js';

function makeFlipper(px, side) {
  const sign = side === 'left' ? 1 : -1;
  return {
    side,
    px,
    py: FLIPPER.pivotY,
    len: FLIPPER.length,
    radius: FLIPPER.radius,
    // Left flipper points right, right flipper points left; rest angles are
    // mirrored, and so are the active ones.
    angle: sign > 0 ? FLIPPER.restAngle : Math.PI - FLIPPER.restAngle,
    rest: sign > 0 ? FLIPPER.restAngle : Math.PI - FLIPPER.restAngle,
    active: sign > 0 ? FLIPPER.activeAngle : Math.PI - FLIPPER.activeAngle,
    flipSpeed: FLIPPER.flipSpeed,
    returnSpeed: FLIPPER.returnSpeed,
    angVel: 0,
  };
}

/** A point on the ramp's quadratic bezier, t in [0, 1]. */
export function rampPoint(t) {
  const p0 = { x: 868, y: 310 };
  const p1 = { x: 690, y: 70 };
  const p2 = { x: 425, y: 225 };
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

export function createTable() {
  return {
    // The arched top is a circle the ball stays inside of; the straight walls
    // below it are segments. `kind` tells physics how a wall behaves.
    arch: { cx: TABLE.archCx, cy: TABLE.archCy, r: TABLE.archR },
    segments: [
      // Left wall, then the slanted inlane guide that delivers the ball
      // right onto the left flipper (no outlane gap the ball can slip past).
      // v2: shallower slope (15.5° instead of 17°) so a slow ball arrives
      // gently and settles on the flipper instead of bouncing off it.
      { x1: TABLE.left, y1: TABLE.archCy, x2: TABLE.left, y2: 640, rest: 0.42, kind: 'wall' },
      { x1: TABLE.left, y1: 640, x2: 575, y2: 708, rest: 0.42, kind: 'wall' },
      // Divider between the playfield and the plunger lane, then the slanted
      // guide down to the right flipper.
      { x1: TABLE.laneX, y1: TABLE.archCy, x2: TABLE.laneX, y2: 640, rest: 0.42, kind: 'wall' },
      { x1: TABLE.laneX, y1: 640, x2: 705, y2: 708, rest: 0.42, kind: 'wall' },
      // Outer wall of the plunger lane and its floor, where the spring sits.
      { x1: TABLE.right, y1: TABLE.archCy, x2: TABLE.right, y2: 770, rest: 0.42, kind: 'wall' },
      { x1: TABLE.laneX, y1: 770, x2: TABLE.right, y2: 770, rest: 0.42, kind: 'wall' },
      // Orbit deflector: a chord just inside the arch that catches a ball
      // circling the top and drops it into the bumper cluster instead of
      // letting it orbit forever. Its ends sit on the arch, so the pocket
      // behind it is sealed and no ball can wedge into it. (The matching
      // right-hand chord was removed: it bounced balls over the plunger-lane
      // divider and into the lane, from which they drained past the flipper.)
      { x1: 420, y1: 140, x2: 500, y2: 210, rest: 0.42, kind: 'wall' },
    ],
    // Three pop bumpers in a wide triangle mid-table: low and wide enough
    // that a flipper shot crosses the cluster instead of sailing past it
    // along the walls.
    bumpers: [
      { x: 470, y: 340, r: BUMPER.radius, flash: 0, color: '#ff2e88' },
      { x: 640, y: 280, r: BUMPER.radius, flash: 0, color: '#22e6ff' },
      { x: 810, y: 340, r: BUMPER.radius, flash: 0, color: '#ffc93c' },
    ],
    // No lane posts: posts placed just above the inlane guides pinched the
    // ball between post and guide and trapped it, so the guides run clear.
    posts: [],
    // A bank of three stand-up targets mid-table; knock all three down for a
    // bonus and a multiplier step. v10: cumulative — a hit target latches
    // down (the ball rolls over it, drop-target style) until the bank
    // completes, then the bank resets for the next one. Positions are the
    // lanes at y=470 (probe-v10-traffic + placement sweep): the old
    // 520/760 outer targets sat ~50px outside every rising/falling lane,
    // so only the middle target was ever hit and banks were 0 on all 8
    // seeds with any timer. The outers now sit just off the sling-kick
    // rising lanes (left ~470, right ~790) so flipper/sling shots hit
    // them glancingly and deflect up toward the bumpers instead of
    // dead-bouncing back down (L=490/R=770 sweep winner: good pilot
    // 1,489,469 vs v9 1,473,438, banks on 7/8 seeds, maxJp 5; L=495+
    // misses the left lane entirely — knife-edge, noted in scorecard).
    // v11: right target 770 -> 800. probe-v11-forensics showed seed 1's
    // rising ball passes (810,503) at v=(647,-1173) — 51px from (770,470),
    // while every other seed's right hits come from a slow falling channel
    // at x~761 (latch pos (761,500), v=(-63,725)) that seed 1 never uses
    // (its falls are all at x~860). Moving R right catches the rising lane
    // instead: sweep-v11 grid (780/790/800/810 x 470/490/500) — only
    // (800,470) keeps all gates: banks 8/8 seeds [7,1,12,5,2,1,4,9],
    // good 1,490,719 (flat), mid +6.5%, poor flat, maxJp 6, maxStuck 0.13.
    // Neighbours all fail: 790/795 seed 1 still 0; 805 good -9.6%;
    // (800,490) scores +7.9% but maxJp 7 and (800,480/485) trap the ball
    // (maxStuck 2.37/1.43) — rejected. (800,470) is a sharp optimum;
    // do not nudge it without a full re-sweep.
    // The gaps between targets and the ends still clear the ball to the
    // bumpers.
    targets: [
      { x: 490, y: 470, r: TARGET.radius, down: false, downTimer: 0, color: '#39ff88' },
      { x: 640, y: 470, r: TARGET.radius, down: false, downTimer: 0, color: '#39ff88' },
      { x: 800, y: 470, r: TARGET.radius, down: false, downTimer: 0, color: '#39ff88' },
    ],
    // The N-O-V-A rollover lane: four lights the ball crosses on its way up
    // from the flippers. v2: moved from y~400 to y~550 — measured traffic
    // shows the ball almost never crosses the middle at y=400 (the target
    // bank at y=470 intercepts rising balls and bumper kicks send falling
    // balls down the side lanes). The letters sit one per measured traffic
    // band at y=550 (x 516 / 680 / 757 / 855), all at the same height so one
    // pass lights at most one letter: a set takes a few orbits to complete
    // instead of one lucky pass, and the dead zone at x~800 is avoided.
    rollovers: [
      { x: 516, y: 545, r: ROLLOVER.radius, letter: 'N', lit: false },
      { x: 680, y: 558, r: ROLLOVER.radius, letter: 'O', lit: false },
      { x: 757, y: 545, r: ROLLOVER.radius, letter: 'V', lit: false },
      { x: 855, y: 558, r: ROLLOVER.radius, letter: 'A', lit: false },
    ],
    // The spinner: a rotating bar in the left lane the ball can spin through.
    spinner: { x: 395, yMin: 425, yMax: 505, angle: 0, spin: 0, flash: 0 },
    // Slingshots above the flippers: triangular kickers that slap the ball away.
    // v2: the bottom vertex sits 12px higher than in v1. With the bigger ball
    // (r 13) and the shallower inlane guides, the old vertex left only ~19px
    // between itself and the guide — less than the 26px ball — and the ball
    // wedged in the pocket, getting kicked forever and never draining.
    // The gap is now ~31px (right) / ~36px (left), so the ball passes under.
    slings: [
      { points: [{ x: 448, y: 598 }, { x: 528, y: 606 }, { x: 500, y: 650 }], flash: 0, side: 'left' },
      { points: [{ x: 832, y: 598 }, { x: 752, y: 606 }, { x: 780, y: 650 }], flash: 0, side: 'right' },
    ],
    // The ramp: enter its mouth fast enough and the ball rides the neon arc
    // over the top of the table and drops back in on the left.
    ramp: { enterX: 868, enterY: 310, enterR: 34, flash: 0, cool: 0 },
    flippers: [makeFlipper(FLIPPER.leftPivotX, 'left'), makeFlipper(FLIPPER.rightPivotX, 'right')],
    plunger: { x: PLUNGER.x, restY: PLUNGER.restY },
  };
}
