// GLAZE HOUSE 青花窑 — your glaze trail speeds you up, theirs drags you down.
// Match flow, input, rules and shot judging.
// You are Blue Glaze against the Vermilion AI skip (or a friend on the
// same screen), over 4 or 8 ends, six stones a side, hammer to the
// team that did not score. Or take the eight Shot Lab drills.

import {
  W, H, SHEET, STONE_R, STONES_PER_END, TEAMS, ICE_CONDITIONS,
  CALLED_SHOTS, LAB_DRILLS, clamp, houseDist, inHouse, inGuardZone,
} from "./config.js";
import { makeStone, stepStones, anyMoving, predictPath, MIN_POWER, MAX_POWER, BASE_FRICTION } from "./physics.js";
import { chooseAiShot } from "./ai.js";
import { drawGame } from "./render.js";
import { playClack, playSweep, playRelease, playChime, setMuted, isMuted } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const CALLED_NAMES = { draw: "DRAW 进营", guard: "GUARD 护卫", takeout: "TAKEOUT 击打", freeze: "FREEZE 贴壶" };

const g = {
  mode: "ai", phase: "menu", menuEnds: 4, totalEnds: 4,
  end: 1, hammer: 0, pendingHammer: 0, turnTeam: 0,
  score: [0, 0], endScores: [], thrown: [0, 0],
  stones: [], glaze: [], particles: [],
  ice: ICE_CONDITIONS[1], called: "draw", curl: 1,
  aimAngle: 0, power01: 0.3, chargeDir: 1, prediction: null,
  active: null, aimStone: null, sweeping: false, heat: 0,
  brush: { visible: false, x: 0, y: 0, angle: 0 },
  message: "青花窑开窑", sub: "选一种玩法开始", panelTitle: "", panelBody: "",
  labIndex: 0, labStars: [], time: 0, aiTimer: 0, settleTimer: 0,
  snapshot: null, foeHouseBefore: 0, showcase: false, sweepSoundAt: 0,
};
let buttons = [];
let mouseDown = false;
let spaceDown = false;

const humanControls = (team) => g.mode === "lab" ? team === 0 : g.mode === "2p" ? true : team === 0;
const powerToSpeed = (p) => MIN_POWER + clamp(p, 0, 1) * (MAX_POWER - MIN_POWER);
// Suggested weight adapts to this end's ice, so the starting power
// marker is honest on frost and on glaze alike.
function suggestedPower(called) {
  const friction = BASE_FRICTION * g.ice.friction;
  const distance = { draw: 885, guard: 705, freeze: 855, takeout: 0 }[called] || 885;
  const speed = called === "takeout" ? 402 : Math.sqrt(2 * friction * distance);
  return clamp((speed - MIN_POWER) / (MAX_POWER - MIN_POWER), 0.05, 0.95);
}

function setMessage(message, sub = "") {
  g.message = message;
  g.sub = sub;
}

function addTrail(team, x1, y1, cx, cy, x2, y2, sweptFrom = 2) {
  for (let i = 0; i <= 46; i++) {
    const t = i / 46;
    const x = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * cx + t * t * x2;
    const y = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * cy + t * t * y2;
    g.glaze.push({ x, y, team, swept: t >= sweptFrom });
  }
}

function demoScene() {
  g.stones = [];
  g.glaze = [];
  const place = (team, x, y, cx, cy) => {
    const s = makeStone(team, x, y);
    g.stones.push(s);
    addTrail(team, SHEET.hackX, SHEET.centerY, cx, cy, x, y, 0.72);
    return s;
  };
  place(1, 1048, 336, 620, 300);
  place(0, 1000, 384, 600, 420);
  place(1, 884, 302, 560, 268);
  place(0, 1094, 398, 640, 452);
  place(0, 966, 306, 580, 330);
}

function startEnd() {
  g.stones = [];
  g.glaze = [];
  g.particles = [];
  g.thrown = [0, 0];
  g.heat = 0;
  g.ice = ICE_CONDITIONS[(g.end - 1) % ICE_CONDITIONS.length];
  g.turnTeam = 1 - g.hammer;
  setMessage(
    `第 ${g.end} 局 · ${TEAMS[g.turnTeam].name}先投`,
    `冰面${g.ice.name}：${g.ice.note} · 后手 ${TEAMS[g.hammer].name}`,
  );
  beginTurn();
}

function newMatch(mode) {
  g.mode = mode;
  g.showcase = false;
  g.score = [0, 0];
  g.endScores = [];
  g.end = 1;
  g.totalEnds = g.menuEnds;
  g.hammer = 0;
  if (mode === "lab") {
    g.labIndex = 0;
    g.labStars = [];
    setupLab(0);
  } else {
    startEnd();
  }
}

function setupLab(index) {
  g.labIndex = index;
  g.mode = "lab";
  g.hammer = 0;
  g.turnTeam = 0;
  g.thrown = [0, 0];
  g.glaze = [];
  g.particles = [];
  g.heat = 0;
  g.ice = ICE_CONDITIONS[index % ICE_CONDITIONS.length];
  const drill = LAB_DRILLS[index];
  g.stones = drill.preset.map((p) => {
    const s = makeStone(p.team, p.x, p.y);
    addTrail(p.team, SHEET.hackX, SHEET.centerY, 600, p.y + (p.team ? -46 : 46), p.x, p.y, 0.8);
    return s;
  });
  g.called = drill.shot;
  setMessage(`试炼：${drill.name}`, drill.brief);
  beginTurn();
}

function beginTurn() {
  g.active = null;
  g.sweeping = false;
  g.heat = Math.min(g.heat, 30);
  g.aimStone = makeStone(g.turnTeam, SHEET.hackX, SHEET.centerY);
  g.aimStone.spin = g.curl;
  g.stones.push(g.aimStone);
  g.aimAngle = 0;
  g.power01 = suggestedPower(g.called);
  g.prediction = null;
  if (g.mode === "ai" && g.turnTeam === 1) {
    g.phase = "aiWait";
    g.aiTimer = 1.05;
    setMessage("朱砂队长在读冰…", "它会先喊出这一投，再出手");
  } else {
    g.phase = "aim";
    const who = g.mode === "2p" ? `${TEAMS[g.turnTeam].name}投壶` : "轮到你投壶";
    setMessage(who, `喊投：${CALLED_NAMES[g.called]}`);
  }
}

function deliver(angle, speed, spin) {
  const stone = g.aimStone;
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin;
  stone.moving = true;
  stone.hitSomething = false;
  g.active = stone;
  g.aimStone = null;
  g.snapshot = g.stones
    .filter((s) => s.id !== stone.id && !s.dead)
    .map((s) => ({ id: s.id, x: s.x, y: s.y, team: s.team, guard: inGuardZone(s) }));
  g.foeHouseBefore = g.stones.filter((s) => !s.dead && s.team !== stone.team && inHouse(s)).length;
  g.thrown[stone.team]++;
  g.phase = "slide";
  g.settleTimer = 0;
  playRelease();
  setMessage(
    `${TEAMS[stone.team].name} · ${CALLED_NAMES[g.called]}`,
    humanControls(stone.team) ? "按住空格刷冰！窑火别烧过头" : "朱砂队友正在刷冰…",
  );
}

function burst(x, y, color, n = 14, speed = 90) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    g.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      r: 1.6 + Math.random() * 2.6, life: 0.55 + Math.random() * 0.4, color,
    });
  }
}

function rateCalledShot(stone) {
  const foeAfter = g.stones.filter((s) => !s.dead && s.team !== stone.team && inHouse(s)).length;
  if (stone.dead) return { stars: 0, label: "出界了，这一投作废" };
  if (g.called === "draw") {
    if (!inHouse(stone)) return { stars: 0, label: "没进营，力量或路线偏了" };
    const d = houseDist(stone);
    if (d < 34) return { stars: 3, label: "完美进营，几乎压住圆心！" };
    if (d < 74) return { stars: 2, label: "漂亮的进营" };
    return { stars: 1, label: "进营了，停在营边" };
  }
  if (g.called === "guard") {
    if (!inGuardZone(stone)) return { stars: 0, label: "护卫没停进护卫区" };
    const off = Math.abs(stone.y - SHEET.centerY);
    if (off < 34) return { stars: 3, label: "中线护卫，封门严严实实！" };
    if (off < 80) return { stars: 2, label: "护卫到位" };
    return { stars: 1, label: "护卫偏了些，还能挡一挡" };
  }
  if (g.called === "takeout") {
    const cleared = g.foeHouseBefore - foeAfter;
    if (cleared <= 0) return { stars: 0, label: "没把对方壶清出营" };
    if (inHouse(stone) && cleared >= 2) return { stars: 3, label: "双清！自己还留在营里" };
    if (inHouse(stone)) return { stars: 3, label: "击打成功，自己留在营里！" };
    return { stars: 2, label: "清掉了对方的壶" };
  }
  // freeze
  const foe = g.stones.filter((s) => !s.dead && s.team !== stone.team && s.id !== stone.id);
  const nearest = foe.length ? Math.min(...foe.map((s) => Math.hypot(s.x - stone.x, s.y - stone.y))) : 999;
  if (nearest < 44) return { stars: 3, label: "贴得严丝合缝！" };
  if (nearest < 62) return { stars: 2, label: "贴住了" };
  if (nearest < 92) return { stars: 1, label: "靠近了，还没贴上" };
  return { stars: 0, label: "没贴上对方的壶" };
}

function judgeLab(stone) {
  const drill = LAB_DRILLS[g.labIndex];
  let rating = rateCalledShot(stone);
  // The last two drills also demand beating the stone already counting.
  if (g.labIndex >= 6 && !stone.dead) {
    const foe = g.stones.filter((s) => !s.dead && s.team === 1 && inHouse(s));
    const foeBest = foe.length ? Math.min(...foe.map(houseDist)) : 999;
    if (!(inHouse(stone) && houseDist(stone) < foeBest)) {
      rating = { stars: 0, label: "没停得比朱砂壶更靠圆心，没偷到分" };
    } else if (rating.stars < 2) {
      rating = { stars: 2, label: "偷分成功，比朱砂壶更靠圆心！" };
    }
  }
  g.labStars[g.labIndex] = Math.max(g.labStars[g.labIndex] || 0, rating.stars);
  g.phase = "labDone";
  setMessage(
    rating.stars ? `${"★".repeat(rating.stars)}${"☆".repeat(3 - rating.stars)} ${rating.label}` : `☆☆☆ ${rating.label}`,
    g.labIndex < LAB_DRILLS.length - 1 ? "重试刷星，或进入下一试炼" : "全部试炼完成，回主菜单或重试刷星",
  );
  playChime(rating.stars > 0);
}

function scoreEnd() {
  const inPlay = g.stones.filter((s) => !s.dead && inHouse(s))
    .sort((a, b) => houseDist(a) - houseDist(b));
  let points = [0, 0];
  let headline;
  if (!inPlay.length) {
    headline = "空营，这一局谁也没得分";
    g.pendingHammer = g.hammer;
  } else {
    const winner = inPlay[0].team;
    const foeBest = inPlay.find((s) => s.team !== winner);
    const limit = foeBest ? houseDist(foeBest) : Infinity;
    points[winner] = inPlay.filter((s) => s.team === winner && houseDist(s) < limit).length;
    headline = `${TEAMS[winner].name}拿下 ${points[winner]} 分`;
    g.pendingHammer = 1 - winner;
  }
  g.score[0] += points[0];
  g.score[1] += points[1];
  g.endScores.push(points);
  const matchOver = g.end >= g.totalEnds && g.score[0] !== g.score[1];
  if (matchOver) {
    const champ = g.score[0] > g.score[1] ? 0 : 1;
    g.phase = "matchEnd";
    g.panelTitle = `${TEAMS[champ].name}赢下整场！`;
    g.panelBody = g.mode === "ai"
      ? (champ === 0 ? "青花窑出窑成功，你赢了朱砂队长" : "朱砂队长更胜一筹，再来一局扳回来")
      : `${TEAMS[champ].name}捧起青花奖杯`;
    playChime(champ === 0 || g.mode === "2p");
  } else {
    g.phase = "end";
    g.panelTitle = `第 ${g.end} 局结束`;
    g.panelBody = g.end >= g.totalEnds
      ? `${headline} · 总比分打平，加赛一局定胜负`
      : `${headline} · 下一局后手归${TEAMS[g.pendingHammer].name}`;
    if (g.end >= g.totalEnds) g.totalEnds++;
    playChime(points[0] > 0);
  }
  setMessage(g.panelTitle, g.panelBody);
}

function afterSettle() {
  const stone = g.active;
  g.brush.visible = false;
  g.sweeping = false;
  if (!stone) return;

  // Free guard zone: in the first four deliveries an opponent guard
  // cannot be removed. Break it and the guard is restored, your stone
  // is taken out instead.
  const deliveriesBefore = g.thrown[0] + g.thrown[1] - 1;
  if (g.mode !== "lab" && deliveriesBefore < 4 && g.snapshot) {
    const broken = g.snapshot.find((snap) => {
      if (!snap.guard || snap.team === stone.team) return false;
      const now = g.stones.find((s) => s.id === snap.id);
      return !now || now.dead || !inGuardZone(now);
    });
    if (broken) {
      const guard = g.stones.find((s) => s.id === broken.id);
      if (guard) { guard.dead = false; guard.x = broken.x; guard.y = broken.y; guard.vx = guard.vy = 0; }
      stone.dead = true;
      setMessage("护卫区犯规！", "前四投不能击出对方护卫：护卫复位，你的壶被拿掉");
      playChime(false);
      return finishTurn(stone, true);
    }
  }
  // Hog line: a stone that neither crosses nor touches another is out.
  if (!stone.dead && stone.x < SHEET.farHogX && !stone.hitSomething) {
    stone.dead = true;
    setMessage("没过前卫线，这一投作废", "力量太小了，下一投多给一点");
    playChime(false);
    return finishTurn(stone, true);
  }
  finishTurn(stone, false);
}

function finishTurn(stone, fouled) {
  if (g.mode === "lab") {
    if (fouled) {
      g.phase = "labDone";
      g.labStars[g.labIndex] = Math.max(g.labStars[g.labIndex] || 0, 0);
    } else {
      judgeLab(stone);
    }
    return;
  }
  if (!fouled && humanControls(stone.team)) {
    const rating = rateCalledShot(stone);
    setMessage(
      `${"★".repeat(rating.stars)}${"☆".repeat(3 - rating.stars)} ${rating.label}`,
      g.thrown[0] + g.thrown[1] >= STONES_PER_END * 2 ? "本局最后一投完成" : "轮到对方投壶",
    );
    if (rating.stars >= 2) burst(stone.x, stone.y, "#f2b33d", 22, 120);
  }
  g.active = null;
  if (g.thrown[0] + g.thrown[1] >= STONES_PER_END * 2) {
    scoreEnd();
  } else {
    g.turnTeam = 1 - g.turnTeam;
    // Keep the rating on screen briefly before the next skip steps up.
    g.phase = "pause";
    g.settleTimer = 1.15;
  }
}

function aiDeliver() {
  const skill = clamp(0.42 + g.end * 0.13, 0.42, 0.92);
  const shot = chooseAiShot(
    g.stones.filter((s) => s.id !== g.aimStone.id),
    1, g.ice, STONES_PER_END - g.thrown[1], g.hammer, skill, Math.random,
  );
  g.called = shot.called;
  g.curl = shot.spin;
  setMessage(`朱砂喊投：${CALLED_NAMES[shot.called]}`, "看它这一投停在哪里");
  deliver(shot.angle, shot.power, shot.spin);
}

function update(dt) {
  g.time += dt;
  for (const p of g.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.92; p.vy *= 0.92; p.life -= dt * 1.4;
  }
  g.particles = g.particles.filter((p) => p.life > 0);
  if (g.showcase) return;

  if (g.phase === "aim" || g.phase === "charge") {
    if (g.phase === "charge") {
      g.power01 += g.chargeDir * dt * 0.46;
      if (g.power01 >= 1) { g.power01 = 1; g.chargeDir = -1; }
      if (g.power01 <= 0) { g.power01 = 0; g.chargeDir = 1; }
    }
    g.prediction = predictPath(
      SHEET.hackX, SHEET.centerY, g.aimAngle, powerToSpeed(g.power01),
      g.curl, g.ice, g.glaze, g.turnTeam,
    );
    if (g.aimStone) g.aimStone.angle += dt * 0.6;
  }

  if (g.phase === "aiWait") {
    g.aiTimer -= dt;
    if (g.aiTimer <= 0) aiDeliver();
  }

  if (g.phase === "pause") {
    g.settleTimer -= dt;
    if (g.settleTimer <= 0) beginTurn();
  }

  if (g.phase === "slide" && g.active) {
    const stone = g.active;
    const human = humanControls(stone.team);
    g.sweeping = human
      ? (spaceDown || mouseDown) && Math.hypot(stone.vx, stone.vy) > 30
      : stone.x > SHEET.farHogX - 160 && stone.x < SHEET.houseX && Math.sin(g.time * 2.2) > -0.2;
    g.heat = clamp(g.heat + (g.sweeping ? 40 * dt : -30 * dt), 0, 100);
    if (g.sweeping && g.time - g.sweepSoundAt > 0.24) {
      g.sweepSoundAt = g.time;
      playSweep();
    }
    const steps = 3;
    for (let i = 0; i < steps; i++) {
      const events = stepStones(g.stones, g.glaze, g.ice, dt / steps, g.sweeping ? 1 : 0, g.heat, stone.id);
      for (const e of events) {
        if (e.speed > 26) {
          playClack(e.speed);
          burst((e.a.x + e.b.x) / 2, (e.a.y + e.b.y) / 2, "#ffffff", 10, 70);
        }
      }
    }
    const speed = Math.hypot(stone.vx, stone.vy);
    if (speed > 24) {
      const a = Math.atan2(stone.vy, stone.vx);
      g.brush.visible = true;
      g.brush.x = stone.x + Math.cos(a) * 40;
      g.brush.y = stone.y + Math.sin(a) * 40;
      g.brush.angle = a;
      if (g.sweeping) burst(g.brush.x, g.brush.y, "#bcd2ff", 2, 46);
    } else {
      g.brush.visible = false;
    }
    if (!anyMoving(g.stones)) {
      g.settleTimer += dt;
      if (g.settleTimer > 0.45) afterSettle();
    } else {
      g.settleTimer = 0;
    }
  }
}

// ---------- input ----------
function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (W / rect.width),
    y: (event.clientY - rect.top) * (H / rect.height),
  };
}

function handleAction(action) {
  if (action.startsWith("mode:")) newMatch(action.slice(5));
  else if (action === "ends") g.menuEnds = g.menuEnds === 4 ? 8 : 4;
  else if (action.startsWith("call:")) {
    if (g.phase === "aim") {
      g.called = action.slice(5);
      g.power01 = suggestedPower(g.called);
      setMessage(`喊投：${CALLED_NAMES[g.called]}`, CALLED_SHOTS.find((s) => s.id === g.called).hint);
    }
  } else if (action === "nextEnd") {
    g.end++;
    g.hammer = g.pendingHammer;
    startEnd();
  } else if (action === "menu") {
    g.phase = "menu";
    g.mode = "ai";
    demoScene();
    setMessage("青花窑开窑", "选一种玩法开始");
  } else if (action === "labRetry") setupLab(g.labIndex);
  else if (action === "labNext") setupLab(Math.min(g.labIndex + 1, LAB_DRILLS.length - 1));
}

canvas.addEventListener("pointermove", (event) => {
  if (g.phase !== "aim" && g.phase !== "charge") return;
  const p = canvasPos(event);
  const angle = Math.atan2(p.y - SHEET.centerY, Math.max(60, p.x - SHEET.hackX));
  g.aimAngle = clamp(angle, -0.24, 0.24);
});

canvas.addEventListener("pointerdown", (event) => {
  const p = canvasPos(event);
  const hit = buttons.find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (hit) { handleAction(hit.action); return; }
  mouseDown = true;
  if (g.phase === "aim") {
    const angle = Math.atan2(p.y - SHEET.centerY, Math.max(60, p.x - SHEET.hackX));
    g.aimAngle = clamp(angle, -0.24, 0.24);
  }
  if (g.phase === "aim" && humanControls(g.turnTeam)) {
    g.phase = "charge";
    g.chargeDir = 1;
  }
});

window.addEventListener("pointerup", () => {
  const wasDown = mouseDown;
  mouseDown = false;
  if (wasDown && g.phase === "charge") {
    deliver(g.aimAngle, powerToSpeed(g.power01), g.curl);
  }
});

window.addEventListener("keydown", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    if (!spaceDown && g.phase === "aim" && humanControls(g.turnTeam)) {
      g.phase = "charge";
      g.chargeDir = 1;
    }
    spaceDown = true;
  }
  const key = event.key.toLowerCase();
  if (key === "q" && g.phase === "aim") g.curl = -1;
  if (key === "e" && g.phase === "aim") g.curl = 1;
  if (key === "arrowup" && g.phase === "aim") g.aimAngle = clamp(g.aimAngle - 0.004, -0.24, 0.24);
  if (key === "arrowdown" && g.phase === "aim") g.aimAngle = clamp(g.aimAngle + 0.004, -0.24, 0.24);
  const call = CALLED_SHOTS.find((s) => s.key === key);
  if (call) handleAction(`call:${call.id}`);
  if (key === "m") {
    setMuted(!isMuted());
    setMessage(isMuted() ? "已静音" : "声音打开", g.sub);
  }
  if (key === "r" && g.mode === "lab" && g.phase === "labDone") setupLab(g.labIndex);
  if (key === "escape") handleAction("menu");
});

window.addEventListener("keyup", (event) => {
  if (event.code === "Space") {
    spaceDown = false;
    if (g.phase === "charge") deliver(g.aimAngle, powerToSpeed(g.power01), g.curl);
  }
});

// ---------- showcase states for screenshots ----------
// Real game states, frozen mid-action: cover sweep, aiming a takeout,
// the end scorecard, and a Shot Lab freeze drill.
function showcase(name) {
  g.showcase = true;
  g.mode = "ai";
  g.totalEnds = 4;
  demoScene();
  if (name === "cover") {
    g.phase = "slide";
    g.end = 3; g.score = [3, 2]; g.hammer = 0; g.thrown = [4, 3];
    g.called = "draw"; g.heat = 62; g.sweeping = true; g.turnTeam = 0;
    const active = makeStone(0, 782, 332);
    active.vx = 210; active.vy = 26; active.moving = true;
    g.stones.push(active);
    g.active = active;
    addTrail(0, SHEET.hackX, SHEET.centerY, 470, 276, 782, 332, 0.45);
    // Extra stones mid-sheet so the cover frame reads full, end to end.
    const midBlue = makeStone(0, 706, 448);
    const midRed = makeStone(1, 648, 258);
    g.stones.push(midBlue, midRed);
    addTrail(0, SHEET.hackX, SHEET.centerY, 430, 478, 706, 448, 0.7);
    addTrail(1, SHEET.hackX, SHEET.centerY, 420, 238, 648, 258, 0.7);
    // Collision moment at the house edge: blue has just clipped red,
    // ice chips still in the air, red sliding away with motion ghosts.
    const hitBlue = makeStone(0, 926, 272);
    const hitRed = makeStone(1, 960, 250);
    hitRed.vx = 150; hitRed.vy = -70; hitRed.moving = true;
    g.stones.push(hitBlue, hitRed);
    addTrail(0, SHEET.hackX, SHEET.centerY, 560, 238, 926, 272, 0.35);
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2 + (i % 5) * 0.35;
      const d = 16 + (i % 7) * 9;
      g.particles.push({
        x: 943 + Math.cos(a) * d, y: 261 + Math.sin(a) * d * 0.7,
        vx: Math.cos(a) * 60, vy: Math.sin(a) * 40,
        r: 2.2 + (i % 4), life: 1,
        color: i % 3 ? "#ffffff" : "#f2b33d",
      });
    }
    g.brush = { visible: true, x: 846, y: 322, angle: 0.1 };
    setMessage("SWEEP! Kiln heat rising", "Ride your own slick glaze home");
  } else if (name === "aim") {
    g.phase = "aim";
    g.end = 2; g.score = [2, 2]; g.hammer = 1; g.thrown = [3, 3];
    g.called = "takeout"; g.curl = 1; g.turnTeam = 0; g.power01 = 0.68;
    g.aimAngle = -0.035;
    g.aimStone = makeStone(0, SHEET.hackX, SHEET.centerY);
    g.stones.push(g.aimStone);
    g.prediction = predictPath(SHEET.hackX, SHEET.centerY, g.aimAngle, powerToSpeed(g.power01), g.curl, g.ice, g.glaze, 0);
    setMessage("Called: TAKEOUT 击打", "Hold to charge, release to deliver");
  } else if (name === "score") {
    g.phase = "end";
    g.end = 2; g.score = [4, 1]; g.hammer = 0; g.thrown = [6, 6];
    g.endScores = [[2, 0], [2, 1]];
    g.panelTitle = "第 2 局结束";
    g.panelBody = "青花拿下 2 分 · 下一局后手归朱砂";
    setMessage("第 2 局结束", "青花拿下 2 分");
  } else if (name === "lab") {
    g.mode = "lab";
    g.phase = "aim";
    g.labIndex = 4;
    g.labStars = [3, 2, 3, 2];
    g.score = [0, 0]; g.hammer = 0; g.thrown = [0, 0];
    g.called = "freeze"; g.curl = -1; g.turnTeam = 0; g.power01 = 0.31;
    g.aimAngle = 0.045;
    g.aimStone = makeStone(0, SHEET.hackX, SHEET.centerY);
    g.stones.push(g.aimStone);
    g.prediction = predictPath(SHEET.hackX, SHEET.centerY, g.aimAngle, powerToSpeed(g.power01), g.curl, g.ice, g.glaze, 0);
    setMessage("FREEZE TO THE RED", "Don't knock it away · 别撞远");
  }
}

const hash = window.location.hash.replace("#", "");
if (["cover", "aim", "score", "lab"].includes(hash)) showcase(hash);
else {
  demoScene();
  setMessage("青花窑开窑", "选一种玩法开始");
}

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  update(dt);
  buttons = drawGame(ctx, g);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
