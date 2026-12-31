// Physics and rules self-tests for GLAZE HOUSE.
// Run: node --test tests/physics.test.mjs
// These pin the signature glaze rule and the basic delivery weights so a
// tuning change that breaks the game fails loudly instead of silently.

import test from "node:test";
import assert from "node:assert/strict";
import { SHEET, ICE_CONDITIONS, inHouse, houseDist } from "../game/src/config.js";
import {
  makeStone, glazeFactor, stepStones, predictPath, simulateDelivery,
} from "../game/src/physics.js";

const keen = ICE_CONDITIONS[1]; // 窑光 KEEN, friction 0.92

function ribbon(team, x, y, swept = false) {
  const pts = [];
  for (let i = 0; i < 3; i++) pts.push({ team, x: x + i * 3, y, swept });
  return pts;
}

test("own glaze is slick, opponent glaze is tacky", () => {
  const stone = makeStone(0, 600, SHEET.centerY);
  assert.equal(glazeFactor(stone, []), 1);
  assert.ok(glazeFactor(stone, ribbon(0, 600, SHEET.centerY)) < 1,
    "own glaze should cut friction");
  assert.ok(glazeFactor(stone, ribbon(1, 600, SHEET.centerY)) > 1,
    "opponent glaze should add friction");
  assert.ok(
    glazeFactor(stone, ribbon(0, 600, SHEET.centerY, true)) <
    glazeFactor(stone, ribbon(0, 600, SHEET.centerY)),
    "swept own glaze is slicker still");
});

test("a draw weight stops in the house", () => {
  const { shooter } = simulateDelivery([], 0, 0, 280, 0, keen);
  assert.ok(inHouse(shooter), `stopped at x=${shooter.x.toFixed(0)}`);
  assert.ok(houseDist(shooter) < SHEET.houseR);
});

test("a takeout weight reaches the house with pace", () => {
  const target = makeStone(1, SHEET.houseX, SHEET.centerY);
  const { stones, shooter } = simulateDelivery([target], 0, 0, 420, 0, keen);
  const struck = stones[0];
  const moved = Math.hypot(struck.x - SHEET.houseX, struck.y - SHEET.centerY);
  assert.ok(moved > 60 || struck.dead, "target should be driven out");
  assert.ok(shooter.x > SHEET.farHogX, "shooter crosses the hog line");
  assert.ok(stones.every((s) => Number.isFinite(s.x) && Number.isFinite(s.y)));
});

test("curl bends the predicted path sideways", () => {
  const straight = predictPath(SHEET.hackX, SHEET.centerY, 0, 300, 0, keen, [], 0);
  const curled = predictPath(SHEET.hackX, SHEET.centerY, 0, 300, 1, keen, [], 0);
  assert.ok(Math.abs(curled.stop.y - straight.stop.y) > 8,
    "spin should move the stop point off the centre line");
  assert.ok(curled.points.length > 10, "prediction has a path to draw");
});

test("sweeping carries a stone further than not sweeping", () => {
  const run = (sweep) => {
    const s = makeStone(0, SHEET.hackX, SHEET.centerY);
    s.vx = 300; s.moving = true;
    for (let t = 0; t < 13; t += 1 / 30) {
      stepStones([s], [], keen, 1 / 30, sweep, 40, s.id, false);
      if (!s.moving) break;
    }
    return s.x;
  };
  assert.ok(run(1) > run(0) + 20, "sweep should add carry");
});

test("stones never tunnel through each other", () => {
  const a = makeStone(0, 900, SHEET.centerY);
  const b = makeStone(1, 940, SHEET.centerY);
  a.vx = 260; a.moving = true;
  const stones = [a, b];
  for (let t = 0; t < 4; t += 1 / 30) stepStones(stones, [], keen, 1 / 30, 0, 0, a.id, false);
  assert.ok(b.x > 940 + 30, "struck stone moves away");
  assert.ok(a.x < b.x, "shooter stays behind the stone it hit");
});
