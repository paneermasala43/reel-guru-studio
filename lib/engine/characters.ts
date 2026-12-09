import type { Gesture } from "../types";
import { clamp, Ctx, easeInOut, ellipse, glow, lerp, noise, OUTLINE, rgba } from "./util";

/* ------------------------------------------------------------------ */
/*  Original sage character: "Acharya" — silver flowing beard, bald   */
/*  crown with white side hair, heavy serene eyelids, cream robe with */
/*  terracotta shawl. Designed as an original cartoon persona.        */
/* ------------------------------------------------------------------ */

const SKIN = "#c68a5f";
const SKIN_DARK = "#9d6542";
const ROBE = "#efe6d3";
const ROBE_SHADE = "#cdbfa3";
const SHAWL = "#b4532a";
const SHAWL_DARK = "#8a3a1b";
const GOLD = "#e3b04b";
const BEARD = "#f5f3ee";
const BEARD_SHADE = "#c9c4bb";

export interface GuruState {
  t: number;
  mouth: number; // 0..1
  blink: boolean;
  gesture: Gesture;
  gestureAmt: number; // 0..1 how far into the gesture pose
  emphasis: number; // 0..1 audio loudness
  look?: number; // -1..1 horizontal gaze
  silhouette?: boolean;
}

type P = [number, number];
const POSES: Record<Gesture, { L: P; R: P; Lh: HandShape; Rh: HandShape }> = {
  mudra: { L: [-200, -78], R: [200, -78], Lh: "mudra", Rh: "mudra" },
  explain: { L: [-200, -78], R: [235, -440], Lh: "mudra", Rh: "open" },
  point: { L: [-200, -78], R: [185, -545], Lh: "mudra", Rh: "point" },
  offer: { L: [-215, -265], R: [215, -265], Lh: "open", Rh: "open" },
  heart: { L: [-200, -78], R: [40, -285], Lh: "mudra", Rh: "flat" },
};
type HandShape = "mudra" | "open" | "point" | "flat";

function ik(sx: number, sy: number, tx: number, ty: number, l1: number, l2: number, bend: number) {
  const dx = tx - sx;
  const dy = ty - sy;
  const d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.5);
  const a = Math.atan2(dy, dx);
  const c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const ang = a + bend * Math.acos(c);
  return {
    ex: sx + Math.cos(ang) * l1,
    ey: sy + Math.sin(ang) * l1,
    hx: sx + Math.cos(a) * d,
    hy: sy + Math.sin(a) * d,
  };
}

function hand(ctx: Ctx, x: number, y: number, shape: HandShape, side: number, angle: number, sil: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = sil ? "#0b0a12" : SKIN;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  const finger = (fx: number, fy: number, len: number, a: number, w = 13) => {
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.roundRect(-w / 2, -len, w, len, w / 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };
  if (shape === "open") {
    for (let i = 0; i < 4; i++) finger(-15 + i * 10, -14, 34 - Math.abs(i - 1.5) * 4, (i - 1.5) * 0.12);
    finger(-22 * side, 6, 26, -0.9 * side);
  } else if (shape === "point") {
    finger(-4, -16, 46, 0.05);
    finger(10, -6, 18, 0.6);
    finger(-20 * side, 2, 22, -0.8 * side);
  } else if (shape === "flat") {
    for (let i = 0; i < 4; i++) finger(-12 * side, -12 + i * 9, 30, -1.45 * side, 12);
  }
  ellipse(ctx, 0, 0, 24, 27);
  ctx.fill();
  ctx.stroke();
  if (shape === "mudra" && !sil) {
    ctx.strokeStyle = rgba(SKIN_DARK, 0.9);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, -22, 9, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function arm(ctx: Ctx, sx: number, sy: number, tx: number, ty: number, bend: number, sil: boolean) {
  const j = ik(sx, sy, tx, ty, 132, 122, bend);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // outline
  ctx.strokeStyle = sil ? "#0b0a12" : "rgba(30,18,12,0.5)";
  ctx.lineWidth = 66;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(j.ex, j.ey);
  ctx.lineTo(j.hx, j.hy);
  ctx.stroke();
  ctx.strokeStyle = sil ? "#0b0a12" : ROBE;
  ctx.lineWidth = 60;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(j.ex, j.ey);
  ctx.stroke();
  ctx.lineWidth = 50;
  ctx.beginPath();
  ctx.moveTo(j.ex, j.ey);
  ctx.lineTo(j.hx, j.hy);
  ctx.stroke();
  if (!sil) {
    // sleeve cuff
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 8;
    const a = Math.atan2(j.hy - j.ey, j.hx - j.ex);
    const cx = j.hx - Math.cos(a) * 22;
    const cy = j.hy - Math.sin(a) * 22;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a + Math.PI / 2) * 26, cy + Math.sin(a + Math.PI / 2) * 26);
    ctx.lineTo(cx - Math.cos(a + Math.PI / 2) * 26, cy - Math.sin(a + Math.PI / 2) * 26);
    ctx.stroke();
  }
  return { ...j, angle: Math.atan2(j.hy - j.ey, j.hx - j.ex) + Math.PI / 2 };
}

/**
 * Draw the sage seated cross-legged. (x,y) = base centre on the ground.
 * At s = 1 the figure is ~590 px tall.
 */
export function drawGuru(ctx: Ctx, x: number, y: number, s: number, st: GuruState) {
  const sil = !!st.silhouette;
  const breathe = Math.sin(st.t * 1.6) * 3;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  // ground shadow
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ellipse(ctx, 0, 6, 300, 34);
  ctx.fill();

  // crossed legs
  const legG = ctx.createLinearGradient(0, -130, 0, 10);
  legG.addColorStop(0, sil ? "#0b0a12" : ROBE);
  legG.addColorStop(1, sil ? "#0b0a12" : ROBE_SHADE);
  ctx.fillStyle = legG;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-270, -10);
  ctx.bezierCurveTo(-290, -110, -150, -150, 0, -135);
  ctx.bezierCurveTo(150, -150, 290, -110, 270, -10);
  ctx.bezierCurveTo(200, 18, -200, 18, -270, -10);
  ctx.fill();
  ctx.stroke();
  if (!sil) {
    ctx.strokeStyle = rgba(ROBE_SHADE, 0.9);
    ctx.lineWidth = 4;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 70, -120);
      ctx.quadraticCurveTo(i * 80 + 20, -60, i * 90, -14);
      ctx.stroke();
    }
  }

  // torso
  ctx.save();
  ctx.translate(0, breathe * 0.4);
  const bodyG = ctx.createLinearGradient(-200, -340, 200, -80);
  bodyG.addColorStop(0, sil ? "#0b0a12" : "#fbf5e8");
  bodyG.addColorStop(1, sil ? "#0b0a12" : ROBE_SHADE);
  ctx.fillStyle = bodyG;
  ctx.beginPath();
  ctx.moveTo(-150, -340);
  ctx.bezierCurveTo(-200, -300, -225, -190, -225, -95);
  ctx.lineTo(225, -95);
  ctx.bezierCurveTo(225, -190, 200, -300, 150, -340);
  ctx.bezierCurveTo(80, -372, -80, -372, -150, -340);
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  if (!sil) {
    // terracotta shawl over left shoulder with gold trim
    ctx.fillStyle = SHAWL;
    ctx.beginPath();
    ctx.moveTo(-150, -342);
    ctx.bezierCurveTo(-60, -360, 10, -300, 60, -230);
    ctx.bezierCurveTo(110, -165, 170, -120, 226, -100);
    ctx.lineTo(150, -95);
    ctx.bezierCurveTo(60, -140, 0, -200, -60, -250);
    ctx.bezierCurveTo(-120, -300, -200, -300, -215, -200);
    ctx.bezierCurveTo(-215, -280, -190, -330, -150, -342);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-150, -342);
    ctx.bezierCurveTo(-60, -360, 10, -300, 60, -230);
    ctx.bezierCurveTo(110, -165, 170, -120, 226, -100);
    ctx.stroke();
    ctx.strokeStyle = SHAWL_DARK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-60, -250);
    ctx.bezierCurveTo(-20, -220, 20, -190, 50, -160);
    ctx.stroke();
  }
  ctx.restore();

  // arms (behind beard)
  const pose = POSES[st.gesture];
  const rest = POSES.mudra;
  const g = easeInOut(clamp(st.gestureAmt));
  const wob = (k: number) => noise(st.t * 1.3 + k, k) * 10 + st.emphasis * 14 * Math.sin(st.t * 7 + k);
  const L: P = [lerp(rest.L[0], pose.L[0], g) + wob(1), lerp(rest.L[1], pose.L[1], g) + wob(2) * g];
  const R: P = [lerp(rest.R[0], pose.R[0], g) + wob(3), lerp(rest.R[1], pose.R[1], g) + wob(4) * g];
  const la = arm(ctx, -150, -318 + breathe * 0.4, L[0], L[1], 1, sil);
  const ra = arm(ctx, 150, -318 + breathe * 0.4, R[0], R[1], -1, sil);

  // head group
  ctx.save();
  const nod = noise(st.t * 0.8, 7) * 0.05 + st.emphasis * 0.025 * Math.sin(st.t * 5);
  ctx.translate(0, -415 + breathe);
  ctx.rotate(nod);
  drawHead(ctx, st, sil);
  ctx.restore();

  // hands on top
  hand(ctx, la.hx, la.hy, g > 0.5 ? pose.Lh : rest.Lh, 1, la.angle, sil);
  hand(ctx, ra.hx, ra.hy, g > 0.5 ? pose.Rh : rest.Rh, -1, ra.angle, sil);

  ctx.restore();
}

function drawHead(ctx: Ctx, st: GuruState, sil: boolean) {
  const dark = "#0b0a12";
  const jaw = st.mouth * 9;
  const sway = Math.sin(st.t * 1.1) * 4;

  // side hair (behind)
  ctx.fillStyle = sil ? dark : "#e9e5dc";
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sx * 60, -40);
    ctx.bezierCurveTo(sx * 105, -50, sx * 110, 10, sx * 92, 50);
    ctx.bezierCurveTo(sx * 80, 70, sx * 62, 50, sx * 58, 30);
    ctx.fill();
  }

  // ears
  ctx.fillStyle = sil ? dark : SKIN_DARK;
  ellipse(ctx, -76, -6, 13, 24);
  ctx.fill();
  ellipse(ctx, 76, -6, 13, 24);
  ctx.fill();

  // head
  const hg = ctx.createRadialGradient(-25, -60, 10, 0, -10, 110);
  hg.addColorStop(0, sil ? dark : "#dca27a");
  hg.addColorStop(1, sil ? dark : SKIN);
  ctx.fillStyle = hg;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3;
  ellipse(ctx, 0, -12, 74, 92);
  ctx.fill();
  ctx.stroke();
  if (sil) {
    // beard silhouette only
    ctx.fillStyle = dark;
    beardPath(ctx, jaw, sway);
    ctx.fill();
    return;
  }

  // bald crown highlight
  ctx.fillStyle = "rgba(255,240,220,0.35)";
  ellipse(ctx, -20, -78, 32, 16, -0.3);
  ctx.fill();

  // eyebrows (white, bushy, gently raised on emphasis)
  const browUp = st.emphasis * 5;
  ctx.strokeStyle = "#f2efe9";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sx * 14, -36 - browUp);
    ctx.quadraticCurveTo(sx * 32, -48 - browUp, sx * 52, -38 - browUp);
    ctx.stroke();
  }

  // eyes — heavy, serene lids
  const open = st.blink ? 0.02 : 0.5 + st.emphasis * 0.15;
  const look = (st.look ?? 0) * 4;
  for (const sx of [-1, 1]) {
    const ex = sx * 30;
    const ey = -16;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, ey, 17, 11, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = "#fbf6ee";
    ctx.fillRect(ex - 20, ey - 14, 40, 28);
    ctx.fillStyle = "#3a2316";
    ellipse(ctx, ex + look, ey + 2, 8.5, 8.5);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ellipse(ctx, ex + look + 3, ey - 1, 2.4, 2.4);
    ctx.fill();
    // upper lid
    ctx.fillStyle = SKIN_DARK;
    ctx.fillRect(ex - 20, ey - 14, 40, 22 * (1 - open));
    ctx.restore();
    ctx.strokeStyle = "#3b2418";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ex - 18, ey - 11 + 22 * (1 - open));
    ctx.quadraticCurveTo(ex, ey - 13 + 22 * (1 - open), ex + 18, ey - 11 + 22 * (1 - open));
    ctx.stroke();
  }

  // nose
  ctx.strokeStyle = rgba(SKIN_DARK, 0.95);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-3, -6);
  ctx.quadraticCurveTo(-12, 20, -2, 24);
  ctx.quadraticCurveTo(6, 26, 12, 20);
  ctx.stroke();

  // cheeks warmth
  glow(ctx, -42, 14, 22, "#e07a5f", 0.25);
  glow(ctx, 42, 14, 22, "#e07a5f", 0.25);

  // mouth (visible in beard)
  ctx.fillStyle = "#3d1a14";
  ellipse(ctx, 0, 44 + jaw * 0.5, 15 + st.mouth * 4, 2.5 + st.mouth * 11);
  ctx.fill();

  // beard
  const bg = ctx.createLinearGradient(0, 20, 0, 270);
  bg.addColorStop(0, BEARD);
  bg.addColorStop(1, BEARD_SHADE);
  ctx.fillStyle = bg;
  ctx.strokeStyle = "rgba(90,80,70,0.45)";
  ctx.lineWidth = 3;
  beardPath(ctx, jaw, sway);
  ctx.fill();
  ctx.stroke();
  // strands
  ctx.strokeStyle = "rgba(160,150,140,0.55)";
  ctx.lineWidth = 2.5;
  for (let i = -4; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 12, 70 + jaw);
    ctx.bezierCurveTo(i * 14 + sway, 130 + jaw, i * 10 + sway * 1.5, 190 + jaw, i * 6 + sway * 2, 230 + jaw - Math.abs(i) * 12);
    ctx.stroke();
  }
  // moustache
  ctx.fillStyle = "#faf8f4";
  ctx.strokeStyle = "rgba(90,80,70,0.4)";
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, 30);
    ctx.bezierCurveTo(sx * 18, 24, sx * 40, 30, sx * 50, 56);
    ctx.bezierCurveTo(sx * 38, 46, sx * 20, 42, 0, 40);
    ctx.fill();
    ctx.stroke();
  }
}

function beardPath(ctx: Ctx, jaw: number, sway: number) {
  ctx.beginPath();
  ctx.moveTo(-70, 0);
  ctx.bezierCurveTo(-78, 60, -70, 120, -50 + sway, 190 + jaw);
  ctx.bezierCurveTo(-30 + sway, 240 + jaw, -10 + sway * 2, 268 + jaw, 4 + sway * 2, 282 + jaw);
  ctx.bezierCurveTo(14 + sway * 2, 262 + jaw, 40 + sway, 230 + jaw, 54 + sway, 190 + jaw);
  ctx.bezierCurveTo(72, 120, 78, 60, 70, 0);
  ctx.bezierCurveTo(60, 30, 40, 52, 22, 54 + jaw);
  ctx.quadraticCurveTo(0, 62 + jaw, -22, 54 + jaw);
  ctx.bezierCurveTo(-40, 52, -60, 30, -70, 0);
  ctx.closePath();
}

/* ------------------------------------------------------------------ */
/*  Disciples                                                         */
/* ------------------------------------------------------------------ */

export interface DiscipleState {
  t: number;
  robe: string;
  skin: string;
  view: "side" | "front";
  seed: number;
  light?: number; // warm diya light on face 0..1
}

/** (x,y) base centre. At s=1 ~ 400px tall. Side view faces left. */
export function drawDisciple(ctx: Ctx, x: number, y: number, s: number, st: DiscipleState) {
  const nod = Math.max(0, Math.sin(st.t * 0.9 + st.seed * 3)) ** 8 * 0.12;
  const breathe = Math.sin(st.t * 1.4 + st.seed) * 2.5;
  const blink = (st.t * 0.27 + st.seed * 0.37) % 1 < 0.035;
  const robeDark = shade(st.robe, 0.72);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ellipse(ctx, 0, 4, 170, 22);
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3;

  if (st.view === "side") {
    // kneeling body facing left
    ctx.fillStyle = st.robe;
    ctx.beginPath();
    ctx.moveTo(-150, 0);
    ctx.bezierCurveTo(-160, -70, -90, -90, -60, -110);
    ctx.bezierCurveTo(-80, -190, -70, -250, -30, -275 + breathe);
    ctx.bezierCurveTo(30, -290 + breathe, 80, -250, 85, -180);
    ctx.bezierCurveTo(100, -110, 120, -40, 110, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = robeDark;
    ctx.beginPath();
    ctx.moveTo(-30, -275 + breathe);
    ctx.bezierCurveTo(10, -200, 60, -120, 110, -10);
    ctx.lineTo(85, -10);
    ctx.bezierCurveTo(40, -110, 0, -190, -40, -262 + breathe);
    ctx.fill();
    // hands in lap
    ctx.fillStyle = st.skin;
    ellipse(ctx, -95, -95, 26, 18, -0.3);
    ctx.fill();
    ctx.stroke();
    // head
    ctx.save();
    ctx.translate(-10, -320 + breathe);
    ctx.rotate(-nod);
    ctx.fillStyle = st.skin;
    ellipse(ctx, 0, 0, 52, 58);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255,240,220,0.3)";
    ellipse(ctx, -8, -30, 22, 10, -0.2);
    ctx.fill();
    ctx.fillStyle = shade(st.skin, 0.8);
    ellipse(ctx, 18, 2, 10, 15);
    ctx.fill();
    // face profile details
    ctx.strokeStyle = "#2a1810";
    ctx.lineWidth = 4;
    ctx.beginPath();
    if (blink) {
      ctx.moveTo(-36, -4);
      ctx.lineTo(-24, -4);
    } else ctx.arc(-30, -4, 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-50, 4);
    ctx.lineTo(-58, 16);
    ctx.lineTo(-49, 18);
    ctx.stroke();
    if (st.light) glow(ctx, -40, 10, 70, "#ffb347", st.light * 0.35);
    ctx.restore();
  } else {
    // front view
    ctx.fillStyle = st.robe;
    ctx.beginPath();
    ctx.moveTo(-170, 0);
    ctx.bezierCurveTo(-180, -60, -140, -90, -110, -100);
    ctx.bezierCurveTo(-120, -190, -100, -250, -60, -270 + breathe);
    ctx.lineTo(60, -270 + breathe);
    ctx.bezierCurveTo(100, -250, 120, -190, 110, -100);
    ctx.bezierCurveTo(140, -90, 180, -60, 170, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = robeDark;
    ctx.beginPath();
    ctx.moveTo(-60, -270 + breathe);
    ctx.bezierCurveTo(0, -200, 60, -140, 110, -100);
    ctx.lineTo(90, -80);
    ctx.bezierCurveTo(40, -130, -20, -190, -75, -255 + breathe);
    ctx.fill();
    ctx.fillStyle = st.skin;
    ellipse(ctx, -30, -95, 30, 18);
    ctx.fill();
    ctx.stroke();
    ellipse(ctx, 30, -95, 30, 18);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.translate(0, -322 + breathe);
    ctx.rotate(nod * 0.3);
    ctx.translate(0, nod * 30);
    ctx.fillStyle = shade(st.skin, 0.82);
    ellipse(ctx, -54, 2, 11, 17);
    ctx.fill();
    ellipse(ctx, 54, 2, 11, 17);
    ctx.fill();
    ctx.fillStyle = st.skin;
    ellipse(ctx, 0, 0, 54, 60);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255,240,220,0.3)";
    ellipse(ctx, -12, -34, 22, 10, -0.2);
    ctx.fill();
    ctx.strokeStyle = "#2a1810";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      if (blink || st.seed % 2 === 0) {
        // calm closed eyes (listening deeply)
        ctx.arc(sx * 20, -2, 9, 0.15 * Math.PI, 0.85 * Math.PI);
      } else {
        ctx.arc(sx * 20, -2, 4.5, 0, Math.PI * 2);
      }
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 22, 12, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
    glow(ctx, -28, 16, 16, "#e07a5f", 0.25);
    glow(ctx, 28, 16, 16, "#e07a5f", 0.25);
    if (st.light) glow(ctx, 0, 30, 90, "#ffb347", st.light * 0.3);
    ctx.restore();
  }
  ctx.restore();
}

export function shade(c: string, k: number) {
  const n = parseInt(c.replace("#", ""), 16);
  const r = Math.round(((n >> 16) & 255) * k);
  const g = Math.round(((n >> 8) & 255) * k);
  const b = Math.round((n & 255) * k);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/* ------------------------------------------------------------------ */
/*  Cloaked night thief (walk cycle, facing left)                     */
/* ------------------------------------------------------------------ */
export function drawThief(ctx: Ctx, x: number, y: number, s: number, t: number, look = 0) {
  const step = t * 5;
  const bob = Math.abs(Math.sin(step)) * 8;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // long moon shadow
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(260, 30);
  ctx.lineTo(260, 60);
  ctx.lineTo(40, 6);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  ctx.lineWidth = 3;
  // legs
  ctx.strokeStyle = "#1b1726";
  ctx.lineCap = "round";
  ctx.lineWidth = 26;
  for (const ph of [0, Math.PI]) {
    const a = Math.sin(step + ph) * 0.5;
    ctx.beginPath();
    ctx.moveTo(0, -150 - bob);
    ctx.lineTo(Math.sin(a) * 80, -70 - bob * 0.5);
    ctx.lineTo(Math.sin(a) * 110 + (a > 0 ? -10 : 0), 0);
    ctx.stroke();
  }
  // cloak body leaning forward (sneaky)
  ctx.save();
  ctx.translate(0, -bob);
  ctx.rotate(-0.15);
  const cg = ctx.createLinearGradient(-60, -380, 60, -120);
  cg.addColorStop(0, "#2d2740");
  cg.addColorStop(1, "#15121f");
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.moveTo(-40, -330);
  ctx.bezierCurveTo(-90, -260, -95, -180, -70, -130);
  ctx.lineTo(80, -130);
  ctx.bezierCurveTo(95, -200, 70, -300, 30, -340);
  ctx.closePath();
  ctx.fill();
  // sack on back
  ctx.fillStyle = "#6b5236";
  ellipse(ctx, 70, -270, 55, 65, 0.3);
  ctx.fill();
  ctx.strokeStyle = "#3d2e1e";
  ctx.lineWidth = 3;
  ctx.stroke();
  // head with cloth mask
  ctx.fillStyle = "#8a5a3c";
  ellipse(ctx, -20, -385, 40, 44);
  ctx.fill();
  ctx.fillStyle = "#1f1a2c";
  ctx.beginPath();
  ctx.arc(-20, -392, 44, Math.PI * 1.05, Math.PI * 1.95);
  ctx.fill();
  ctx.fillRect(-62, -378, 84, 26);
  ctx.fillStyle = "#fff";
  ellipse(ctx, -44 + look * 6, -392, 6, 5);
  ctx.fill();
  ctx.fillStyle = "#111";
  ellipse(ctx, -46 + look * 8, -392, 3, 3);
  ctx.fill();
  // arm reaching forward
  ctx.strokeStyle = "#221d31";
  ctx.lineWidth = 24;
  ctx.beginPath();
  ctx.moveTo(-30, -300);
  ctx.lineTo(-95, -250 + Math.sin(step) * 8);
  ctx.lineTo(-130, -265 + Math.sin(step) * 8);
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}
