// The AI skip: it searches real deliveries through the same physics
// the player uses, then picks the shot whose simulated finish it likes
// best. It calls its shot out loud — draw, guard, takeout or freeze —
// so the player can read the intention and plan the reply.

import { SHEET, houseDist, inHouse, inGuardZone } from "./config.js";
import { simulateDelivery } from "./physics.js";

// Score a finished position from `team`'s point of view.
export function evaluatePosition(stones, team, stonesLeft, hammer) {
  const mine = stones.filter((s) => !s.dead && s.team === team);
  const foe = stones.filter((s) => !s.dead && s.team !== team);
  const myHouse = mine.filter(inHouse).sort((a, b) => houseDist(a) - houseDist(b));
  const foeHouse = foe.filter(inHouse).sort((a, b) => houseDist(a) - houseDist(b));
  let score = 0;

  // Counting stones are the whole game; proximity breaks the tie.
  const foeBest = foeHouse.length ? houseDist(foeHouse[0]) : 999;
  const myBest = myHouse.length ? houseDist(myHouse[0]) : 999;
  for (const s of myHouse) if (houseDist(s) < foeBest) score += 120 - houseDist(s) * 0.55;
  for (const s of foeHouse) if (houseDist(s) < myBest) score -= 120 - houseDist(s) * 0.55;
  if (myHouse.length && !foeHouse.length) score += 45;
  if (foeHouse.length && !myHouse.length) score -= 45;

  // Guards matter most when there are stones left to hide behind them,
  // and a centre guard in front of your own counting stone is gold.
  for (const s of mine) {
    if (!inGuardZone(s)) continue;
    score += Math.abs(s.y - SHEET.centerY) < 55 ? 34 : 16;
    if (myHouse.length && Math.abs(s.y - myHouse[0].y) < 60) score += 26;
  }
  for (const s of foe) if (inGuardZone(s)) score -= 12;

  // With hammer and few stones left, keeping the end blank-ish and
  // holding last stone is worth a little; without hammer, steal.
  if (stonesLeft <= 1) score += hammer === team ? 6 : -4;
  return score;
}

function nameTheShot(before, after, team, shooter) {
  const foeBefore = before.filter((s) => !s.dead && s.team !== team && inHouse(s)).length;
  const foeAfter = after.filter((s) => !s.dead && s.team !== team && inHouse(s)).length;
  if (foeAfter < foeBefore) return "takeout";
  if (!shooter.dead && inGuardZone(shooter)) return "guard";
  const foe = after.filter((s) => !s.dead && s.team !== team);
  if (!shooter.dead && foe.some((s) => Math.hypot(s.x - shooter.x, s.y - shooter.y) < 52)) return "freeze";
  return "draw";
}

// Search angle x power x curl. `skill` 0..1 adds human wobble to the
// chosen delivery so early ends are beatable and later ends bite.
export function chooseAiShot(stones, team, ice, stonesLeft, hammer, skill, rng) {
  const baseAngle = Math.atan2(SHEET.centerY - SHEET.centerY, SHEET.houseX - SHEET.hackX);
  let best = null;
  const powers = [248, 262, 276, 290, 302, 316, 332, 352, 378, 410, 448];
  for (const spin of [-1, 1]) {
    for (let ai = -6; ai <= 6; ai++) {
      const angle = baseAngle + ai * 0.011 - spin * 0.052;
      for (const power of powers) {
        const { stones: after, shooter } = simulateDelivery(stones, team, angle, power, spin, ice);
        let value = evaluatePosition(after, team, stonesLeft, hammer);
        if (shooter.dead) value -= 55;                    // wasted stone
        if (!shooter.dead && shooter.x < SHEET.farHogX && !shooter.hitSomething) value -= 80;
        value += rng() * 7;                               // variety
        if (!best || value > best.value) best = { angle, power, spin, value, after, shooter };
      }
    }
  }
  const wobble = 1 - skill;
  best.angle += (rng() - 0.5) * 0.02 * wobble;
  best.power += (rng() - 0.5) * 26 * wobble;
  best.called = nameTheShot(stones, best.after, team, best.shooter);
  return best;
}
