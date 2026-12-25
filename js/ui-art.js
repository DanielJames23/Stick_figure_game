import { AI_LOOKS, COLORS } from "./constants.js";
import { drawFighterPreview, drawPickupIcon, drawWeaponIcon } from "./render.js";

// 所有菜单/说明页插画都画在 DOM canvas 上，只负责界面展示；
// 角色和道具图案直接复用游戏渲染用的画法。
function prepare(canvas, width, height) {
  const dpr = 2;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  return ctx;
}

function groundShadow(ctx, x, y, rx, ry = 3) {
  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawArrowHead(ctx, x, y, angle, size = 6.5) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - size * Math.cos(angle - 0.55), y - size * Math.sin(angle - 0.55));
  ctx.lineTo(x - size * Math.cos(angle + 0.55), y - size * Math.sin(angle + 0.55));
  ctx.closePath();
  ctx.fill();
}

function drawCurvedArrow(ctx, sx, sy, cx, cy, ex, ey, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(cx, cy, ex, ey);
  ctx.stroke();
  drawArrowHead(ctx, ex, ey, Math.atan2(ey - cy, ex - cx), 7);
  ctx.restore();
}

function drawBurst(ctx, x, y, radius) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#ffae5c";
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? radius : radius * 0.46;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffe7a8";
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCampaignArt(ctx) {
  const baseY = 54;
  const stepW = 17;
  const stepH = 9;
  // 一级级升高的台阶
  for (let i = 0; i < 4; i++) {
    const x = 18 + i * stepW;
    const top = baseY - (i + 1) * stepH;
    ctx.fillStyle = i % 2 === 0 ? "#1b4650" : "#1e4f58";
    ctx.fillRect(x, top, stepW, baseY - top);
    ctx.fillStyle = "#7ee0c8";
    ctx.globalAlpha = 0.86 - i * 0.06;
    ctx.fillRect(x, top, stepW, 2.2);
    ctx.globalAlpha = 0.24;
    ctx.fillRect(x, top, 2.2, baseY - top);
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = "rgba(126, 224, 200, 0.48)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(12, baseY + 0.5);
  ctx.lineTo(108, baseY + 0.5);
  ctx.stroke();

  // 最高一级上的旗子
  const topX = 18 + 3 * stepW;
  const topY = baseY - 4 * stepH;
  ctx.strokeStyle = "#f0b35a";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(topX + 11, topY);
  ctx.lineTo(topX + 11, topY - 15);
  ctx.stroke();
  ctx.fillStyle = "#ff8a66";
  ctx.beginPath();
  ctx.moveTo(topX + 11, topY - 15);
  ctx.lineTo(topX + 28, topY - 10.2);
  ctx.lineTo(topX + 11, topY - 5.4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffe7a8";
  ctx.beginPath();
  ctx.arc(topX + 11, topY - 15, 1.8, 0, Math.PI * 2);
  ctx.fill();
}

function drawSoloArt(ctx, count) {
  const xs = count === 1 ? [60] : count === 2 ? [42, 78] : [28, 60, 92];
  const scale = count === 1 ? 0.66 : count === 2 ? 0.62 : 0.56;
  xs.forEach((x, i) => groundShadow(ctx, x, 55, 14 * (scale / 0.62)));
  xs.forEach((x, i) => {
    drawFighterPreview(ctx, AI_LOOKS[i % AI_LOOKS.length], COLORS.ai[i % COLORS.ai.length], x, 54, scale);
  });
}

function drawDuoArt(ctx, looks) {
  groundShadow(ctx, 42, 55, 15);
  groundShadow(ctx, 78, 55, 15);
  drawFighterPreview(ctx, looks.p1, COLORS.p1, 42, 54, 0.62, 1);
  drawFighterPreview(ctx, looks.p2, COLORS.p2, 78, 54, 0.62, -1);
}

export function paintModeArt(canvas, mode, looks = { p1: "band", p2: "brim" }) {
  const ctx = prepare(canvas, 120, 60);
  if (mode === "campaign") drawCampaignArt(ctx);
  else if (mode === "duo") drawDuoArt(ctx, looks);
  else drawSoloArt(ctx, { solo1: 1, solo2: 2, solo3: 3 }[mode] || 1);
}

export function paintLookPreview(canvas, look, slot) {
  const ctx = prepare(canvas, 84, 100);
  const color = slot === "p2" ? COLORS.p2 : COLORS.p1;
  groundShadow(ctx, 42, 89.5, 18, 3.2);
  drawFighterPreview(ctx, look, color, 42, 88, 1.06, 1);
}

export function paintKnockIcon(canvas, control) {
  const ctx = prepare(canvas, 64, 36);
  const blast = control.field === "blastKnock";
  if (blast) drawBurst(ctx, 15, 23.5, 9);
  drawWeaponIcon(ctx, control.weapon, blast ? 38 : 32, blast ? 16 : 18, 1, blast ? 1.12 : 1.3);
}

function drawArmorMeter(ctx, cx, y, ratio, showShield) {
  const barW = 44;
  const barH = 4.6;
  const x = cx - barW / 2;
  ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
  ctx.fillRect(x - 1.2, y - 1.2, barW + 2.4, barH + 2.4);
  ctx.fillStyle = "rgba(213, 228, 242, 0.16)";
  ctx.fillRect(x, y, barW, barH);
  if (ratio > 0) {
    ctx.fillStyle = "#9fd4ff";
    ctx.fillRect(x, y, barW * Math.min(1, ratio), barH);
  }
  if (showShield) {
    ctx.save();
    ctx.translate(x + barW + 9, y + barH / 2);
    const s = 0.58;
    ctx.scale(s, s);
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
}

function drawLegendArt(ctx, kind) {
  if (kind === "pickups") {
    const items = ["haste", "shield", "jetpack", "armor"];
    const xs = [28, 76, 124, 172];
    items.forEach((typeId, i) => {
      ctx.fillStyle = "rgba(232, 242, 244, 0.055)";
      ctx.beginPath();
      ctx.arc(xs[i], 46, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(xs[i], 46);
      ctx.scale(1.62, 1.62);
      drawPickupIcon(ctx, typeId, 0, 0);
      ctx.restore();
    });
    return;
  }

  if (kind === "swap") {
    groundShadow(ctx, 58, 79.5, 17);
    drawFighterPreview(ctx, "cap", COLORS.p1, 57, 78, 0.84, 1, "sword");
    groundShadow(ctx, 154, 82, 28, 3);
    drawWeaponIcon(ctx, "bat", 152, 63, 1, 1.72);
    drawCurvedArrow(ctx, 99, 35, 116, 17, 134, 34, "#7ee0c8");
    drawCurvedArrow(ctx, 137, 48, 118, 59, 101, 44, "#f0b35a");
    return;
  }

  groundShadow(ctx, 100, 80, 17);
  drawFighterPreview(ctx, "band", COLORS.p1, 100, 78, 0.86, 1);
  if (kind === "full-armor") drawArmorMeter(ctx, 100, 83.5, 1, true);
  else drawArmorMeter(ctx, 100, 83.5, 0.55, false);
}

export function paintLegendArt(canvas, kind) {
  const ctx = prepare(canvas, 200, 92);
  drawLegendArt(ctx, kind);
}
