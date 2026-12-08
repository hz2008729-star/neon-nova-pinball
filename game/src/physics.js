// Ball physics: fixed-step integration, circle-vs-segment and circle-vs-circle
// collisions, and the flippers, whose rotating tip is what gives the ball its
// snap. Everything here is pure geometry; the table layout lives in table.js
// and the rules in world.js.

/** Integrate gravity and move the ball one fixed step. */
export function integrateBall(ball, dt, gravity) {
  ball.vy += gravity * dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
}

/** Keep the ball's speed under the cap without changing its direction. */
export function capSpeed(ball, maxSpeed) {
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > maxSpeed) {
    const scale = maxSpeed / speed;
    ball.vx *= scale;
    ball.vy *= scale;
  }
}

/**
 * Collide the ball with a line segment. Pushes the ball out along the normal
 * and reflects the velocity component into the segment. Returns the hit
 * normal ({nx, ny}) or null.
 */
export function collideSegment(ball, ax, ay, bx, by, restitution) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((ball.x - ax) * dx + (ball.y - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + dx * t;
  const cy = ay + dy * t;
  let nx = ball.x - cx;
  let ny = ball.y - cy;
  const dist = Math.hypot(nx, ny);
  if (dist >= ball.r || dist === 0) return null;
  nx /= dist;
  ny /= dist;
  ball.x = cx + nx * ball.r;
  ball.y = cy + ny * ball.r;
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    ball.vx -= (1 + restitution) * vn * nx;
    ball.vy -= (1 + restitution) * vn * ny;
    // A whisper of friction along the wall so the ball never slides forever.
    ball.vx *= 0.999;
    ball.vy *= 0.999;
  }
  return { nx, ny };
}

/**
 * Collide the ball with a circle (bumper, post, target). Restitution above 1
 * makes the circle kick the ball away. Returns the hit normal or null.
 */
export function collideCircle(ball, cx, cy, radius, restitution) {
  let nx = ball.x - cx;
  let ny = ball.y - cy;
  const dist = Math.hypot(nx, ny);
  const minDist = ball.r + radius;
  if (dist >= minDist || dist === 0) return null;
  nx /= dist;
  ny /= dist;
  ball.x = cx + nx * minDist;
  ball.y = cy + ny * minDist;
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    ball.vx -= (1 + restitution) * vn * nx;
    ball.vy -= (1 + restitution) * vn * ny;
  }
  return { nx, ny };
}

/**
 * Move a flipper toward its active angle while held and back to rest when
 * released. `active` is the held state; returns the angular velocity used
 * this step, which is what the ball collision below needs.
 */
export function moveFlipper(flipper, active, dt) {
  const target = active ? flipper.active : flipper.rest;
  const speed = active ? flipper.flipSpeed : flipper.returnSpeed;
  const before = flipper.angle;
  if (flipper.angle < target) flipper.angle = Math.min(target, flipper.angle + speed * dt);
  else if (flipper.angle > target) flipper.angle = Math.max(target, flipper.angle - speed * dt);
  flipper.angVel = (flipper.angle - before) / dt;
  return flipper.angVel;
}

/** The tip of a flipper at its current angle. */
export function flipperTip(flipper) {
  return {
    x: flipper.px + Math.cos(flipper.angle) * flipper.len,
    y: flipper.py + Math.sin(flipper.angle) * flipper.len,
  };
}

/**
 * Collide the ball with a flipper, treated as a rotating segment. The contact
 * point's own velocity (angular velocity x radius) is folded into the bounce,
 * so a flipping flipper really whacks the ball upward instead of just blocking
 * it. Returns true on a hit.
 */
export function collideFlipper(ball, flipper) {
  const tip = flipperTip(flipper);
  const dx = tip.x - flipper.px;
  const dy = tip.y - flipper.py;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((ball.x - flipper.px) * dx + (ball.y - flipper.py) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = flipper.px + dx * t;
  const cy = flipper.py + dy * t;
  let nx = ball.x - cx;
  let ny = ball.y - cy;
  const dist = Math.hypot(nx, ny);
  const minDist = ball.r + flipper.radius;
  if (dist >= minDist || dist === 0) return false;
  nx /= dist;
  ny /= dist;
  ball.x = cx + nx * minDist;
  ball.y = cy + ny * minDist;
  // Velocity of the contact point on the flipper: omega x r.
  const contactVx = -flipper.angVel * (cy - flipper.py);
  const contactVy = flipper.angVel * (cx - flipper.px);
  const rvx = ball.vx - contactVx;
  const rvy = ball.vy - contactVy;
  const vn = rvx * nx + rvy * ny;
  if (vn < 0) {
    const restitution = 0.25;
    ball.vx -= (1 + restitution) * vn * nx;
    ball.vy -= (1 + restitution) * vn * ny;
    // A flipping flipper adds a little extra snap along the normal.
    if (Math.abs(flipper.angVel) > 6) {
      ball.vx += nx * 60;
      ball.vy += ny * 60;
    }
  }
  return true;
}
