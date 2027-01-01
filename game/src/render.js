// Rendering: a blue-and-white porcelain sheet under kiln light.
// Everything is drawn with canvas paths — cobalt rings, ink mountains,
// glaze ribbons, granite stones and the brush — so the game needs no
// image files and every screenshot is the game's own art.

import { W, H, SHEET, STONE_R, STONES_PER_END, TEAMS, CALLED_SHOTS, LAB_DRILLS, clamp, houseDist } from "./config.js";

const FONT = '"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = "left", weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(str, x, y);
}

export function drawButton(ctx, buttons, x, y, w, h, label, action, primary = false, size = 19) {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = primary ? "#2456c8" : "rgba(240,244,255,0.94)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = primary ? "#9db9ff" : "#2456c8";
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, size, primary ? "#ffffff" : "#173a8f", "center", 800);
  buttons.push({ x, y, w, h, action });
}

function drawBackground(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#16204e");
  grad.addColorStop(0.55, "#141d45");
  grad.addColorStop(1, "#080e28");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Kiln sparks drifting in the dark room around the sheet.
  ctx.fillStyle = "rgba(255,190,110,0.5)";
  for (let i = 0; i < 42; i++) {
    const x = (i * 173) % W, y = (i * 97) % H;
    if (y > SHEET.top - 8 && y < SHEET.bottom + 8) continue;
    ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawSheet(ctx, g) {
  const { left, right, top, bottom, centerY, houseX, houseR } = SHEET;
  // Porcelain slab with a cobalt patterned rim.
  rr(ctx, left - 10, top - 10, right - left + 20, bottom - top + 20, 26);
  ctx.fillStyle = "#1d3f9e"; ctx.fill();
  rr(ctx, left, top, right - left, bottom - top, 18);
  const ice = ctx.createLinearGradient(left, top, right, bottom);
  ice.addColorStop(0, "#eef3fb");
  ice.addColorStop(0.5, "#dde8f6");
  ice.addColorStop(1, "#cfdff2");
  ctx.fillStyle = ice; ctx.fill();
  ctx.save();
  rr(ctx, left, top, right - left, bottom - top, 18);
  ctx.clip();

  // Pebble texture: deterministic speckles so the ice never shimmers.
  ctx.fillStyle = "rgba(90,125,190,0.13)";
  for (let i = 0; i < 520; i++) {
    const x = left + ((i * 389) % (right - left));
    const y = top + ((i * 211) % (bottom - top));
    ctx.fillRect(x, y, 2.2, 2.2);
  }
  // Ink-wash mountains along the far and near edges of the sheet.
  for (const flip of [0, 1]) {
    ctx.beginPath();
    const baseY = flip ? bottom : top;
    const dir = flip ? -1 : 1;
    ctx.moveTo(left, baseY);
    for (let x = left; x <= right; x += 46) {
      const peak = 16 + 22 * Math.abs(Math.sin(x * 0.011 + flip * 2.4));
      ctx.lineTo(x + 23, baseY + dir * peak);
      ctx.lineTo(x + 46, baseY);
    }
    ctx.closePath();
    ctx.fillStyle = "rgba(36,86,200,0.10)";
    ctx.fill();
  }
  // Cobalt wave pattern down both long edges.
  ctx.strokeStyle = "rgba(36,86,200,0.35)";
  ctx.lineWidth = 2;
  for (let x = left + 14; x < right - 10; x += 30) {
    for (const y of [top + 13, bottom - 13]) {
      ctx.beginPath(); ctx.arc(x, y, 10, Math.PI, 0); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + 15, y, 10, Math.PI, 0); ctx.stroke();
    }
  }

  // Faint porcelain medallions down the empty run of the sheet.
  ctx.strokeStyle = "rgba(36,86,200,0.13)";
  ctx.lineWidth = 3;
  for (const [mx, my, mr] of [[330, 210, 62], [520, 492, 78], [660, 196, 48]]) {
    ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(mx, my, mr * 0.62, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(mx + Math.cos(a) * mr * 0.81, my + Math.sin(a) * mr * 0.81, mr * 0.16, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  text(ctx, "青 花 窑", 452, centerY - 118, 44, "rgba(36,86,200,0.10)", "center", 900);

  // Centre line, hog lines, tee and back lines.
  ctx.strokeStyle = "rgba(36,86,200,0.45)";
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath(); ctx.moveTo(left + 8, centerY); ctx.lineTo(right - 8, centerY); ctx.stroke();
  ctx.setLineDash([]);
  const line = (x, color, width) => {
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x, top + 6); ctx.lineTo(x, bottom - 6); ctx.stroke();
  };
  line(SHEET.nearHogX, "rgba(214,58,42,0.55)", 5);
  line(SHEET.farHogX, "rgba(214,58,42,0.75)", 6);
  line(houseX, "rgba(36,86,200,0.5)", 3);
  line(SHEET.backX, "rgba(36,86,200,0.55)", 4);
  text(ctx, "HOG LINE", SHEET.farHogX, top + 30, 15, "#b03024", "center", 800);
  text(ctx, "GUARD ZONE", (SHEET.farHogX + houseX - houseR) / 2, bottom - 30, 15, "rgba(23,58,143,0.75)", "center", 800);

  // The house: cobalt, porcelain white, vermilion, gold button.
  const rings = [
    [houseR, "#2456c8"], [76, "#f4f7ff"], [40, "#d63a2a"], [15, "#f2b33d"],
  ];
  for (const [r, color] of rings) {
    ctx.beginPath(); ctx.arc(houseX, centerY, r, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,0.65)"; ctx.stroke();
  }
  // Porcelain petal marks inside the twelve-foot ring.
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(houseX + Math.cos(a) * 94, centerY + Math.sin(a) * 94, 9, a, a + Math.PI);
    ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(houseX, centerY, 4, 0, Math.PI * 2);
  ctx.fillStyle = "#173a8f"; ctx.fill();
  text(ctx, "THE HOUSE", houseX, top + 30, 16, "#173a8f", "center", 900);

  // Hack marks at the delivery end.
  ctx.fillStyle = "#173a8f";
  rr(ctx, SHEET.hackX - 26, centerY - 30, 12, 60, 5); ctx.fill();
  text(ctx, "HACK", SHEET.hackX, bottom - 30, 15, "rgba(23,58,143,0.75)", "center", 800);

  // Red seal stamp, like a potter's mark on finished ware.
  ctx.save();
  ctx.translate(right - 52, top + 52);
  ctx.rotate(0.06);
  rr(ctx, -24, -24, 48, 48, 7);
  ctx.fillStyle = "rgba(190,42,30,0.92)"; ctx.fill();
  text(ctx, "青花", 0, -11, 19, "#fff", "center", 900);
  text(ctx, "窑", 0, 12, 19, "#fff", "center", 900);
  ctx.restore();
  ctx.restore();

  // Ice condition tag on the sheet corner.
  rr(ctx, left + 14, top + 14, 196, 34, 9);
  ctx.fillStyle = "rgba(23,58,143,0.88)"; ctx.fill();
  text(ctx, `ICE · ${g.ice.name}`, left + 112, top + 32, 16, "#ffffff", "center", 800);
}

function drawGlaze(ctx, g) {
  // Ribbons first, so stones slide on top of their own glaze.
  for (const team of [0, 1]) {
    ctx.lineCap = "round";
    for (const sweptPass of [false, true]) {
      ctx.beginPath();
      let pen = false;
      for (const p of g.glaze) {
        if (p.team !== team || p.swept !== sweptPass) { pen = false; continue; }
        if (!pen) { ctx.moveTo(p.x, p.y); pen = true; }
        else ctx.lineTo(p.x, p.y);
      }
      const passes = sweptPass
        ? [[16, 0.20], [11, 0.42], [4.5, 0.68]]
        : [[13, 0.14], [9, 0.28], [3.5, 0.44]];
      for (const [width, alpha] of passes) {
        ctx.strokeStyle = team === 0
          ? `rgba(70,130,255,${alpha})`
          : `rgba(255,110,80,${alpha})`;
        ctx.lineWidth = width;
        ctx.stroke();
      }
    }
  }
}

export function drawStone(ctx, s, highlight = false) {
  if (s.dead) return;
  const speed = Math.hypot(s.vx || 0, s.vy || 0);
  if (speed > 120) {
    for (let i = 3; i >= 1; i--) {
      ctx.beginPath();
      ctx.arc(s.x - s.vx * 0.045 * i, s.y - s.vy * 0.045 * i, STONE_R - i * 1.5, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(220,232,255,${0.20 - i * 0.045})`;
      ctx.fill();
    }
  }
  const team = TEAMS[s.team];
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.beginPath(); ctx.ellipse(3, 6, STONE_R, STONE_R * 0.82, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(20,35,80,0.28)"; ctx.fill();
  const body = ctx.createRadialGradient(-6, -7, 3, 0, 0, STONE_R + 2);
  body.addColorStop(0, "#f2f4f8");
  body.addColorStop(0.55, "#aab3c2");
  body.addColorStop(1, "#5d6779");
  ctx.beginPath(); ctx.arc(0, 0, STONE_R, 0, Math.PI * 2);
  ctx.fillStyle = body; ctx.fill();
  ctx.lineWidth = highlight ? 3.4 : 1.6;
  ctx.strokeStyle = highlight ? "#f2b33d" : "#39435a";
  ctx.stroke();
  // Coloured running band and the handle, rotating with the stone.
  ctx.beginPath(); ctx.arc(0, 0, STONE_R - 4.5, 0, Math.PI * 2);
  ctx.lineWidth = 6; ctx.strokeStyle = team.color; ctx.stroke();
  ctx.rotate(s.angle);
  ctx.fillStyle = team.deep;
  rr(ctx, -9, -8, 4.6, 16, 2.3); ctx.fill();
  rr(ctx, 4.4, -8, 4.6, 16, 2.3); ctx.fill();
  rr(ctx, -11, -3.6, 22, 7.2, 3.6); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = "#f2b33d"; ctx.fill();
  ctx.restore();
}

function drawBrush(ctx, g) {
  if (!g.brush.visible) return;
  const { x, y, angle } = g.brush;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // Swept shine in front of the stone.
  ctx.beginPath(); ctx.ellipse(12, 0, 36, 22, 0, 0, Math.PI * 2);
  ctx.fillStyle = g.heat > 85 ? "rgba(255,150,70,0.38)" : "rgba(255,255,255,0.42)";
  ctx.fill();
  const scrub = Math.sin(g.time * 26) * 6;

  // Teammate silhouette in team colours, leaning into the sweep:
  // filled shapes (jacket, trousers, cap) so it reads at screenshot size.
  const lean = scrub;
  ctx.fillStyle = "#173a8f";
  ctx.beginPath(); // back leg
  ctx.moveTo(-48, lean - 6); ctx.lineTo(-66, lean + 24); ctx.lineTo(-58, lean + 27); ctx.lineTo(-42, lean + 2);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); // front leg
  ctx.moveTo(-44, lean - 4); ctx.lineTo(-30, lean + 24); ctx.lineTo(-22, lean + 21); ctx.lineTo(-36, lean - 2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#2456c8";
  ctx.beginPath(); // jacket torso, leaning forward
  ctx.moveTo(-64, lean - 38); ctx.lineTo(-52, lean - 42); ctx.lineTo(-40, lean - 8); ctx.lineTo(-52, lean - 2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ffffff"; // jacket stripe
  ctx.beginPath();
  ctx.moveTo(-60, lean - 30); ctx.lineTo(-50, lean - 33); ctx.lineTo(-44, lean - 14); ctx.lineTo(-53, lean - 11);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#2456c8"; ctx.lineCap = "round"; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(-54, lean - 34); ctx.lineTo(-18, lean - 8); ctx.stroke(); // arms
  ctx.beginPath(); ctx.arc(-63, lean - 49, 9.5, 0, Math.PI * 2); // head
  ctx.fillStyle = "#e8b98d"; ctx.fill();
  ctx.beginPath(); ctx.arc(-63, lean - 52, 9.5, Math.PI * 0.95, Math.PI * 2.05); // cap
  ctx.fillStyle = "#d63a2a"; ctx.fill();
  rr(ctx, -56, lean - 54, 12, 4, 2); ctx.fill(); // cap brim

  // Long handle down to a wide, flat brush head scrubbing the ice.
  ctx.strokeStyle = "#7a4a21"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-52, scrub - 30); ctx.lineTo(-2, scrub); ctx.stroke();
  rr(ctx, -6, scrub - 26, 15, 52, 6);
  ctx.fillStyle = "#2456c8"; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = "#173a8f"; ctx.stroke();
  rr(ctx, -6, scrub - 26, 15, 10, 5);
  ctx.fillStyle = "#f2b33d"; ctx.fill();
  ctx.strokeStyle = "#e8dcc0"; ctx.lineWidth = 2.6;
  for (let i = -22; i <= 22; i += 5.5) {
    ctx.beginPath(); ctx.moveTo(8, scrub + i); ctx.lineTo(17, scrub + i + 2); ctx.stroke();
  }
  ctx.restore();
  if (g.sweeping) text(ctx, "SWEEP!", x - 6, y - 66, 21, "#173a8f", "center", 900);
}

function drawPrediction(ctx, g) {
  if (!g.prediction || (g.phase !== "aim" && g.phase !== "charge")) return;
  const pts = g.prediction.points;
  ctx.save();
  ctx.lineCap = "round";
  for (const [color, width] of [["rgba(255,255,255,0.95)", 10], ["#f2b33d", 6], ["#173a8f", 3.4]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash([0.1, 15]);
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  const stop = g.prediction.stop;
  if (!stop.dead) {
    ctx.beginPath(); ctx.arc(stop.x, stop.y, STONE_R, 0, Math.PI * 2);
    ctx.strokeStyle = "#f2b33d"; ctx.lineWidth = 4; ctx.stroke();
    ctx.beginPath(); ctx.arc(stop.x, stop.y, STONE_R + 6, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(242,179,61,0.45)"; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.beginPath(); ctx.arc(stop.x, stop.y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = TEAMS[g.turnTeam].color; ctx.fill();
  }
  ctx.restore();
  drawHouseMagnifier(ctx, g);
}

// Zoom inset of the house while aiming, so the target reads big.
function drawHouseMagnifier(ctx, g) {
  const cx = 1124, cy = 190, r = 68, scale = 0.54;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(13,20,51,0.88)"; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = "#f2b33d"; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = "#eef3ff"; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  const rings = [[SHEET.houseR, "#2456c8"], [SHEET.houseR * 0.66, "#ffffff"], [SHEET.houseR * 0.36, "#d63a2a"], [16, "#ffffff"]];
  for (const [rad, color] of rings) {
    ctx.beginPath(); ctx.arc(cx, cy, rad * scale, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
  }
  for (const s of g.stones) {
    if (s.dead) continue;
    const x = cx + (s.x - SHEET.houseX) * scale;
    const y = cy + (s.y - SHEET.centerY) * scale;
    if (Math.hypot(x - cx, y - cy) > r + 10) continue;
    ctx.beginPath(); ctx.arc(x, y, STONE_R * scale, 0, Math.PI * 2);
    ctx.fillStyle = "#aab3c2"; ctx.fill();
    ctx.lineWidth = 3.4; ctx.strokeStyle = TEAMS[s.team].color; ctx.stroke();
  }
  if (g.prediction && !g.prediction.stop.dead) {
    const x = cx + (g.prediction.stop.x - SHEET.houseX) * scale;
    const y = cy + (g.prediction.stop.y - SHEET.centerY) * scale;
    ctx.beginPath(); ctx.arc(x, y, STONE_R * scale, 0, Math.PI * 2);
    ctx.lineWidth = 3; ctx.strokeStyle = "#f2b33d"; ctx.stroke();
  }
  ctx.restore();
  text(ctx, "HOUSE", cx, cy + r + 18, 14, "#f2b33d", "center", 900);
}

function drawParticles(ctx, g) {
  for (const p of g.particles) {
    ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = p.color; ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, g) {
  // Title block.
  text(ctx, "GLAZE HOUSE", 40, 28, 35, "#ffffff", "left", 900);
  text(ctx, "青花窑 · 冰壶", 42, 60, 19, "#f2b33d", "left", 800);
  text(ctx, "Your glaze trail speeds you up. Theirs drags you down.", 42, 83, 15.5, "#ffe1a0", "left", 800);

  // End, hammer and score — always on screen, big enough to read small.
  const centre = g.mode === "lab"
    ? `SHOT LAB ${g.labIndex + 1}/${LAB_DRILLS.length} · ${LAB_DRILLS[g.labIndex].en}`
    : `END ${g.end} / ${g.totalEnds}`;
  text(ctx, centre, W / 2, 28, 28, "#ffffff", "center", 900);
  const hammerTeam = TEAMS[g.hammer];
  rr(ctx, W / 2 - 192, 46, 384, 36, 10);
  ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.fill();
  ctx.strokeStyle = hammerTeam.light; ctx.lineWidth = 2; ctx.stroke();
  // Little hammer glyph.
  ctx.save();
  ctx.translate(W / 2 - 172, 64); ctx.rotate(-0.55);
  ctx.strokeStyle = "#f2b33d"; ctx.lineWidth = 5; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-11, 8); ctx.lineTo(7, -6); ctx.stroke();
  ctx.fillStyle = "#e8eeff"; rr(ctx, 2, -13, 17, 10, 3); ctx.fill();
  ctx.restore();
  text(ctx, `HAMMER · ${hammerTeam.latin} ${hammerTeam.name}`, W / 2 + 22, 65, 18.5, "#ffffff", "center", 800);

  // Score, top right, with stones still to throw under each team.
  const sx = W - 40;
  text(ctx, `${TEAMS[0].name} ${g.score[0]} — ${g.score[1]} ${TEAMS[1].name}`, sx, 30, 29, "#ffffff", "right", 900);
  for (const team of [0, 1]) {
    const remaining = g.mode === "lab" ? 1 : STONES_PER_END - g.thrown[team];
    for (let i = 0; i < STONES_PER_END; i++) {
      const x = sx - 8 - i * 24 - (1 - team) * 168;
      ctx.beginPath(); ctx.arc(x, 64, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = i < remaining ? TEAMS[team].color : "rgba(255,255,255,0.16)";
      ctx.fill();
      ctx.lineWidth = 1.6; ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.stroke();
    }
  }
  text(ctx, "STONES", sx - 300, 64, 15, "#aebadd", "right", 700);
}

function drawBottom(ctx, g, buttons) {
  // Called-shot chips (clickable, keys 1-4).
  CALLED_SHOTS.forEach((shot, i) => {
    const x = 40 + i * 148, y = 626, w = 138, h = 42;
    const active = g.called === shot.id;
    rr(ctx, x, y, w, h, 11);
    ctx.fillStyle = active ? "#f2b33d" : "rgba(255,255,255,0.12)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = active ? "#ffe1a0" : "rgba(255,255,255,0.4)";
    ctx.stroke();
    text(ctx, `${shot.key} ${shot.name}`, x + w / 2, y + h / 2 + 1, 17, active ? "#3a2a05" : "#e8eeff", "center", 800);
    buttons.push({ x, y, w, h, action: `call:${shot.id}` });
  });
  text(ctx, `CURL ${g.curl > 0 ? "clockwise ↻" : "counter ↺"} (Q/E)`, 40, 692, 17, "#c8d4f2", "left", 700);

  // Power meter with named weight zones, and the kiln-heat meter.
  const mx = 652, mw = 258;
  text(ctx, "POWER", mx, 634, 15, "#aebadd", "left", 800);
  rr(ctx, mx, 646, mw, 20, 9);
  ctx.fillStyle = "rgba(255,255,255,0.14)"; ctx.fill();
  const zones = [[0.08, 0.24, "#7fa6ff", "GUARD"], [0.24, 0.42, "#57c98a", "DRAW"], [0.42, 1, "#ff7a5c", "HIT"]];
  for (const [a, b, color, label] of zones) {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(mx + a * mw, 648, (b - a) * mw, 16);
    ctx.globalAlpha = 1;
    text(ctx, label, mx + ((a + b) / 2) * mw, 680, 12, "#c8d4f2", "center", 800);
  }
  if (g.phase === "aim" || g.phase === "charge") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(mx + clamp(g.power01, 0, 1) * mw - 2.5, 642, 5, 28);
  }
  text(ctx, "HEAT", mx, 700, 14, g.heat > 85 ? "#ff9a7a" : "#aebadd", "left", 800);
  rr(ctx, mx + 86, 692, 180, 13, 6);
  ctx.fillStyle = "rgba(255,255,255,0.14)"; ctx.fill();
  rr(ctx, mx + 86, 692, 180 * clamp(g.heat / 100, 0, 1), 13, 6);
  ctx.fillStyle = g.heat > 85 ? "#ff5c3a" : "#f2b33d"; ctx.fill();

  // Message and controls, bottom right.
  text(ctx, g.message, W - 40, 640, 22, "#ffffff", "right", 900);
  text(ctx, g.sub, W - 40, 670, 16, "#c8d4f2", "right", 600);
  text(ctx, "Aim · hold to charge · Space sweeps · M mute", W - 40, 698, 14, "#8fa0cc", "right", 600);
}

function drawModeCard(ctx, buttons, x, y, w, h, title, sub, action, primary, icon) {
  rr(ctx, x, y, w, h, 16);
  ctx.fillStyle = primary ? "#2456c8" : "rgba(240,244,255,0.96)";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = primary ? "#9db9ff" : "#2456c8";
  ctx.stroke();
  // Little mode icon: stone, two stones, or target rings.
  const ix = x + 44, iy = y + h / 2;
  if (icon === "ai") {
    ctx.beginPath(); ctx.arc(ix, iy, 19, 0, Math.PI * 2);
    ctx.fillStyle = "#aab3c2"; ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = "#d63a2a"; ctx.stroke();
    ctx.beginPath(); ctx.arc(ix, iy, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#f2b33d"; ctx.fill();
  } else if (icon === "2p") {
    for (const [dx, color] of [[-11, "#2456c8"], [13, "#d63a2a"]]) {
      ctx.beginPath(); ctx.arc(ix + dx, iy, 15, 0, Math.PI * 2);
      ctx.fillStyle = "#aab3c2"; ctx.fill();
      ctx.lineWidth = 5; ctx.strokeStyle = color; ctx.stroke();
    }
  } else {
    for (const [rad, color] of [[20, "#2456c8"], [13, "#ffffff"], [7, "#d63a2a"]]) {
      ctx.beginPath(); ctx.arc(ix, iy, rad, 0, Math.PI * 2);
      ctx.fillStyle = color; ctx.fill();
    }
  }
  text(ctx, title, x + 82, y + h / 2 - 13, 23, primary ? "#ffffff" : "#173a8f", "left", 900);
  text(ctx, sub, x + 82, y + h / 2 + 17, 15.5, primary ? "#c8d8ff" : "#5a6a96", "left", 700);
  buttons.push({ x, y, w, h, action });
}

function drawMenu(ctx, g, buttons) {
  ctx.fillStyle = "rgba(10,16,44,0.62)";
  ctx.fillRect(0, 0, W, H);
  const x = 270, y = 104, w = 740, h = 512;
  rr(ctx, x, y, w, h, 24);
  ctx.fillStyle = "rgba(244,247,255,0.97)"; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = "#2456c8"; ctx.stroke();
  text(ctx, "GLAZE HOUSE", W / 2, y + 48, 46, "#173a8f", "center", 900);
  text(ctx, "青 花 窑 · CURLING ON PORCELAIN", W / 2, y + 84, 17, "#7a86ad", "center", 800);
  text(ctx, "Your glaze trail speeds you up. Theirs drags you down.", W / 2, y + 116, 21, "#b03024", "center", 900);
  text(ctx, "Sweep to polish your glaze — but kiln heat melts the ice. 刷冰更滑，窑火过旺会熔冰。", W / 2, y + 144, 16.5, "#33406b", "center", 700);
  drawModeCard(ctx, buttons, x + 56, y + 172, 300, 84, "VS AI SKIP", "对战 AI 队长 · full match", "mode:ai", true, "ai");
  drawModeCard(ctx, buttons, x + 384, y + 172, 300, 84, "2 PLAYERS", "双人同屏 · same screen", "mode:2p", false, "2p");
  drawModeCard(ctx, buttons, x + 56, y + 272, 300, 84, "SHOT LAB", "一投试炼 · 8 drills, 3 stars", "mode:lab", false, "lab");
  drawModeCard(ctx, buttons, x + 384, y + 272, 300, 84, `${g.menuEnds} ENDS`, "局数 · tap to switch 4 / 8", "ends", false, "lab");
  const lines = [
    "Aim with the mouse · hold to charge, release to deliver",
    "Q / E curl · 1–4 call the shot: DRAW · GUARD · TAKEOUT · FREEZE",
    "Hold Space to sweep · closest stone scores · hammer throws last",
  ];
  lines.forEach((line, i) => text(ctx, line, W / 2, y + 398 + i * 34, 18, "#33406b", "center", 700));
  text(ctx, "鼠标瞄准 · 按住蓄力松开掷壶 · 滑行按住空格刷冰", W / 2, y + 398 + 3 * 34, 15, "#7a86ad", "center", 600);
}

function drawScorePanel(ctx, g, buttons) {
  ctx.fillStyle = "rgba(10,16,44,0.45)";
  ctx.fillRect(0, 0, W, H);
  const x = 272, y = 150, w = 560, h = 400;
  const cx = x + w / 2;
  rr(ctx, x, y, w, h, 22);
  ctx.fillStyle = "rgba(244,247,255,0.97)"; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = "#2456c8"; ctx.stroke();
  text(ctx, g.panelTitle, cx, y + 48, 32, "#173a8f", "center", 900);
  text(ctx, g.panelBody, cx, y + 92, 20, "#33406b", "center", 700);
  // Scorecard by ends.
  const cols = Math.max(g.endScores.length, 1);
  const cw = Math.min(56, 440 / cols);
  const startX = cx - (cw * cols) / 2;
  g.endScores.forEach((row, i) => {
    text(ctx, `${i + 1}`, startX + cw * i + cw / 2, y + 140, 16, "#7a86ad", "center", 800);
    text(ctx, `${row[0]}`, startX + cw * i + cw / 2, y + 176, 24, TEAMS[0].color, "center", 900);
    text(ctx, `${row[1]}`, startX + cw * i + cw / 2, y + 214, 24, TEAMS[1].color, "center", 900);
  });
  text(ctx, TEAMS[0].name, startX - 44, y + 176, 19, TEAMS[0].color, "center", 900);
  text(ctx, TEAMS[1].name, startX - 44, y + 214, 19, TEAMS[1].color, "center", 900);
  text(ctx, `总比分 ${g.score[0]} — ${g.score[1]}`, cx, y + 268, 28, "#173a8f", "center", 900);
  if (g.phase === "end") drawButton(ctx, buttons, cx - 130, y + 306, 260, 54, "下一局 →", "nextEnd", true, 22);
  else drawButton(ctx, buttons, cx - 130, y + 306, 260, 54, "再来一局", "menu", true, 22);
}

function drawLabPanel(ctx, g, buttons) {
  const drill = LAB_DRILLS[g.labIndex];
  rr(ctx, 40, 158, 430, 104, 16);
  ctx.fillStyle = "rgba(23,58,143,0.92)"; ctx.fill();
  text(ctx, `SHOT LAB ${g.labIndex + 1} · ${drill.en}`, 62, 184, 22, "#ffffff", "left", 900);
  text(ctx, drill.briefEn, 62, 212, 17.5, "#ffe1a0", "left", 700);
  text(ctx, `${drill.name} · ${drill.brief}`, 62, 236, 15, "#aebadd", "left", 600);
  const starTotal = g.labStars.reduce((a, b) => a + b, 0);
  text(ctx, `★ ${starTotal}/${LAB_DRILLS.length * 3}`, 452, 184, 17, "#f2b33d", "right", 900);
  if (g.phase === "labDone") {
    drawButton(ctx, buttons, 500, 172, 150, 50, "重试 R", "labRetry", false, 20);
    if (g.labIndex < LAB_DRILLS.length - 1) {
      drawButton(ctx, buttons, 666, 172, 170, 50, "下一试炼 →", "labNext", true, 20);
    } else {
      drawButton(ctx, buttons, 666, 172, 170, 50, "回主菜单", "menu", true, 20);
    }
  }
}

export function drawGame(ctx, g) {
  const buttons = [];
  drawBackground(ctx);
  drawSheet(ctx, g);
  drawGlaze(ctx, g);
  drawPrediction(ctx, g);
  // Counting stone gets a gold halo so the score reads instantly.
  const counting = g.stones.filter((s) => !s.dead && houseDist(s) - STONE_R <= SHEET.houseR)
    .sort((a, b) => houseDist(a) - houseDist(b))[0];
  for (const s of g.stones) drawStone(ctx, s, counting && s.id === counting.id);
  drawBrush(ctx, g);
  drawParticles(ctx, g);
  drawHud(ctx, g);
  drawBottom(ctx, g, buttons);
  if (g.mode === "lab" && g.phase !== "menu") drawLabPanel(ctx, g, buttons);
  if (g.phase === "menu") drawMenu(ctx, g, buttons);
  if (g.phase === "end" || g.phase === "matchEnd") drawScorePanel(ctx, g, buttons);
  return buttons;
}
