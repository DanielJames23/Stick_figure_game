import { LAVA_Y, MATCH_WINS, MAX_ARMOR, MAX_HP, VIEW_H, VIEW_W } from "./constants.js";
import { weaponDef } from "./weapons.js";
import { pickupDef } from "./pickups.js";

// ---------- per-arena backgrounds (ported from level_bgs.py) ----------
// Mockup images are 1280x760 with the canvas starting at mockup y = 40 (OY).
// All coordinates below are mockup coordinates; MY() converts to canvas y.
const BG_OY = 40;
const MOCK_H = 760;
const MY = (y) => y - BG_OY;

// Star positions generated with the same Python random seeds as the mockups: [x, y, r, alpha].
const BG_STARS = {"rift": [[503, 321, 1.0, 92], [1252, 291, 0.8, 122], [42, 402, 1.6, 78], [1144, 229, 1.0, 105], [1123, 384, 1.6, 95], [324, 229, 1.0, 111], [814, 359, 0.8, 130], [147, 210, 0.8, 83], [79, 380, 1.3, 105], [1234, 354, 1.6, 99], [824, 356, 1.6, 62], [764, 194, 0.8, 62], [1029, 225, 1.3, 100], [632, 277, 1.6, 118], [734, 306, 1.6, 119], [491, 401, 1.3, 48], [588, 325, 1.0, 86], [1125, 401, 0.8, 128], [448, 332, 1.3, 81], [270, 186, 1.6, 126], [1006, 192, 1.3, 53], [856, 399, 1.0, 47], [617, 279, 1.6, 60], [106, 324, 0.8, 93], [1216, 254, 1.3, 109], [499, 179, 1.3, 45], [173, 197, 0.8, 70], [851, 244, 1.3, 64], [102, 420, 1.3, 85], [753, 415, 1.0, 93], [787, 287, 1.6, 127], [1235, 344, 0.8, 124], [1054, 239, 1.6, 126], [502, 409, 1.3, 100], [544, 303, 1.3, 115], [710, 172, 1.6, 119]], "bridge": [[539, 357, 1.3, 128], [1101, 175, 1.6, 76], [122, 398, 1.0, 59], [777, 288, 1.0, 93], [1129, 194, 1.0, 46], [459, 272, 1.3, 68], [813, 208, 0.8, 62], [927, 200, 1.0, 45], [26, 221, 1.0, 66], [356, 242, 1.3, 70], [1120, 392, 1.0, 68], [419, 396, 1.6, 83], [60, 260, 1.6, 66], [314, 235, 0.8, 87], [633, 377, 0.8, 121], [708, 184, 1.3, 90], [642, 291, 1.3, 68], [1001, 288, 1.0, 52], [540, 173, 1.3, 96], [53, 308, 1.6, 91], [786, 316, 0.8, 102], [111, 349, 1.0, 124], [418, 198, 1.0, 104], [721, 299, 1.3, 112], [529, 366, 1.6, 58], [1223, 359, 1.3, 82], [91, 278, 0.8, 71], [713, 299, 1.3, 63], [712, 238, 0.8, 84], [664, 246, 1.0, 55], [320, 352, 1.3, 106], [346, 352, 0.8, 55], [1246, 304, 1.6, 49], [502, 357, 1.3, 77], [949, 334, 1.6, 63], [130, 331, 0.8, 108], [700, 382, 1.0, 61], [1171, 201, 1.6, 58], [361, 279, 1.3, 64], [136, 384, 1.6, 82], [305, 284, 1.0, 111], [944, 292, 1.3, 106], [577, 242, 1.6, 96], [316, 196, 1.6, 113], [383, 328, 1.6, 88], [384, 190, 1.6, 79], [1071, 368, 1.3, 53], [744, 345, 0.8, 84], [760, 311, 1.3, 107], [558, 365, 1.3, 88]], "lift": [[480, 227, 1.6, 61], [411, 270, 0.8, 55], [296, 211, 1.0, 96], [78, 238, 1.6, 103], [815, 243, 1.0, 96], [199, 242, 1.0, 47], [562, 246, 1.6, 105], [792, 272, 0.8, 129], [545, 192, 0.8, 94], [788, 193, 0.8, 88], [496, 268, 0.8, 108], [1074, 295, 1.0, 119], [307, 257, 0.8, 114], [92, 242, 1.0, 63], [1201, 238, 1.6, 81], [1157, 225, 1.6, 62], [340, 277, 0.8, 113], [658, 269, 1.3, 127]], "cliff": [[942, 611, 1.6, 102], [1056, 605, 1.0, 68], [1064, 411, 1.0, 57], [930, 323, 1.0, 56], [1119, 582, 0.8, 121], [827, 399, 1.0, 124], [46, 593, 0.8, 52], [89, 265, 1.0, 121], [77, 566, 1.6, 86], [918, 470, 1.0, 111], [494, 495, 1.3, 108], [25, 507, 0.8, 103], [585, 376, 0.8, 77], [661, 556, 1.0, 110], [607, 183, 0.8, 117], [237, 373, 0.8, 82], [807, 202, 0.8, 45], [453, 275, 0.8, 105], [784, 530, 1.6, 98], [165, 457, 1.0, 79], [705, 212, 1.3, 87], [47, 377, 0.8, 62], [520, 529, 0.8, 46], [138, 406, 1.6, 67], [1161, 264, 1.6, 110], [406, 542, 1.0, 98], [801, 227, 1.6, 98], [451, 168, 1.3, 120], [638, 621, 0.8, 71], [399, 369, 0.8, 50], [315, 277, 1.6, 78], [35, 563, 1.3, 82], [806, 205, 0.8, 56], [443, 466, 1.0, 46], [1247, 356, 1.3, 124], [944, 233, 1.6, 118], [293, 611, 1.6, 68], [331, 327, 1.0, 123], [526, 539, 1.0, 65], [1150, 268, 1.6, 106], [1252, 208, 1.6, 51], [228, 223, 0.8, 110], [538, 290, 1.6, 77], [877, 589, 1.6, 82], [1081, 257, 0.8, 61], [483, 413, 0.8, 80], [450, 637, 1.0, 47], [157, 305, 1.6, 102], [526, 198, 0.8, 67], [593, 356, 1.0, 56], [757, 238, 1.6, 87], [1084, 467, 1.0, 120], [87, 640, 0.8, 105], [748, 526, 1.3, 49], [59, 474, 0.8, 106], [153, 542, 1.3, 85], [295, 205, 0.8, 102], [1134, 356, 0.8, 61], [715, 348, 0.8, 105], [175, 614, 1.6, 48], [1039, 461, 0.8, 124], [799, 362, 0.8, 122], [163, 209, 0.8, 126], [252, 299, 1.6, 87], [811, 544, 1.6, 101], [963, 597, 0.8, 111], [1069, 183, 1.3, 121], [195, 414, 0.8, 74], [247, 422, 1.6, 77], [39, 356, 1.3, 63]]};

function bgGradient(ctx, top, mid, bot, glow, glowAmt) {
  const img = ctx.createImageData(VIEW_W, VIEW_H);
  const px = img.data;
  for (let cy = 0; cy < VIEW_H; cy++) {
    const y = cy + BG_OY;
    const t = y / (MOCK_H - 1);
    let base;
    if (t < 0.55) {
      const u = t / 0.55;
      base = [0, 1, 2].map((i) => Math.trunc(top[i] + (mid[i] - top[i]) * u));
    } else {
      const u = (t - 0.55) / 0.45;
      base = [0, 1, 2].map((i) => Math.trunc(mid[i] + (bot[i] - mid[i]) * u));
    }
    for (let x = 0; x < VIEW_W; x++) {
      let col = base;
      if (glow) {
        const dx = (x - glow[0]) / glow[2];
        const dy = (y - glow[1]) / glow[3];
        let g = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy));
        g *= g;
        col = [0, 1, 2].map((i) => Math.min(255, Math.trunc(base[i] + (glowAmt * g * glow[4][i]) / 255)));
      }
      const o = (cy * VIEW_W + x) * 4;
      px[o] = col[0];
      px[o + 1] = col[1];
      px[o + 2] = col[2];
      px[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function bgPoly(ctx, pts, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], MY(pts[0][1]));
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], MY(pts[i][1]));
  ctx.closePath();
  ctx.fill();
}

function bgRect(ctx, x0, y0, x1, y1, fill) {
  ctx.fillStyle = fill;
  ctx.fillRect(x0, MY(y0), x1 - x0, y1 - y0);
}

function bgStars(ctx, list, rgb) {
  for (const [x, y, r, a] of list) {
    ctx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`; // mockup keeps the star colour opaque
    ctx.beginPath();
    ctx.arc(x, MY(y), r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBgRift(ctx) {
  bgPoly(ctx, [[0, 760], [0, 180], [150, 210], [210, 300], [250, 390], [300, 500], [340, 760]], "rgb(48,28,26)");
  bgPoly(ctx, [[1280, 760], [1280, 170], [1130, 200], [1070, 310], [1020, 410], [980, 530], [940, 760]], "rgb(46,27,25)");
  bgPoly(ctx, [[0, 760], [0, 250], [90, 280], [140, 390], [180, 520], [210, 760]], "rgb(34,20,20)");
  bgPoly(ctx, [[1280, 760], [1280, 240], [1190, 275], [1140, 400], [1100, 540], [1070, 760]], "rgb(32,19,19)");
  bgPoly(ctx, [[560, 760], [600, 430], [640, 390], [680, 430], [720, 760]], "rgb(78,32,26)");
  bgStars(ctx, BG_STARS.rift, [236, 196, 160]);
}

function drawBgBridge(ctx) {
  // soft mist: wide, very faint ellipses, never a solid horizontal bar
  for (const [y, a, h] of [[318, 22, 46], [430, 16, 38], [545, 12, 32]]) {
    ctx.fillStyle = `rgba(120,168,176,${(a / 255).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(VIEW_W / 2, MY(y), VIEW_W / 2 + 80, h, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const [x, top, w] of [[80, 360, 18], [210, 400, 14], [1040, 350, 18], [1160, 410, 14], [620, 430, 12]]) {
    bgRect(ctx, x, top, x + w, 700, "rgb(22,52,60)");
  }
  bgRect(ctx, 40, 430, 280, 444, "rgb(24,56,64)");
  bgRect(ctx, 980, 418, 1240, 432, "rgb(24,56,64)");
  ctx.fillStyle = "rgb(214,224,214)";
  ctx.beginPath();
  ctx.arc(1075, MY(225), 35, 0, Math.PI * 2);
  ctx.fill();
  bgStars(ctx, BG_STARS.bridge, [210, 226, 230]);
}

function drawBgSpikes(ctx) {
  bgPoly(ctx, [[0, 156], [150, 156], [110, 700], [0, 700]], "rgb(40,32,48)");
  bgPoly(ctx, [[1280, 156], [1130, 156], [1170, 700], [1280, 700]], "rgb(40,32,48)");
  for (const x of [280, 520, 760, 1000]) {
    ctx.fillStyle = "rgb(46,36,54)";
    ctx.beginPath();
    ctx.ellipse(x, MY(320), 70, 110, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    bgRect(ctx, x - 70, 320, x + 70, 640, "rgb(46,36,54)");
    ctx.fillStyle = "rgb(30,24,38)";
    ctx.beginPath();
    ctx.ellipse(x, MY(325), 42, 75, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    bgRect(ctx, x - 42, 325, x + 42, 640, "rgb(30,24,38)");
  }
  bgRect(ctx, 0, 600, VIEW_W, 710, "rgb(24,18,30)");
}

function drawBgLift(ctx) {
  bgRect(ctx, 0, 156, 170, 720, "rgb(28,36,42)");
  bgRect(ctx, 1110, 156, 1280, 720, "rgb(28,36,42)");
  bgRect(ctx, 170, 156, 186, 720, "rgb(38,50,58)");
  bgRect(ctx, 1094, 156, 1110, 720, "rgb(38,50,58)");
  ctx.strokeStyle = "rgb(48,62,70)";
  ctx.lineWidth = 2;
  for (const x of [70, 1210]) {
    ctx.beginPath();
    ctx.moveTo(x, MY(170));
    ctx.lineTo(x, MY(690));
    ctx.stroke();
  }

  for (const y of [280, 400, 520, 630]) {
    bgRect(ctx, 18, y, 150, y + 6, "rgb(36,46,54)");
    bgRect(ctx, 1130, y, 1262, y + 6, "rgb(36,46,54)");
  }
  bgStars(ctx, BG_STARS.lift, [190, 206, 214]);
}

function drawBgCliff(ctx) {
  bgPoly(ctx, [
    [0, 680], [0, 495], [90, 448], [170, 482], [250, 426],
    [340, 470], [430, 432], [520, 495], [600, 570], [640, 700], [0, 740],
  ], "rgb(24,42,52)");
  bgPoly(ctx, [
    [700, 720], [760, 560], [850, 508], [940, 540], [1030, 470],
    [1120, 510], [1200, 452], [1280, 486], [1280, 730],
  ], "rgb(23,40,50)");
  bgPoly(ctx, [
    [0, 690], [0, 600], [140, 560], [280, 595], [420, 555],
    [560, 600], [700, 570], [860, 615], [1020, 565], [1160, 600],
    [1280, 570], [1280, 740], [0, 740],
  ], "rgb(16,30,38)");
  bgStars(ctx, BG_STARS.cliff, [220, 230, 236]);
  ctx.strokeStyle = "rgb(186,210,220)";
  ctx.lineWidth = 1.2;
  ctx.lineJoin = "round";
  for (const [x0, y0, length, amp] of [
    [70, 248, 140, 5], [470, 214, 170, -4], [900, 268, 150, 4],
    [250, 430, 110, -3], [1040, 350, 120, 3],
  ]) {
    ctx.beginPath();
    for (let k = 0; k < 20; k++) {
      const t = k / 19;
      const x = x0 + length * t;
      const y = MY(y0 + Math.sin(t * Math.PI) * amp);
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

// The mockups were drawn at 3x and downsampled, which softens thin lines and small stars.
// Draw each arena background once at 3x, downsample it, and reuse the cached image.
const BG_SCALE = 3;
const arenaBgCache = new Map();

function arenaBackgroundImage(id, spec) {
  if (arenaBgCache.has(id)) return arenaBgCache.get(id);
  const big = document.createElement("canvas");
  big.width = VIEW_W * BG_SCALE;
  big.height = VIEW_H * BG_SCALE;
  const bctx = big.getContext("2d");
  bctx.scale(BG_SCALE, BG_SCALE);
  spec.paint(bctx);
  const small = document.createElement("canvas");
  small.width = VIEW_W;
  small.height = VIEW_H;
  const sctx = small.getContext("2d");
  bgGradient(sctx, ...spec.gradient);
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = "high";
  sctx.drawImage(big, 0, 0, VIEW_W, VIEW_H);
  if (id === "lift") {
    // One crisp pixel column, matching the mockup cable pixels.
    for (const x of [385, 895]) bgRect(sctx, x, 160, x + 1, 690, "rgb(120,150,160)");
  }
  arenaBgCache.set(id, small);
  return small;
}

const ARENA_BACKGROUNDS = {
  rift: { paint: drawBgRift, gradient: [[28, 22, 24], [36, 24, 24], [42, 22, 20], [640, 680, 520, 280, [180, 70, 40]], 70] },
  bridge: { paint: drawBgBridge, gradient: [[16, 36, 46], [14, 40, 48], [12, 32, 38], [640, 300, 500, 260, [40, 90, 100]], 40] },
  spikes: { paint: drawBgSpikes, gradient: [[32, 26, 40], [28, 24, 36], [22, 18, 28], [640, 340, 480, 300, [70, 50, 80]], 36] },
  lift: { paint: drawBgLift, gradient: [[22, 30, 36], [20, 28, 34], [16, 22, 28], [640, 360, 280, 420, [50, 70, 80]], 40] },
  cliff: { paint: drawBgCliff, gradient: [[18, 34, 44], [16, 32, 42], [12, 24, 32], [640, 340, 620, 420, [30, 50, 64]], 28] },
};

function drawBackground(ctx, time, palette, arenaId) {
  const arenaBg = ARENA_BACKGROUNDS[arenaId];
  if (arenaBg) {
    ctx.drawImage(arenaBackgroundImage(arenaId, arenaBg), 0, 0);
    return;
  }
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, palette?.skyTop || "#173040");
  sky.addColorStop(0.55, "#12232e");
  sky.addColorStop(1, palette?.skyBot || "#1a1412");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  ctx.fillStyle = "rgba(255,255,255,0.05)";
  for (let i = 0; i < 18; i++) {
    const x = (i * 97 + time * 8) % (VIEW_W + 40) - 20;
    const y = 40 + ((i * 53) % 180);
    ctx.beginPath();
    ctx.arc(x, y, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = palette?.hill || "#1b2c28";
  ctx.beginPath();
  ctx.moveTo(0, 500);
  ctx.lineTo(180, 430);
  ctx.lineTo(340, 490);
  ctx.lineTo(520, 410);
  ctx.lineTo(760, 500);
  ctx.lineTo(980, 420);
  ctx.lineTo(1280, 490);
  ctx.lineTo(1280, 720);
  ctx.lineTo(0, 720);
  ctx.fill();
}

function drawLava(ctx, time) {
  const lava = ctx.createLinearGradient(0, LAVA_Y - 10, 0, VIEW_H);
  lava.addColorStop(0, "#ff8a3a");
  lava.addColorStop(0.35, "#e23b22");
  lava.addColorStop(1, "#6d140c");
  ctx.fillStyle = lava;
  ctx.beginPath();
  ctx.moveTo(0, VIEW_H);
  ctx.lineTo(0, LAVA_Y);
  for (let x = 0; x <= VIEW_W; x += 16) {
    const y = LAVA_Y + Math.sin(time * 3 + x * 0.04) * 4 + Math.sin(time * 1.7 + x * 0.02) * 2;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(VIEW_W, VIEW_H);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "rgba(255, 210, 120, 0.18)";
  for (let i = 0; i < 8; i++) {
    const x = (i * 170 + time * 30) % VIEW_W;
    ctx.beginPath();
    ctx.ellipse(x, LAVA_Y + 18, 18, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlatforms(ctx, platforms) {
  for (const p of platforms) {
    const moving = Boolean(p.move);
    ctx.fillStyle = moving ? "#35586a" : p.oneWay ? "#3d5a4c" : "#4a3b2c";
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = moving ? "#8fd0ea" : p.oneWay ? "#7dba8e" : "#c4a574";
    ctx.fillRect(p.x, p.y, p.w, 4);
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(p.x, p.y + p.h - 4, p.w, 4);
  }
}

function drawSpikes(ctx, spikes) {
  for (const s of spikes) {
    const count = Math.max(2, Math.floor(s.w / 12));
    const step = s.w / count;
    ctx.fillStyle = "#d9dee6";
    ctx.strokeStyle = "#8b93a0";
    ctx.lineWidth = 1;
    for (let i = 0; i < count; i++) {
      const x = s.x + i * step;
      ctx.beginPath();
      ctx.moveTo(x, s.y + s.h);
      ctx.lineTo(x + step / 2, s.y);
      ctx.lineTo(x + step, s.y + s.h);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function drawWeaponIcon(ctx, typeId, x, y, facing = 1, scale = 1) {
  const def = weaponDef(typeId);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * scale, scale);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 1.6;
  if (typeId === "pistol") {
    ctx.fillStyle = "#c5d5de";
    roundRect(ctx, -3, -4.2, 13, 5.2, 1.4);
    ctx.fill();
    ctx.fillStyle = "#8aa0ad";
    roundRect(ctx, 8.5, -2.6, 6.2, 2.6, 1);
    ctx.fill();
    ctx.fillStyle = "#2c3942";
    ctx.beginPath();
    ctx.moveTo(-1.2, 0.8);
    ctx.quadraticCurveTo(-6.4, 3.2, -5.2, 9.4);
    ctx.lineTo(-1.4, 9.2);
    ctx.quadraticCurveTo(-0.2, 4.4, 2.2, 1.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#d7e6ee";
    ctx.beginPath();
    ctx.arc(1.4, 2.4, 2.1, 0.15, Math.PI * 0.95);
    ctx.stroke();
    ctx.fillStyle = "#f4efe4";
    ctx.fillRect(1.2, -5.4, 1.6, 1.6);
  } else if (typeId === "shotgun") {
    ctx.fillStyle = "#8a542c";
    ctx.beginPath();
    ctx.moveTo(-16, -1.2);
    ctx.lineTo(-8, -3.4);
    ctx.lineTo(-7.2, 4.6);
    ctx.lineTo(-15.2, 3.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#d7a15a";
    roundRect(ctx, -8, -3.6, 18, 3.1, 1.2);
    ctx.fill();
    roundRect(ctx, -8, 0.2, 18, 3.1, 1.2);
    ctx.fill();
    ctx.fillStyle = "#6d4a2c";
    roundRect(ctx, -1.5, -4.6, 5.2, 8.4, 1.4);
    ctx.fill();
    ctx.fillStyle = "#f0c27a";
    ctx.fillRect(9.4, -3.4, 2.2, 6.4);
  } else if (typeId === "smg") {
    ctx.fillStyle = "#7dceb0";
    roundRect(ctx, -9, -3.6, 15, 6.4, 1.6);
    ctx.fill();
    ctx.fillStyle = "#2f6b58";
    roundRect(ctx, 5.4, -1.8, 9.5, 2.8, 1);
    ctx.fill();
    ctx.fillStyle = "#245646";
    ctx.beginPath();
    ctx.moveTo(-1.2, 2.6);
    ctx.lineTo(-3.4, 10.2);
    ctx.lineTo(1.6, 10.2);
    ctx.lineTo(2.4, 2.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#d7fff0";
    roundRect(ctx, -12.2, -2.2, 3.6, 4.2, 1);
    ctx.fill();
    ctx.fillStyle = "#1d3f34";
    ctx.fillRect(-4.5, -5.4, 6, 1.8);
  } else if (typeId === "sniper") {
    ctx.strokeStyle = "#cbb8f2";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-18, 1.2);
    ctx.lineTo(20, 1.2);
    ctx.stroke();
    ctx.fillStyle = "#6d5aa8";
    roundRect(ctx, -6, -7.2, 12, 4.2, 1.4);
    ctx.fill();
    ctx.fillStyle = "#efe6ff";
    ctx.beginPath();
    ctx.arc(5.2, -5.1, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#8d78c8";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = "#4d3d78";
    ctx.beginPath();
    ctx.moveTo(-10, 2.2);
    ctx.lineTo(-13.5, 9.4);
    ctx.lineTo(-8.2, 9.4);
    ctx.lineTo(-6.4, 2.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#d7c4ff";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(14, 1.2);
    ctx.lineTo(14, 5.4);
    ctx.moveTo(17.5, 1.2);
    ctx.lineTo(17.5, 5.4);
    ctx.stroke();
  } else if (typeId === "rocket") {
    ctx.fillStyle = "#e36a32";
    roundRect(ctx, -14, -4.6, 20, 9.2, 3.2);
    ctx.fill();
    ctx.fillStyle = "#ffd0a8";
    ctx.beginPath();
    ctx.moveTo(5.5, -4.6);
    ctx.quadraticCurveTo(14.5, 0, 5.5, 4.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#7a3418";
    ctx.beginPath();
    ctx.moveTo(-14, -3.4);
    ctx.lineTo(-18.5, -6.2);
    ctx.lineTo(-16.2, 0);
    ctx.lineTo(-18.5, 6.2);
    ctx.lineTo(-14, 3.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffb15a";
    ctx.fillRect(-6, -4.6, 3.2, 9.2);
  } else if (typeId === "grenade") {
    ctx.fillStyle = "#6f9a4e";
    ctx.beginPath();
    ctx.ellipse(0, 1.4, 6.4, 7.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#d7f0b0";
    ctx.lineWidth = 1.1;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(-5.2, 1.4 + i * 2.1);
      ctx.quadraticCurveTo(0, 2.2 + i * 2.1, 5.2, 1.4 + i * 2.1);
      ctx.stroke();
    }
    ctx.fillStyle = "#c9a24a";
    roundRect(ctx, -2.4, -7.4, 4.8, 3.2, 1);
    ctx.fill();
    ctx.strokeStyle = "#f0e2a0";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(4.6, -6.6, 2.5, 0.2, Math.PI * 1.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(1.6, -6.2);
    ctx.quadraticCurveTo(6.8, -8.8, 5.4, -3.2);
    ctx.stroke();
  } else if (typeId === "spear") {
    ctx.strokeStyle = "#c4a574";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-18, 6);
    ctx.lineTo(12, -6);
    ctx.stroke();
    ctx.fillStyle = "#e8f2f4";
    ctx.beginPath();
    ctx.moveTo(18.5, -8.6);
    ctx.lineTo(10.2, -8.8);
    ctx.lineTo(12.4, -2.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#9eb0b8";
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.strokeStyle = "#ff6d7a";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-15.5, 5);
    ctx.quadraticCurveTo(-20, 7.5, -18.5, 11);
    ctx.stroke();
  } else if (typeId === "sword") {
    ctx.fillStyle = "#d5e4f2";
    ctx.beginPath();
    ctx.moveTo(1.2, 1.4);
    ctx.lineTo(15.5, -11.2);
    ctx.lineTo(17.4, -9.2);
    ctx.lineTo(3.4, 3.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#f4efe4";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(3.2, 0.4);
    ctx.lineTo(15.2, -10);
    ctx.stroke();
    ctx.strokeStyle = "#f0b35a";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-5.4, -1.2);
    ctx.lineTo(3.6, 6.4);
    ctx.stroke();
    ctx.fillStyle = "#8aa0ad";
    roundRect(ctx, -8.6, 4.2, 4.4, 5.2, 1.2);
    ctx.fill();
    ctx.fillStyle = "#f0b35a";
    ctx.beginPath();
    ctx.arc(-6.4, 10.2, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = def?.color || "#e8d3a2";
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-13, 8.5);
    ctx.quadraticCurveTo(-2, 1.5, 8, -6.5);
    ctx.stroke();
    ctx.fillStyle = "#f3e2b8";
    ctx.beginPath();
    ctx.ellipse(11.2, -8.4, 5.4, 4.4, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#8a6232";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-12.2, 7.4);
    ctx.lineTo(-9.4, 10.2);
    ctx.stroke();
    ctx.fillStyle = "#c4a574";
    ctx.beginPath();
    ctx.arc(-13.4, 9.2, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawPickupIcon(ctx, typeId, x, y) {
  const def = pickupDef(typeId);
  ctx.save();
  ctx.translate(x, y);
  if (typeId === "haste") {
    ctx.fillStyle = "rgba(255, 226, 122, 0.2)";
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.moveTo(-2, -8);
    ctx.lineTo(4, -1);
    ctx.lineTo(0, -1);
    ctx.lineTo(3, 8);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-1, 0);
    ctx.closePath();
    ctx.fill();
  } else if (typeId === "shield") {
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(8, -5);
    ctx.lineTo(7, 3);
    ctx.lineTo(0, 9);
    ctx.lineTo(-7, 3);
    ctx.lineTo(-8, -5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#e8f7ff";
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else if (typeId === "armor") {
    ctx.fillStyle = "rgba(213, 228, 242, 0.22)";
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#8aa0b4";
    ctx.beginPath();
    ctx.moveTo(-8, -4);
    ctx.lineTo(-5, -8);
    ctx.lineTo(5, -8);
    ctx.lineTo(8, -4);
    ctx.lineTo(7, 7);
    ctx.lineTo(0, 10);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.moveTo(-6.2, -3.2);
    ctx.lineTo(-3.6, -6.4);
    ctx.lineTo(3.6, -6.4);
    ctx.lineTo(6.2, -3.2);
    ctx.lineTo(5.2, 5.6);
    ctx.lineTo(0, 8);
    ctx.lineTo(-5.2, 5.6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#7ea0c4";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-3.5, -1);
    ctx.lineTo(3.5, -1);
    ctx.moveTo(0, -1);
    ctx.lineTo(0, 5.5);
    ctx.stroke();
  } else {
    ctx.fillStyle = "#5a3a2c";
    ctx.fillRect(-6, -7, 12, 12);
    ctx.fillStyle = def.color;
    ctx.fillRect(-4, -5, 8, 6);
    ctx.fillStyle = "#ffd27a";
    ctx.fillRect(-5, 5, 3, 4);
    ctx.fillRect(2, 5, 3, 4);
  }
  ctx.restore();
}

function drawHat(ctx, look, cx, headY, color, face) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = "#f4efe4";
  ctx.lineWidth = 1.3;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (look === "band") {
    ctx.strokeStyle = "#f4efe4";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, headY + 1, 9.4, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx + face * 8.2, headY - 1.2, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + face * 9, headY);
    ctx.quadraticCurveTo(cx + face * 14, headY + 4, cx + face * 12, headY + 10);
    ctx.moveTo(cx + face * 8.4, headY + 0.6);
    ctx.quadraticCurveTo(cx + face * 13, headY + 6, cx + face * 9.5, headY + 12);
    ctx.stroke();
  } else if (look === "cap") {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx - face * 0.6, headY - 5.2, 9.2, 7.2, 0, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - face * 2, headY - 2.4);
    ctx.quadraticCurveTo(cx + face * 8, headY - 3.6, cx + face * 14.5, headY - 0.4);
    ctx.quadraticCurveTo(cx + face * 8, headY + 1.2, cx - face * 1.2, headY - 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f4efe4";
    ctx.beginPath();
    ctx.arc(cx - face * 0.4, headY - 11.4, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (look === "tall") {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx - 6.4, headY - 3.2);
    ctx.lineTo(cx - 5.6, headY - 18.5);
    ctx.quadraticCurveTo(cx, headY - 21.2, cx + 5.6, headY - 18.5);
    ctx.lineTo(cx + 6.4, headY - 3.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f4efe4";
    ctx.fillRect(cx - 6.2, headY - 8.2, 12.4, 2.6);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx, headY - 2.6, 12.4, 3.1, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (look === "brim") {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx, headY - 1.4, 15.6, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, headY - 6.2, 7.6, 6.4, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "#f4efe4";
    ctx.fillRect(cx - 7.2, headY - 4.4, 14.4, 2.2);
  } else if (look === "scarf") {
    ctx.strokeStyle = "#f4efe4";
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(cx, headY + 9.2, 8.2, 0.15, Math.PI - 0.15);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx + face * 6.4, headY + 11);
    ctx.quadraticCurveTo(cx + face * 11, headY + 16, cx + face * 7.2, headY + 23);
    ctx.quadraticCurveTo(cx + face * 4.2, headY + 16.5, cx + face * 3.4, headY + 12.2);
    ctx.closePath();
    ctx.fill();
  } else if (look === "visor") {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, headY + 0.4, 9.6, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.fillStyle = "#1b2a33";
    ctx.beginPath();
    ctx.ellipse(cx - 4.1, headY - 0.4, 4.3, 3.5, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 4.1, headY - 0.4, 4.3, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#d7f4ff";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(cx - 4.1, headY - 0.4, 4.3, 3.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx + 4.1, headY - 0.4, 4.3, 3.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx - 0.6, headY - 0.4);
    ctx.lineTo(cx + 0.6, headY - 0.4);
    ctx.stroke();
    ctx.fillStyle = "rgba(232, 247, 255, 0.7)";
    ctx.beginPath();
    ctx.arc(cx - 5.2, headY - 1.5, 1.1, 0, Math.PI * 2);
    ctx.arc(cx + 3, headY - 1.5, 1.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (look === "helm") {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx, headY - 2.2, 10.4, 9.2, 0, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 10.2, headY - 1.4);
    ctx.quadraticCurveTo(cx - 11.4, headY + 6.5, cx - 6.4, headY + 7.4);
    ctx.lineTo(cx - 6.2, headY + 1.2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 10.2, headY - 1.4);
    ctx.quadraticCurveTo(cx + 11.4, headY + 6.5, cx + 6.4, headY + 7.4);
    ctx.lineTo(cx + 6.2, headY + 1.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#142028";
    roundRect(ctx, cx - 6.4, headY - 1.6, 12.8, 3.2, 1.4);
    ctx.fill();
    ctx.fillStyle = "#f4efe4";
    ctx.beginPath();
    ctx.moveTo(cx - 1.5, headY - 10.6);
    ctx.lineTo(cx, headY - 14.4);
    ctx.lineTo(cx + 1.5, headY - 10.6);
    ctx.closePath();
    ctx.fill();
  } else if (look === "crest") {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, headY + 1.2, 9.2, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    const feathers = [
      [-5.5, -18, -2.2],
      [0, -22, 0.4],
      [5.2, -17.5, 2.4],
    ];
    feathers.forEach(([tx, ty, lean], i) => {
      ctx.fillStyle = i === 1 ? "#f4efe4" : color;
      ctx.beginPath();
      ctx.moveTo(cx + lean * 0.3, headY - 7.4);
      ctx.quadraticCurveTo(cx + tx * 0.35, headY + ty * 0.55, cx + tx, headY + ty);
      ctx.quadraticCurveTo(cx + tx * 0.55 + 2.4, headY + ty * 0.5, cx + lean, headY - 7.2);
      ctx.closePath();
      ctx.fill();
    });
  }
  ctx.restore();
}

function drawStick(ctx, fighter, preview = false) {
  const cx = fighter.x + fighter.w / 2;
  const feet = fighter.y + fighter.h;
  const flash = fighter.hitFlash > 0;
  ctx.save();
  ctx.translate(cx, feet - 28);
  ctx.rotate(fighter.rot);
  ctx.translate(-cx, -(feet - 28));

  const color = flash ? "#ffffff" : fighter.alive ? fighter.color : "#6b7378";
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const walk = Math.sin(fighter.walkCycle * 8) * (fighter.onGround ? 7 : 3.5);
  const punch = fighter.punchAnim > 0 ? 16 : 0;
  const kick = fighter.kickAnim > 0 ? 18 : 0;
  const swing = fighter.swingAnim > 0 ? 20 : 0;
  const grab = fighter.grabAnim > 0 || fighter.grabbingId ? 12 : 0;
  const face = fighter.facing;

  const headY = fighter.y + 11;
  const neckY = fighter.y + 21;
  const hipY = fighter.y + 39;
  ctx.fillStyle = flash ? "#ffffff" : "rgba(8, 16, 22, 0.35)";
  ctx.beginPath();
  ctx.arc(cx, headY, 9.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.stroke();
  if (fighter.alive && lookHidesEyes(fighter.look) === false) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx + face * 2.6, headY - 0.6, 1.15, 0, Math.PI * 2);
    ctx.arc(cx + face * 6.1, headY - 0.4, 1.05, 0, Math.PI * 2);
    ctx.fill();
  }
  if (fighter.alive) drawHat(ctx, fighter.look, cx, headY, color, face);

  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, neckY);
  ctx.quadraticCurveTo(cx + face * 0.6, (neckY + hipY) / 2, cx, hipY);
  ctx.stroke();

  if (fighter.alive && fighter.jetpack > 0) {
    ctx.fillStyle = "#ff9a62";
    roundRect(ctx, cx - face * 12 - 4.4, neckY + 1.5, 8.8, 13, 2.4);
    ctx.fill();
    ctx.fillStyle = "#ffd27a";
    roundRect(ctx, cx - face * 12 - 3.2, neckY + 13.4, 2.6, 4.2, 1);
    ctx.fill();
    roundRect(ctx, cx - face * 12 + 0.8, neckY + 13.4, 2.6, 4.2, 1);
    ctx.fill();
    if (fighter.jetBoost > 0) {
      ctx.fillStyle = "#ffe7a8";
      ctx.beginPath();
      ctx.moveTo(cx - face * 12 - 3, neckY + 17.4);
      ctx.lineTo(cx - face * 12, neckY + 26);
      ctx.lineTo(cx - face * 12 + 3, neckY + 17.4);
      ctx.fill();
    }
  }

  const shoulderY = neckY + 5;
  const armFrontX = cx + face * (13 + punch + swing + grab);
  const armFrontY = neckY + 11 - (swing ? 8 : 0);
  const elbowX = cx + face * (7 + punch * 0.35 + swing * 0.4);
  const elbowY = shoulderY + 8 - (swing ? 3 : 0);
  const armBackX = cx - face * 12;
  const armBackY = neckY + 15;
  ctx.beginPath();
  ctx.moveTo(cx, shoulderY);
  ctx.quadraticCurveTo(elbowX, elbowY, armFrontX, armFrontY);
  ctx.moveTo(cx, shoulderY);
  ctx.quadraticCurveTo(cx - face * 7, shoulderY + 9, armBackX, armBackY);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(armFrontX, armFrontY, 2.1, 0, Math.PI * 2);
  ctx.arc(armBackX, armBackY, 1.9, 0, Math.PI * 2);
  ctx.fill();

  const leftFootX = cx - 8 + walk;
  const rightFootX = cx + 8 - walk + (kick && face > 0 ? face * kick : 0);
  const leftFootY = feet - (kick && face < 0 ? 10 : 0);
  const rightFootY = feet - (kick ? 8 : 0);
  ctx.beginPath();
  ctx.moveTo(cx, hipY);
  ctx.quadraticCurveTo(cx - 5 + walk * 0.4, hipY + 10, leftFootX, leftFootY);
  ctx.moveTo(cx, hipY);
  ctx.quadraticCurveTo(cx + 5 - walk * 0.4, hipY + 10, rightFootX, rightFootY);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(leftFootX - 3.2, leftFootY);
  ctx.lineTo(leftFootX + 2.4, leftFootY);
  ctx.moveTo(rightFootX - 2.4, rightFootY);
  ctx.lineTo(rightFootX + 3.2, rightFootY);
  ctx.stroke();

  if (fighter.weapon && fighter.alive) {
    drawWeaponIcon(ctx, fighter.weapon.typeId, armFrontX + face * 2, armFrontY, face, 1.42);
  }

  ctx.restore();

  if (fighter.alive && !preview) {
    const barW = 36;
    const barX = cx - barW / 2;
    const hpY = fighter.y - 12;
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(barX, hpY, barW, 4.5);
    ctx.fillStyle = fighter.hp > 35 ? fighter.color : "#ff6b57";
    ctx.fillRect(barX, hpY, barW * (fighter.hp / MAX_HP), 4.5);

    // 护甲条放在脚下，满甲时在右侧加一个小盾标记
    const armorW = 30;
    const armorX = cx - armorW / 2;
    const armorY = feet + 4.5;
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(armorX - 1, armorY - 1, armorW + 2, 6);
    ctx.fillStyle = "rgba(213,228,242,0.16)";
    ctx.fillRect(armorX, armorY, armorW, 4);
    const armorRatio = Math.max(0, Math.min(1, fighter.armor / MAX_ARMOR));
    if (armorRatio > 0) {
      ctx.fillStyle = "#9fd4ff";
      ctx.fillRect(armorX, armorY, armorW * armorRatio, 4);
    }
    if (fighter.armor >= MAX_ARMOR) drawArmorShield(ctx, armorX + armorW + 8, armorY + 2, 0.56);

    // 加速、护盾、喷气背包只显示小图标，不再在脚下写文字
    const buffIcons = [];
    if (fighter.haste > 0) buffIcons.push("haste");
    if (fighter.shield > 0) buffIcons.push("shield");
    if (fighter.jetpack > 0) buffIcons.push("jetpack");
    if (buffIcons.length) {
      const gap = 16;
      let iconX = cx - ((buffIcons.length - 1) * gap) / 2;
      const iconY = feet + 17.5;
      for (const typeId of buffIcons) {
        ctx.save();
        ctx.translate(iconX, iconY);
        ctx.scale(0.72, 0.72);
        drawPickupIcon(ctx, typeId, 0, 0);
        ctx.restore();
        iconX += gap;
      }
    }

    if (fighter.shield > 0 || fighter.shieldFlash > 0) {
      ctx.strokeStyle = fighter.shield > 0 ? "rgba(122, 215, 255, 0.9)" : "rgba(232, 247, 255, 0.7)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, fighter.y + 28, 20, 30, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (fighter.haste > 0) {
      ctx.strokeStyle = "rgba(255, 226, 122, 0.75)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - face * 16, fighter.y + 24);
      ctx.lineTo(cx - face * 26, fighter.y + 28);
      ctx.moveTo(cx - face * 14, fighter.y + 34);
      ctx.lineTo(cx - face * 24, fighter.y + 38);
      ctx.stroke();
    }
  }
}

function lookHidesEyes(look) {
  return look === "visor" || look === "helm";
}

function drawArmorShield(ctx, x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = "#d5e4f2";
  ctx.strokeStyle = "#f4efe4";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(8, -5);
  ctx.lineTo(7.2, 3);
  ctx.lineTo(0, 9);
  ctx.lineTo(-7.2, 3);
  ctx.lineTo(-8, -5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "#6f8da4";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-3.4, 0.2);
  ctx.lineTo(-0.8, 2.8);
  ctx.lineTo(4, -2.4);
  ctx.stroke();
  ctx.restore();
}

// 仅供界面预览：复用游戏里画火柴人的代码，不参与战斗，也不绘制血条/护甲条等 HUD。
export function drawFighterPreview(ctx, look, color, cx, baseline, scale = 1, facing = 1, weaponId = null) {
  const fighter = {
    x: -14,
    y: -58,
    w: 28,
    h: 58,
    rot: 0,
    alive: true,
    color,
    hitFlash: 0,
    walkCycle: 0,
    onGround: true,
    punchAnim: 0,
    kickAnim: 0,
    swingAnim: 0,
    grabAnim: 0,
    grabbingId: null,
    facing,
    look,
    jetpack: 0,
    jetBoost: 0,
    weapon: weaponId ? { typeId: weaponId } : null,
    hp: MAX_HP,
    armor: 0,
    shield: 0,
    shieldFlash: 0,
    haste: 0,
    jetFuel: 0,
  };
  ctx.save();
  ctx.translate(cx, baseline);
  ctx.scale(scale, scale);
  drawStick(ctx, fighter, true);
  ctx.restore();
}

function drawFighterNames(ctx, fighters) {
  ctx.textAlign = "center";
  for (const fighter of fighters) {
    if (!fighter.alive) continue;
    const cx = fighter.x + fighter.w / 2;
    ctx.font = "12px 'WenQuanYi Micro Hei', sans-serif";
    ctx.fillStyle = "#e8f2f4";
    ctx.fillText(fighter.name, cx, fighter.y - 16);
    if (fighter.weapon && Number.isFinite(fighter.weapon.ammo)) {
      ctx.font = "bold 12px 'WenQuanYi Micro Hei', sans-serif";
      ctx.fillStyle = "#f0b35a";
      ctx.fillText(String(fighter.weapon.ammo), cx + 32, fighter.y - 2);
    }
  }
}

export function renderGame(ctx, state) {
  const { time, arena, fighters, weapons, pickups, projectiles, explosions, particles, floaters, phase, countdown, paused, slowmo } = state;
  drawBackground(ctx, time, arena.palette, arena.id);
  drawPlatforms(ctx, arena.platforms);
  drawSpikes(ctx, arena.spikes || []);
  drawLava(ctx, time);

  for (const weapon of weapons) {
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath();
    ctx.ellipse(weapon.x, weapon.y + 7, 16, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    drawWeaponIcon(ctx, weapon.typeId, weapon.x, weapon.y - 1, 1, 1.78);
    ctx.fillStyle = "rgba(232,242,244,0.9)";
    ctx.font = "11px 'WenQuanYi Micro Hei', sans-serif";
    ctx.textAlign = "center";
    ctx.restore();
  }

  for (const pickup of pickups || []) {
    ctx.save();
    drawPickupIcon(ctx, pickup.typeId, pickup.x, pickup.y);
    ctx.fillStyle = "rgba(232,242,244,0.9)";
    ctx.font = "11px 'WenQuanYi Micro Hei', sans-serif";
    ctx.textAlign = "center";
    ctx.restore();
  }

  for (const shot of projectiles) {
    ctx.fillStyle = shot.color;
    ctx.beginPath();
    ctx.arc(shot.x, shot.y, shot.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.beginPath();
    ctx.moveTo(shot.x, shot.y);
    ctx.lineTo(shot.x - shot.vx * 0.02, shot.y - shot.vy * 0.02);
    ctx.stroke();
  }

  for (const blast of explosions || []) {
    const t = 1 - blast.life / blast.maxLife;
    ctx.strokeStyle = `rgba(255, 176, 90, ${Math.max(0, blast.life / blast.maxLife)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(blast.x, blast.y, blast.radius * (0.35 + t * 0.75), 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `rgba(255, 120, 60, ${0.18 * (blast.life / blast.maxLife)})`;
    ctx.beginPath();
    ctx.arc(blast.x, blast.y, blast.radius * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const fighter of fighters) {
    if (!fighter.alive && (fighter.deathTimer > 1.35 || fighter.y > LAVA_Y + 8)) continue;
    drawStick(ctx, fighter);
  }

  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
    ctx.globalAlpha = 1;
  }

  for (const f of floaters) {
    ctx.globalAlpha = Math.max(0, f.life / 0.7);
    ctx.fillStyle = f.color;
    ctx.font = "bold 14px 'WenQuanYi Micro Hei', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(f.text, f.x, f.y);
    ctx.globalAlpha = 1;
  }

  drawHud(ctx, state);
  drawFighterNames(ctx, fighters);

  if (phase === "countdown") {
    ctx.fillStyle = "rgba(8,14,20,0.28)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = "#f4efe4";
    ctx.font = "bold 72px 'WenQuanYi Micro Hei', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(countdown > 0 ? String(countdown) : "开始", VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.font = "20px 'WenQuanYi Micro Hei', sans-serif";
    ctx.fillText(state.arenaName || "", VIEW_W / 2, VIEW_H / 2 + 42);
    ctx.font = "16px 'WenQuanYi Micro Hei', sans-serif";
    const diffLine = state.difficultyName
      ? `难度 ${state.difficultyName}  ·  地图 ${state.arenaTierName || "普通"}`
      : `地图 ${state.arenaTierName || "普通"}`;
    ctx.fillText(diffLine, VIEW_W / 2, VIEW_H / 2 + 68);
    if (state.campaign) {
      ctx.fillText(
        `第 ${state.campaign.stage}/${state.campaign.total} 关 · ${state.campaign.name}`,
        VIEW_W / 2,
        VIEW_H / 2 + 94,
      );
    }
  }

  if (slowmo) {
    ctx.fillStyle = "rgba(8, 14, 20, 0.18)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = "#f4efe4";
    ctx.font = "bold 28px 'WenQuanYi Micro Hei', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("终结", VIEW_W / 2, 96);
  }

  if (paused) {
    ctx.fillStyle = "rgba(8,14,20,0.35)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

function drawPortrait(ctx, fighter, cx, cy, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "rgba(232,242,244,0.07)";
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.fillStyle = fighter.color;
  ctx.globalAlpha = 0.2;
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.25, r * 1.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.beginPath();
  ctx.arc(cx, cy + 1, 8.6, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(8,16,22,0.72)";
  ctx.fill();
  ctx.strokeStyle = fighter.color;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  if (!lookHidesEyes(fighter.look)) {
    ctx.fillStyle = "#f4efe4";
    ctx.beginPath();
    ctx.arc(cx - 2.7, cy + 0.4, 1.05, 0, Math.PI * 2);
    ctx.arc(cx + 2.7, cy + 0.4, 1.05, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(cx, cy + 1);
  ctx.scale(0.68, 0.68);
  drawHat(ctx, fighter.look, 0, 0, fighter.color, 1);
  ctx.restore();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = fighter.alive ? fighter.color : "rgba(232,242,244,0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawHud(ctx, state) {
  const { fighters, scores, modeLabel, arenaName, campaign } = state;
  const fontFamily = "'WenQuanYi Micro Hei', 'Noto Sans SC', 'Microsoft YaHei', sans-serif";
  const cy = 36;
  const pipsW = (MATCH_WINS - 1) * 12 + 8;
  const campaignText = campaign ? `第 ${campaign.stage}/${campaign.total} 关` : "";
  const modeText = campaign ? "闯关模式" : modeLabel;

  ctx.save();
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.font = `600 15px ${fontFamily}`;
  const modeW = ctx.measureText(modeText).width;
  const arenaW = ctx.measureText(arenaName).width;
  const progressW = campaign ? ctx.measureText(campaignText).width : pipsW;
  const sepW = 12;
  const innerW = modeW + sepW + progressW + sepW + arenaW;
  const panelX = 16;
  const panelY = 12;
  const panelW = innerW + 28;
  const panelH = 48;

  ctx.fillStyle = "rgba(8,14,20,0.62)";
  roundRect(ctx, panelX, panelY, panelW, panelH, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(126,224,200,0.2)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const drawSep = (x) => {
    ctx.fillStyle = "rgba(232,242,244,0.42)";
    ctx.beginPath();
    ctx.arc(x + 2, cy, 2, 0, Math.PI * 2);
    ctx.fill();
  };

  let x = panelX + 14;
  ctx.fillStyle = "#7ee0c8";
  ctx.fillText(modeText, x, cy);
  x += modeW;
  drawSep(x + 4);
  x += sepW;

  if (campaign) {
    ctx.fillStyle = "#e8f2f4";
    ctx.fillText(campaignText, x, cy);
    x += progressW;
  } else {
    // 五个点表示本场“先赢 5 回合”的进度：按当前领先者的胜场填充
    const topScore = fighters.reduce((best, f) => Math.max(best, scores[f.name] || 0), 0);
    const leaders = fighters.filter((f) => (scores[f.name] || 0) === topScore);
    const fillColor = topScore > 0 && leaders.length === 1 ? leaders[0].color : "#7ee0c8";
    const filled = Math.min(MATCH_WINS, topScore);
    for (let i = 0; i < MATCH_WINS; i++) {
      const px = x + 4 + i * 12;
      ctx.beginPath();
      ctx.arc(px, cy, 4, 0, Math.PI * 2);
      if (i < filled) {
        ctx.fillStyle = fillColor;
        ctx.fill();
      } else {
        ctx.fillStyle = "rgba(232,242,244,0.1)";
        ctx.fill();
        ctx.strokeStyle = "rgba(232,242,244,0.4)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    x += pipsW;
  }
  drawSep(x + 4);
  x += sepW;
  ctx.fillStyle = "#f0b35a";
  ctx.fillText(arenaName, x, cy);

  // 右上角：每名角色一个小头像 + 胜场数字
  const cardW = 64;
  const cardH = 44;
  const gap = 8;
  const topY = 12;
  const totalW = fighters.length * cardW + Math.max(0, fighters.length - 1) * gap;
  let cardX = VIEW_W - 16 - totalW;
  for (const fighter of fighters) {
    ctx.fillStyle = "rgba(8,14,20,0.62)";
    roundRect(ctx, cardX, topY, cardW, cardH, 12);
    ctx.fill();
    ctx.strokeStyle = fighter.alive ? "rgba(126,224,200,0.16)" : "rgba(232,242,244,0.08)";
    ctx.lineWidth = 1;
    ctx.stroke();
    drawPortrait(ctx, fighter, cardX + 21, topY + cardH / 2, 15);
    ctx.font = `700 18px ${fontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = fighter.alive ? "#f4f7f8" : "#9bb0b8";
    ctx.fillText(String(scores[fighter.name] || 0), cardX + 41, topY + cardH / 2 + 1);
    cardX += cardW + gap;
  }
  ctx.restore();
}

export function renderMenuBackdrop(ctx, time) {
  drawBackground(ctx, time);
  drawLava(ctx, time);
}
