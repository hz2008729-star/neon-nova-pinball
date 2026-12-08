// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x800 playfield is scaled to fit the window and centred. Neon is done
// with shadowBlur glows, a chasing light ring around the arch, a motion trail
// behind the ball and floating score text, so the table reads as a lit machine
// even in a still screenshot.
import {
  BALLS_PER_GAME, FIELD, FONT, FONT_DISPLAY, PALETTE, PLUNGER, TABLE,
} from './config.js';
import { flipperTip } from './physics.js';
import { rampPoint } from './table.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(canvas.clientWidth * dpr);
    canvas.height = Math.floor(canvas.clientHeight * dpr);
  }

  function fit() {
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    const ox = (canvas.width - FIELD.width * scale) / 2;
    const oy = (canvas.height - FIELD.height * scale) / 2;
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    return scale;
  }

  function text(str, x, y, size, color, font = FONT, align = 'center', weight = 700) {
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  function glowText(str, x, y, size, color, font = FONT_DISPLAY, blur = 18) {
    ctx.save();
    ctx.font = `900 ${size}px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  function neonLine(x1, y1, x2, y2, color, width, blur = 12) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  }

  function drawBackground(state) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, '#0a0a20');
    g.addColorStop(0.5, PALETTE.backdrop);
    g.addColorStop(1, '#12041f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // A fixed starfield, drawn from a cheap deterministic hash so it never flickers.
    ctx.fillStyle = 'rgba(180,190,255,0.5)';
    for (let i = 0; i < 70; i += 1) {
      const x = ((i * 173.31) % 1280);
      const y = ((i * 97.17) % 800);
      const r = (i % 3) * 0.5 + 0.6;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPanels(state, best) {
    const s = state;
    // Left panel: score, best, balls, multiplier, combo, ball save.
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, 24, 24, 282, 752, 16);
    ctx.fill();
    ctx.stroke();
    text('SCORE', 165, 66, 18, PALETTE.muted, FONT, 'center', 800);
    glowText(String(s.score).padStart(6, '0'), 165, 112, 42, PALETTE.neonGold, FONT_DISPLAY, 14);
    text('BEST', 165, 168, 16, PALETTE.muted);
    text(String(Math.max(best, s.score)), 165, 196, 26, PALETTE.text);
    text('BALLS', 165, 252, 16, PALETTE.muted);
    for (let i = 0; i < BALLS_PER_GAME; i += 1) {
      const x = 115 + i * 50;
      const lit = i < s.ballsLeft;
      ctx.save();
      if (lit) {
        ctx.shadowColor = PALETTE.neonCyan;
        ctx.shadowBlur = 14;
        ctx.fillStyle = PALETTE.neonCyan;
      } else {
        ctx.fillStyle = '#2a2a44';
      }
      ctx.beginPath();
      ctx.arc(x, 288, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    text('MULTIPLIER', 165, 344, 16, PALETTE.muted);
    glowText(`x${s.multiplier}`, 165, 388, 40, PALETTE.neonPink, FONT_DISPLAY, 12);
    for (let i = 0; i < 5; i += 1) {
      ctx.save();
      ctx.fillStyle = i < s.multiplier ? PALETTE.neonPink : '#2a2a44';
      if (i < s.multiplier) {
        ctx.shadowColor = PALETTE.neonPink;
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      ctx.arc(105 + i * 30, 424, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    text('COMBO', 165, 478, 16, PALETTE.muted);
    text(s.combo > 1 ? `x${s.combo} CHAIN` : '—', 165, 510, 24, s.combo > 1 ? PALETTE.neonCyan : PALETTE.dim);
    if (s.saveTimer > 0) {
      ctx.save();
      ctx.shadowColor = PALETTE.neonGreen;
      ctx.shadowBlur = 12;
      ctx.fillStyle = PALETTE.neonGreen;
      roundRect(ctx, 74, 556, 182, 40, 10);
      ctx.fill();
      ctx.restore();
      text('BALL SAVE', 165, 577, 18, '#06130a', FONT, 'center', 900);
    }
    text('NEON NOVA', 165, 720, 20, PALETTE.dim, FONT_DISPLAY);
    text('PINBALL', 165, 746, 13, PALETTE.dim, FONT, 'center', 800);

    // Right panel: N-O-V-A lights, jackpots, difficulty, controls.
    // v3: set the fill explicitly — text() leaves fillStyle on the last
    // text colour, so without this the right panel filled light lavender
    // (#565d8a) instead of the dark panel colour like the left one.
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, 974, 24, 282, 752, 16);
    ctx.fill();
    ctx.stroke();
    text('LIGHT N-O-V-A', 1115, 66, 18, PALETTE.muted, FONT, 'center', 800);
    const letters = ['N', 'O', 'V', 'A'];
    for (let i = 0; i < 4; i += 1) {
      const lit = s.table.rollovers[i] && s.table.rollovers[i].lit;
      const x = 1030 + i * 57;
      ctx.save();
      if (lit) {
        ctx.shadowColor = PALETTE.neonGold;
        ctx.shadowBlur = 16;
        ctx.fillStyle = PALETTE.neonGold;
      } else {
        ctx.fillStyle = '#23233e';
        ctx.strokeStyle = PALETTE.dim;
        ctx.lineWidth = 2;
      }
      ctx.beginPath();
      ctx.arc(x, 112, 21, 0, Math.PI * 2);
      ctx.fill();
      if (!lit) ctx.stroke();
      ctx.restore();
      text(letters[i], x, 113, 22, lit ? '#1a1200' : PALETTE.dim, FONT_DISPLAY);
    }
    text('JACKPOT +5000', 1115, 152, 14, PALETTE.muted);
    text(`WON x${s.jackpotCount}`, 1115, 182, 24, s.jackpotCount > 0 ? PALETTE.neonGold : PALETTE.text);
    text('HOW TO PLAY', 1115, 240, 16, PALETTE.muted, FONT, 'center', 800);
    const help = [
      'Z / ←  left flipper',
      'M / →  right flipper',
      'Click left / right half',
      'SPACE hold = charge',
      'SPACE release = launch',
      'P pause   R restart',
      '1 arcade   2 pro',
    ];
    help.forEach((line, i) => text(line, 1115, 272 + i * 28, 15, PALETTE.text, FONT, 'center', 500));
    text('DIFFICULTY', 1115, 500, 16, PALETTE.muted, FONT, 'center', 800);
    const diffs = [['arcade', 'ARCADE', 1050], ['pro', 'PRO', 1190]];
    for (const [key, label, x] of diffs) {
      const active = s.difficultyKey === key;
      ctx.save();
      if (active) {
        ctx.shadowColor = PALETTE.neonCyan;
        ctx.shadowBlur = 12;
        ctx.fillStyle = PALETTE.neonCyan;
      } else {
        ctx.fillStyle = '#1c1c38';
      }
      roundRect(ctx, x - 64, 524, 128, 44, 10);
      ctx.fill();
      ctx.restore();
      text(label, x, 547, 18, active ? '#06121a' : PALETTE.muted, FONT, 'center', 900);
    }
    text('Bumpers 100 • Targets 150', 1115, 612, 14, PALETTE.muted, FONT, 'center', 500);
    text('Ramp 500 • Rollover 250', 1115, 636, 14, PALETTE.muted, FONT, 'center', 500);
    text('Spinner 100 • Sling 50', 1115, 660, 14, PALETTE.muted, FONT, 'center', 500);
    text('All N-O-V-A = JACKPOT', 1115, 684, 14, PALETTE.neonGold, FONT, 'center', 700);
  }

  function drawTable(state) {
    const t = state.table;
    const time = state.time;

    // Playfield body.
    ctx.save();
    const g = ctx.createLinearGradient(330, 0, 950, 800);
    g.addColorStop(0, '#14143a');
    g.addColorStop(0.55, PALETTE.table);
    g.addColorStop(1, '#0c0c24');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(TABLE.left, TABLE.archCy);
    ctx.arc(TABLE.archCx, TABLE.archCy, TABLE.archR, Math.PI, 0);
    ctx.lineTo(TABLE.right, 770);
    ctx.lineTo(TABLE.left, 770);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = PALETTE.tableEdge;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(TABLE.left, TABLE.archCy);
    ctx.arc(TABLE.archCx, TABLE.archCy, TABLE.archR, Math.PI, 0);
    ctx.lineTo(TABLE.right, 770);
    ctx.lineTo(TABLE.left, 770);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Chasing light ring around the arch.
    for (let i = 0; i < 26; i += 1) {
      const angle = Math.PI + (i / 25) * Math.PI;
      const x = TABLE.archCx + Math.cos(angle) * TABLE.archR;
      const y = TABLE.archCy + Math.sin(angle) * TABLE.archR;
      const hue = (i * 14 - time * 90) % 360;
      ctx.save();
      ctx.fillStyle = `hsl(${hue < 0 ? hue + 360 : hue}, 100%, 65%)`;
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // The ramp: a glowing elevated arc over the top of the table.
    ctx.save();
    ctx.strokeStyle = t.ramp.flash > 0 ? PALETTE.neonGold : PALETTE.neonPurple;
    ctx.globalAlpha = t.ramp.flash > 0 ? 0.95 : 0.55;
    ctx.lineWidth = 24;
    ctx.lineCap = 'round';
    ctx.shadowColor = PALETTE.neonPurple;
    ctx.shadowBlur = t.ramp.flash > 0 ? 24 : 10;
    ctx.beginPath();
    for (let i = 0; i <= 24; i += 1) {
      const p = rampPoint(i / 24);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#e9dcff';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 12]);
    ctx.beginPath();
    for (let i = 0; i <= 24; i += 1) {
      const p = rampPoint(i / 24);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    // Ramp mouth marker, with a pulsing halo so the 500-point shot reads as
    // worth taking, and expanding burst rings while the ramp flash is alive.
    const pulse = 0.5 + 0.5 * Math.sin(state.time * 4);
    ctx.save();
    ctx.strokeStyle = PALETTE.neonGold;
    ctx.globalAlpha = 0.25 + 0.3 * pulse;
    ctx.lineWidth = 3;
    ctx.shadowColor = PALETTE.neonGold;
    ctx.shadowBlur = 14 + 10 * pulse;
    ctx.beginPath();
    ctx.arc(t.ramp.enterX, t.ramp.enterY, t.ramp.enterR + 6 + 3 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    if (t.ramp.flash > 0) {
      const f = Math.max(0, Math.min(1, t.ramp.flash / 0.5));
      ctx.save();
      ctx.globalAlpha = f * 0.8;
      ctx.strokeStyle = PALETTE.neonGold;
      ctx.lineWidth = 4;
      ctx.shadowColor = PALETTE.neonGold;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(t.ramp.enterX, t.ramp.enterY, t.ramp.enterR + (1 - f) * 46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      // v5: spark burst on ramp entry — deterministic gold sparks around the
      // mouth while the ramp flash is alive (visual only, no gameplay).
      for (let i = 0; i < 10; i += 1) {
        const a = i * 2.399 + state.time * 3; // golden-angle spread, slowly rotating
        const rr = t.ramp.enterR + 6 + (1 - f) * 42 + (i % 3) * 7;
        const sx = t.ramp.enterX + Math.cos(a) * rr;
        const sy = t.ramp.enterY + Math.sin(a) * rr;
        ctx.save();
        ctx.globalAlpha = f * (0.9 - (i % 3) * 0.2);
        ctx.fillStyle = '#ffd76a';
        ctx.shadowColor = PALETTE.neonGold;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.save();
    ctx.strokeStyle = PALETTE.neonPurple;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(t.ramp.enterX, t.ramp.enterY, t.ramp.enterR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    text('RAMP', t.ramp.enterX, t.ramp.enterY + 58, 13, PALETTE.neonPurple, FONT, 'center', 800);

    // Walls with a neon edge.
    for (const seg of t.segments) {
      neonLine(seg.x1, seg.y1, seg.x2, seg.y2, PALETTE.neonCyan, 5, 8);
    }

    // Rollover lights. While the jackpot is rearming after a payout the
    // unlit letters breathe gold, so the recharge reads instead of looking dead.
    for (const r of t.rollovers) {
      ctx.save();
      if (r.lit) {
        ctx.shadowColor = PALETTE.neonGold;
        ctx.shadowBlur = 16;
        ctx.fillStyle = PALETTE.neonGold;
      } else if (state.jackpotRearm > 0) {
        const pulse = 0.5 + 0.5 * Math.sin(state.time * 3);
        ctx.fillStyle = `rgba(255, 201, 60, ${0.08 + 0.12 * pulse})`;
        ctx.strokeStyle = `rgba(255, 201, 60, ${0.25 + 0.35 * pulse})`;
        ctx.lineWidth = 2;
      } else {
        ctx.fillStyle = '#1d1d38';
        ctx.strokeStyle = PALETTE.dim;
        ctx.lineWidth = 2;
      }
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.fill();
      if (!r.lit) ctx.stroke();
      ctx.restore();
      text(r.letter, r.x, r.y + 1, 14, r.lit ? '#1a1200' : PALETTE.dim, FONT_DISPLAY);
    }

    // v5: a glowing chevron over the next unlit N-O-V-A letter, so the chase
    // reads at a glance. Hidden while the jackpot is rearming (letters already
    // breathe gold then) and once the set is complete.
    if (state.jackpotRearm <= 0) {
      const next = t.rollovers.find((r) => !r.lit);
      if (next) {
        const bob = Math.sin(state.time * 4) * 3;
        const cy = next.y - next.r - 16 + bob;
        ctx.save();
        ctx.fillStyle = PALETTE.neonGold;
        ctx.shadowColor = PALETTE.neonGold;
        ctx.shadowBlur = 12;
        ctx.globalAlpha = 0.65 + 0.35 * Math.sin(state.time * 4);
        ctx.beginPath();
        ctx.moveTo(next.x, cy + 8);
        ctx.lineTo(next.x - 9, cy - 6);
        ctx.lineTo(next.x + 9, cy - 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // Bumpers.
    for (const b of t.bumpers) {
      ctx.save();
      ctx.shadowColor = b.color;
      ctx.shadowBlur = b.flash > 0 ? 34 : 12;
      ctx.fillStyle = b.flash > 0 ? '#ffffff' : b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Lane posts.
    for (const p of t.posts) {
      ctx.save();
      ctx.fillStyle = PALETTE.neonOrange;
      ctx.shadowColor = PALETTE.neonOrange;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Stand-up targets.
    for (const target of t.targets) {
      ctx.save();
      if (target.down) {
        ctx.fillStyle = '#1a1a30';
        ctx.strokeStyle = PALETTE.dim;
      } else {
        ctx.shadowColor = target.color;
        ctx.shadowBlur = 14;
        ctx.fillStyle = target.color;
      }
      ctx.lineWidth = 2;
      roundRect(ctx, target.x - 14, target.y - 18, 28, 36, 6);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Spinner in the left lane.
    const sp = t.spinner;
    ctx.save();
    ctx.strokeStyle = sp.flash > 0 ? PALETTE.neonGold : PALETTE.neonCyan;
    ctx.lineWidth = 3;
    ctx.shadowColor = PALETTE.neonCyan;
    ctx.shadowBlur = sp.flash > 0 ? 18 : 6;
    roundRect(ctx, sp.x - 12, sp.yMin, 24, sp.yMax - sp.yMin, 10);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.translate(sp.x, (sp.yMin + sp.yMax) / 2);
    ctx.rotate(sp.angle);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.shadowColor = PALETTE.neonCyan;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(-30, 0);
    ctx.lineTo(30, 0);
    ctx.stroke();
    ctx.restore();
    text('SPIN', sp.x, sp.yMax + 18, 12, PALETTE.neonCyan, FONT, 'center', 800);

    // Slingshots.
    for (const sling of t.slings) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(sling.points[0].x, sling.points[0].y);
      ctx.lineTo(sling.points[1].x, sling.points[1].y);
      ctx.lineTo(sling.points[2].x, sling.points[2].y);
      ctx.closePath();
      ctx.fillStyle = sling.flash > 0 ? PALETTE.neonPink : '#3a1040';
      ctx.shadowColor = PALETTE.neonPink;
      ctx.shadowBlur = sling.flash > 0 ? 22 : 8;
      ctx.fill();
      ctx.strokeStyle = PALETTE.neonPink;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Flippers.
    for (const f of t.flippers) {
      const tip = flipperTip(f);
      neonLine(f.px, f.py, tip.x, tip.y, PALETTE.neonOrange, 16, 14);
      ctx.save();
      ctx.fillStyle = '#ffd9a8';
      ctx.beginPath();
      ctx.arc(f.px, f.py, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Plunger spring and power meter.
    const charge = state.plungerCharge;
    ctx.save();
    ctx.strokeStyle = '#c8ccd8';
    ctx.lineWidth = 3;
    const springTop = state.ball.y + 14;
    ctx.beginPath();
    ctx.moveTo(PLUNGER.x - 9, 768);
    for (let y = 768; y > springTop; y -= 8) {
      ctx.lineTo(PLUNGER.x + (y % 16 === 0 ? 9 : -9), y);
    }
    ctx.stroke();
    ctx.restore();
    if (state.phase === 'serve') {
      const h = 110 * charge;
      ctx.save();
      ctx.fillStyle = '#1c1c38';
      roundRect(ctx, PLUNGER.x + 16, 740 - 110, 12, 110, 5);
      ctx.fill();
      if (h > 0) {
        ctx.fillStyle = charge > 0.75 ? PALETTE.danger : charge > 0.4 ? PALETTE.neonGold : PALETTE.neonGreen;
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 10;
        roundRect(ctx, PLUNGER.x + 16, 740 - h, 12, h, 5);
        ctx.fill();
      }
      ctx.restore();
    }

    // Ball trail, then the ball itself.
    const ball = state.ball;
    for (let i = 0; i < state.trail.length; i += 1) {
      const p = state.trail[i];
      const alpha = (i / state.trail.length) * 0.35;
      ctx.save();
      ctx.fillStyle = `rgba(120, 220, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, ball.r * (0.4 + 0.6 * (i / state.trail.length)), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.shadowColor = PALETTE.neonCyan;
    ctx.shadowBlur = 16;
    const ballGrad = ctx.createRadialGradient(ball.x - 4, ball.y - 4, 2, ball.x, ball.y, ball.r);
    ballGrad.addColorStop(0, '#ffffff');
    ballGrad.addColorStop(0.6, '#dfe6ff');
    ballGrad.addColorStop(1, '#7fb2ff');
    ctx.fillStyle = ballGrad;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Floating score text.
    for (const ft of state.texts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, ft.life));
      glowText(ft.text, ft.x, ft.y, ft.size, ft.color, FONT_DISPLAY, 10);
      ctx.restore();
    }

    // Drain label between the flippers.
    text('▼  DRAIN  ▼', 640, 772, 12, PALETTE.dim, FONT, 'center', 700);

    // Jackpot flash washes the table gold.
    if (state.flash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.35, state.flash * 0.35);
      ctx.fillStyle = PALETTE.neonGold;
      ctx.fillRect(330, 20, 620, 750);
      ctx.restore();
    }

    // Banner across the middle of the table.
    if (state.banner) {
      const scaleIn = Math.min(1, (1.6 - state.banner.timer) * 4 + 0.6);
      glowText(state.banner.text, 640, 430, 44 * scaleIn, state.banner.color, FONT_DISPLAY, 26);
    }

    // Countdown and serve prompts.
    if (state.phase === 'countdown') {
      const n = Math.ceil(state.countdownT / 0.6);
      glowText(n > 0 ? String(n) : 'GO!', 640, 420, 110, PALETTE.neonCyan, FONT_DISPLAY, 30);
      text('GET READY', 640, 520, 22, PALETTE.text, FONT, 'center', 800);
    } else if (state.phase === 'serve') {
      text('HOLD SPACE — RELEASE TO LAUNCH', 640, 420, 22, PALETTE.text, FONT, 'center', 800);
      text('OR CLICK AND HOLD THE RIGHT SIDE', 640, 452, 15, PALETTE.muted, FONT, 'center', 500);
    }
  }

  function drawTitle(state, best) {
    // v2: the backdrop is much lighter (0.45) so the table art shows
    // through, and the card is smaller so it covers less of the table.
    ctx.save();
    ctx.fillStyle = 'rgba(5, 5, 16, 0.45)';
    ctx.fillRect(330, 20, 620, 750);
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = PALETTE.neonCyan;
    ctx.lineWidth = 3;
    ctx.shadowColor = PALETTE.neonCyan;
    ctx.shadowBlur = 18;
    roundRect(ctx, 410, 168, 460, 440, 20);
    ctx.stroke();
    ctx.fillStyle = 'rgba(10, 10, 28, 0.9)';
    ctx.fill();
    ctx.restore();
    glowText('NEON', 640, 258, 84, PALETTE.neonCyan, FONT_DISPLAY, 30);
    glowText('NOVA', 640, 332, 84, PALETTE.neonPink, FONT_DISPLAY, 30);
    text('— PINBALL —', 640, 394, 24, PALETTE.neonGold, FONT_DISPLAY, 'center', 900);
    text('Light N-O-V-A • Ride the ramp', 640, 438, 18, PALETTE.text, FONT, 'center', 600);
    text('Chase the JACKPOT — 3 balls', 640, 466, 18, PALETTE.text, FONT, 'center', 600);
    if (best > 0) text(`BEST  ${best}`, 640, 500, 18, PALETTE.neonGold, FONT, 'center', 800);
    text('PRESS SPACE OR CLICK TO START', 640, 542, 20, PALETTE.neonCyan, FONT, 'center', 900);
    text('1 ARCADE   •   2 PRO', 640, 576, 16, PALETTE.muted, FONT, 'center', 700);
  }

  function drawPaused() {
    ctx.save();
    ctx.fillStyle = 'rgba(5, 5, 16, 0.66)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.restore();
    glowText('PAUSED', 640, 380, 72, PALETTE.neonCyan, FONT_DISPLAY, 26);
    text('P  TO RESUME      R  TO RESTART', 640, 452, 20, PALETTE.text, FONT, 'center', 700);
  }

  function drawOver(state, best) {
    const isBest = state.score >= best && state.score > 0;
    ctx.save();
    ctx.fillStyle = 'rgba(5, 5, 16, 0.72)';
    ctx.fillRect(330, 20, 620, 750);
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = PALETTE.neonGold;
    ctx.lineWidth = 3;
    ctx.shadowColor = PALETTE.neonGold;
    ctx.shadowBlur = 18;
    // v3: card slightly smaller (508x440 -> 476x428) so the end frame shows
    // a little more of the table around it, like the v2 title card.
    roundRect(ctx, 402, 178, 476, 428, 20);
    ctx.stroke();
    ctx.fillStyle = 'rgba(10, 10, 28, 0.92)';
    ctx.fill();
    ctx.restore();
    glowText('GAME OVER', 640, 250, 56, PALETTE.neonGold, FONT_DISPLAY, 24);
    text('FINAL SCORE', 640, 330, 18, PALETTE.muted, FONT, 'center', 800);
    glowText(String(state.score), 640, 384, 54, PALETTE.text, FONT_DISPLAY, 16);
    if (isBest) glowText('★ NEW BEST! ★', 640, 444, 26, PALETTE.neonGold, FONT_DISPLAY, 16);
    else text(`BEST  ${best}`, 640, 444, 20, PALETTE.muted, FONT, 'center', 800);
    text(`Bumpers ${state.stats.bumperHits}   Ramps ${state.stats.rampHits}`, 640, 492, 16, PALETTE.text, FONT, 'center', 600);
    text(`Jackpots ${state.jackpotCount}   Best combo x${state.stats.maxCombo}`, 640, 520, 16, PALETTE.text, FONT, 'center', 600);
    text('PRESS R OR CLICK TO PLAY AGAIN', 640, 572, 20, PALETTE.neonCyan, FONT, 'center', 900);
  }

  return {
    draw(state, screen, best) {
      resize();
      const scale = fit();
      ctx.save();
      // A little screen shake while the table is shaking.
      if (state.shake > 0) {
        const mag = state.shake * 14;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }
      ctx.fillStyle = PALETTE.backdrop;
      ctx.fillRect(-40, -40, FIELD.width + 80, FIELD.height + 80);
      drawBackground(state);
      drawPanels(state, best);
      drawTable(state);
      if (screen === SCREEN_TITLE) drawTitle(state, best);
      else if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_OVER) drawOver(state, best);
      ctx.restore();
      return scale;
    },
  };
}
