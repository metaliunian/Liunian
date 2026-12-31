// Stone physics: friction, curl, sweeping, glaze trails and collisions.
//
// The signature rule of GLAZE HOUSE: a sliding stone lays a ribbon of
// glaze on the ice. Your own glaze is slick (the next stone carries
// further on it); the opponent's glaze is tacky (it grabs and slows).
// Sweeping polishes the glaze brighter and slicker still, but sweep too
// hard for too long and kiln heat melts the surface — the stone starts
// to curl wildly. Every trail on screen is therefore also information.

import { SHEET, STONE_R, clamp } from "./config.js";

export const BASE_FRICTION = 47;      // px/s^2 on neutral ice
export const BASE_CURL = 7.2;        // lateral px/s^2 at full rotation
export const MIN_POWER = 185;         // delivery speed range, px/s
export const MAX_POWER = 505;

let nextStoneId = 1;
export function makeStone(team, x, y) {
  return {
    id: nextStoneId++, team, x, y, vx: 0, vy: 0,
    spin: 1, angle: Math.random() * Math.PI * 2,
    moving: false, dead: false, hitSomething: false, trailAt: 0,
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

// How slick is the ice under a stone? Sample the glaze ribbons nearby.
export function glazeFactor(stone, glaze) {
  let own = 0, foe = 0;
  for (let i = glaze.length - 1; i >= 0; i--) {
    const g = glaze[i];
    const dx = g.x - stone.x, dy = g.y - stone.y;
    if (dx * dx + dy * dy > 484) continue;              // within 22px
    if (g.team === stone.team) own += g.swept ? 1.6 : 1;
    else foe += g.swept ? 1.3 : 1;
    if (own + foe > 6) break;
  }
  return clamp(1 - own * 0.045 + foe * 0.055, 0.8, 1.22);
}

// Advance every moving stone by dt. `sweep` is 0..1 for the delivered
// stone only; `heat` is the kiln-heat meter while sweeping.
// Returns collision events [{a, b, speed}] for sound and sparks.
export function stepStones(stones, glaze, ice, dt, sweep, heat, activeId, layGlaze = true) {
  const events = [];
  for (const s of stones) {
    if (s.dead) continue;
    const speed = Math.hypot(s.vx, s.vy);
    if (speed < 5) { s.vx = 0; s.vy = 0; s.moving = false; continue; }
    s.moving = true;
    const ux = s.vx / speed, uy = s.vy / speed;

    // Curl: lateral acceleration, stronger as the stone slows — the
    // classic late break. Sweeping straightens it; melting heat bends it.
    let curlK = BASE_CURL * ice.curl * clamp(190 / speed, 0.45, 1.7);
    let friction = BASE_FRICTION * ice.friction * glazeFactor(s, glaze);
    if (s.id === activeId && sweep > 0) {
      friction *= 1 - 0.42 * sweep;
      curlK *= heat > 85 ? 1.55 : 1 - 0.55 * sweep;
    }
    const px = -uy, py = ux;                            // right of travel
    s.vx += px * s.spin * curlK * dt;
    s.vy += py * s.spin * curlK * dt;

    const slowed = Math.max(0, speed - friction * dt);
    const ns = Math.hypot(s.vx, s.vy) || 1;
    s.vx = (s.vx / ns) * slowed;
    s.vy = (s.vy / ns) * slowed;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle += s.spin * dt * clamp(speed / 160, 0.2, 1.6);

    // Lay glaze ribbon points as the stone travels.
    if (glaze && layGlaze && speed > 40) {
      s.trailAt -= speed * dt;
      if (s.trailAt <= 0) {
        s.trailAt = 13;
        glaze.push({ x: s.x, y: s.y, team: s.team, swept: s.id === activeId && sweep > 0 });
        if (glaze.length > 2600) glaze.splice(0, glaze.length - 2600);
      }
    }

    // Out of play: past the back line or off either side of the sheet.
    if (s.x > SHEET.right - 6 || s.y < SHEET.top + 4 || s.y > SHEET.bottom - 4 || s.x < SHEET.left - 30) {
      s.dead = true; s.vx = 0; s.vy = 0; s.moving = false;
    }
  }

  // Equal-mass elastic collisions with a little energy loss.
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i], b = stones[j];
      if (a.dead || b.dead) continue;
      let dx = b.x - a.x, dy = b.y - a.y;
      let d = Math.hypot(dx, dy);
      const min = STONE_R * 2;
      if (d >= min) continue;
      if (d < 0.01) { dx = 1; dy = 0; d = 1; }
      const nx = dx / d, ny = dy / d;
      const push = (min - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
      const along = rvx * nx + rvy * ny;
      if (along < 0) {
        const impulse = -(1 + 0.93) * along / 2;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        a.hitSomething = true; b.hitSomething = true;
        a.moving = b.moving = true;
        // A struck stone picks up a whisper of the striker's rotation.
        b.spin = clamp(b.spin + a.spin * 0.25, -1.4, 1.4);
        events.push({ a, b, speed: -along });
      }
    }
  }
  return events;
}

export function anyMoving(stones) {
  return stones.some((s) => !s.dead && Math.hypot(s.vx, s.vy) >= 5);
}

// Predict the delivered stone's path with no collisions — the dashed
// aim line. It bends with curl and stops where the weight runs out.
export function predictPath(x, y, angle, power, spin, ice, glaze, team) {
  const ghost = makeStone(team, x, y);
  ghost.vx = Math.cos(angle) * power;
  ghost.vy = Math.sin(angle) * power;
  ghost.spin = spin;
  const points = [{ x, y }];
  const noGlaze = [];
  for (let t = 0; t < 14; t += 1 / 30) {
    stepStones([ghost], glaze || noGlaze, ice, 1 / 30, 0, 0, -1, false);
    if (t % 0.12 < 1 / 30) points.push({ x: ghost.x, y: ghost.y });
    if (ghost.dead || !ghost.moving) break;
  }
  return { points, stop: { x: ghost.x, y: ghost.y, dead: ghost.dead } };
}

// Full simulation used by the AI skip to search candidate deliveries.
export function simulateDelivery(stones, team, angle, power, spin, ice) {
  const sim = cloneStones(stones);
  const shooter = makeStone(team, SHEET.hackX, SHEET.centerY);
  shooter.vx = Math.cos(angle) * power;
  shooter.vy = Math.sin(angle) * power;
  shooter.spin = spin;
  sim.push(shooter);
  const noGlaze = [];
  for (let t = 0; t < 13; t += 1 / 30) {
    stepStones(sim, noGlaze, ice, 1 / 30, 0, 0, -1, false);
    if (!anyMoving(sim)) break;
  }
  return { stones: sim, shooter };
}
