// GLAZE HOUSE 青花窑 — sheet geometry, teams, ice and shot vocabulary.
// The sheet is drawn top-down, delivery on the left, house on the right,
// so a whole end reads at a glance in one 1280x720 frame.

export const W = 1280;
export const H = 720;

export const SHEET = {
  left: 36, right: 1244, top: 96, bottom: 608,
  centerY: 352,
  hackX: 150,          // delivery point
  nearHogX: 308,
  farHogX: 742,        // a stone must cross this line (or hit a stone)
  houseX: 1032,        // tee / button centre
  houseR: 112,         // twelve-foot ring
  backX: 1162,
};

export const STONE_R = 17;
export const STONES_PER_END = 6;

export const TEAMS = [
  { id: 0, name: "青花", latin: "BLUE GLAZE", color: "#2456c8", light: "#7fa6ff", deep: "#173a8f" },
  { id: 1, name: "朱砂", latin: "VERMILION", color: "#d63a2a", light: "#ff9a7a", deep: "#8f2115" },
];

// Ice changes every end: friction and curl move together, so the same
// weight never quite repeats and the skip has to re-read the sheet.
export const ICE_CONDITIONS = [
  { name: "霜面 FROST", friction: 1.12, curl: 0.85, note: "冰面发涩，多给一点力量" },
  { name: "窑光 KEEN", friction: 0.92, curl: 1.0, note: "冰面顺滑，Draw 轻一点" },
  { name: "回弯 SWINGY", friction: 1.0, curl: 1.45, note: "弯曲很大，瞄准要留出弧线" },
  { name: "釉面 GLAZED", friction: 0.84, curl: 1.18, note: "釉光如镜，刷冰要克制" },
];

// Called shots: the skip names the shot before delivery, the game marks
// how close the stone came to the call. Keys 1-4.
export const CALLED_SHOTS = [
  { id: "draw", name: "DRAW 进营", key: "1", hint: "停进大本营，越靠圆心越好" },
  { id: "guard", name: "GUARD 护卫", key: "2", hint: "停在营前护卫区，挡住路线" },
  { id: "takeout", name: "TAKEOUT 击打", key: "3", hint: "把对方的壶打出营，自己留下" },
  { id: "freeze", name: "FREEZE 贴壶", key: "4", hint: "轻轻贴住对方壶，粘在一起" },
];

// Shot Lab: eight called-shot drills with preset stones. Each drill is
// judged on where the delivered stone (and its target) finish.
export const LAB_DRILLS = [
  { name: "圆心一投", en: "DRAW TO THE BUTTON", briefEn: "Empty house — stop on the button", shot: "draw", brief: "空营，把壶停到圆心附近", preset: [] },
  { name: "门前护卫", en: "GUARD THE DOOR", briefEn: "Park a guard on the centre line", shot: "guard", brief: "在营前中线放一只护卫壶", preset: [] },
  { name: "绕过护卫", en: "CURL AROUND", briefEn: "Curl around the red guard into the house", shot: "draw", brief: "绕开朱砂护卫，弯进大本营", preset: [{ team: 1, x: 872, y: 352 }] },
  { name: "击出营心", en: "TAKE OUT THE BUTTON", briefEn: "Remove the red stone and stay", shot: "takeout", brief: "把圆心上的朱砂壶击出，自己留下", preset: [{ team: 1, x: 1032, y: 352 }] },
  { name: "贴壶粘住", en: "FREEZE TO THE RED", briefEn: "Freeze to the red stone — don't knock it away", shot: "freeze", brief: "贴住营里的朱砂壶，不要把它撞远", preset: [{ team: 1, x: 1006, y: 330 }] },
  { name: "双壶夹击", en: "CLEAR THE HOUSE", briefEn: "Two red stones in — clear at least one", shot: "takeout", brief: "营里两只朱砂壶，至少清掉一只", preset: [{ team: 1, x: 1014, y: 326 }, { team: 1, x: 1052, y: 378 }] },
  { name: "边线偷分", en: "STEAL ON THE EDGE", briefEn: "Finish closer to the button than red", shot: "draw", brief: "营边已有朱砂壶，停得比它更靠圆心", preset: [{ team: 1, x: 1108, y: 352 }] },
  { name: "后手绝杀", en: "LAST-STONE STEAL", briefEn: "Guard at the door, red on the button — curl in and steal", shot: "draw", brief: "最后一投：护卫封门，圆心有敌，弯进去偷分", preset: [{ team: 1, x: 866, y: 330 }, { team: 1, x: 1044, y: 344 }, { team: 0, x: 1096, y: 392 }] },
];

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const houseDist = (s) => Math.hypot(s.x - SHEET.houseX, s.y - SHEET.centerY);
export const inHouse = (s) => houseDist(s) - STONE_R <= SHEET.houseR;
export const inGuardZone = (s) =>
  s.x > SHEET.farHogX && s.x < SHEET.houseX - SHEET.houseR + STONE_R &&
  Math.abs(s.y - SHEET.centerY) < 150 && !inHouse(s);
