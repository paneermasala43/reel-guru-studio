import type { RenderProject, Scene, Word } from "../types";
import { Cam, drawSceneKind, FrameInfo, sceneBase } from "./scenes";
import { clamp, Ctx, easeInOut, easeOut, H, lerp, noise, W } from "./util";

export const ENV_FPS = 30;
const TRANSITION = 0.35;
const CAPTION_Y = 1430;

interface CaptionGroup {
  start: number;
  end: number;
  words: Word[];
}

function buildGroups(words: Word[], maxChars = 20, maxWords = 4): CaptionGroup[] {
  const groups: CaptionGroup[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (cur.length) groups.push({ start: cur[0].start, end: cur[cur.length - 1].end, words: cur });
    cur = [];
  };
  for (const w of words) {
    const chars = cur.reduce((n, x) => n + x.text.length + 1, 0) + w.text.length;
    const gap = cur.length ? w.start - cur[cur.length - 1].end : 0;
    if (cur.length && (chars > maxChars || cur.length >= maxWords || gap > 0.6)) flush();
    cur.push(w);
    if (/[।.!?,]$/.test(w.text)) flush();
  }
  flush();
  return groups;
}

function cameraFor(scene: Scene, t: number, lt: number, extraZoom: number): Cam {
  const base = sceneBase(scene.kind);
  const dur = Math.max(0.5, scene.end - scene.start);
  const u = easeInOut(clamp(lt / dur));
  let { x, y, zoom } = base;
  switch (scene.camera) {
    case "pushIn":
      zoom *= lerp(1, 1.14, u);
      break;
    case "pullOut":
      zoom *= lerp(1.14, 1, u);
      break;
    case "panLeft":
      x += lerp(70, -70, u);
      zoom *= 1.06;
      break;
    case "panRight":
      x += lerp(-70, 70, u);
      zoom *= 1.06;
      break;
    case "rise":
      y += lerp(90, -90, u);
      zoom *= 1.06;
      break;
    case "drift":
      x += Math.sin(lt * 0.6) * 30;
      y += Math.cos(lt * 0.5) * 20;
      zoom *= 1.05 + 0.03 * Math.sin(lt * 0.4);
      break;
  }
  // subtle handheld float
  x += noise(t * 0.7, 11) * 6;
  y += noise(t * 0.6, 12) * 6;
  return { x, y, zoom: zoom * extraZoom };
}

type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
function makeCanvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

export class Renderer {
  private groups: CaptionGroup[] = [];
  private off: AnyCanvas | null = null;
  private grain: AnyCanvas | null = null;
  private project!: RenderProject;

  constructor(project: RenderProject) {
    this.setProject(project);
  }

  setProject(p: RenderProject) {
    this.project = p;
    this.groups = buildGroups(p.words);
  }

  private sceneIndex(t: number) {
    const s = this.project.scenes;
    if (!s.length) return -1;
    let lo = 0;
    let hi = s.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (s[mid].start <= t) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  private frameInfo(scene: Scene, t: number): FrameInfo {
    const env = this.project.envelope;
    const e = env.length ? env[Math.min(env.length - 1, Math.max(0, Math.floor(t * ENV_FPS)))] : 0;
    const dur = Math.max(0.5, scene.end - scene.start);
    const lt = t - scene.start;
    return {
      t,
      lt,
      u: clamp(lt / dur),
      dur,
      mouth: clamp((e - 0.12) * 1.6) * (0.7 + 0.3 * Math.sin(t * 28)),
      emphasis: e,
      blink: (t * 0.29 + 0.13) % 1 < 0.032,
      scene,
      seed: scene.start,
    };
  }

  private drawScene(ctx: Ctx, scene: Scene, t: number, extraZoom = 1) {
    const f = this.frameInfo(scene, t);
    const cam = cameraFor(scene, t, f.lt, extraZoom);
    ctx.save();
    drawSceneKind(ctx, scene.kind, f, cam);
    ctx.restore();
  }

  /**
   * Draw the frame at time t. The canvas may be any size with a 9:16 ratio;
   * all drawing happens in a 1080×1920 logical space.
   */
  draw(ctx: Ctx, t: number) {
    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    const scale = cw / W;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);

    const i = this.sceneIndex(t);
    if (i < 0) return;
    const scenes = this.project.scenes;
    const scene = scenes[i];
    const lt = t - scene.start;
    const inTransition = i > 0 && lt < TRANSITION;
    const p = inTransition ? lt / TRANSITION : 1;

    const extraZoom = inTransition && scene.transition === "zoom" ? 1 + 0.22 * (1 - easeOut(p)) : 1;
    this.drawScene(ctx, scene, t, extraZoom);

    if (inTransition && scene.transition === "fade") {
      if (!this.off || this.off.width !== cw || this.off.height !== ch) this.off = makeCanvas(cw, ch);
      const octx = this.off.getContext("2d") as Ctx;
      octx.setTransform(scale, 0, 0, scale, 0, 0);
      octx.fillStyle = "#000";
      octx.fillRect(0, 0, W, H);
      this.drawScene(octx, scenes[i - 1], t);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1 - easeInOut(p);
      ctx.drawImage(this.off as CanvasImageSource, 0, 0);
      ctx.restore();
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    }
    if (inTransition && (scene.transition === "flash" || scene.transition === "zoom")) {
      const a = scene.transition === "flash" ? (1 - p) ** 2 * 0.85 : (1 - p) ** 2 * 0.3;
      ctx.fillStyle = `rgba(255,248,230,${a})`;
      ctx.fillRect(0, 0, W, H);
    }

    // global fade in / out
    const fadeIn = clamp(t / 0.6);
    const fadeOut = clamp((this.project.duration - t) / 0.8);
    const fade = Math.min(fadeIn, fadeOut);
    if (fade < 1) {
      ctx.fillStyle = `rgba(0,0,0,${1 - fade})`;
      ctx.fillRect(0, 0, W, H);
    }

    this.vignette(ctx);
    this.film(ctx, t, scale);
    if (this.project.captions) this.captions(ctx, t);
  }

  private vignette(ctx: Ctx) {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  private film(ctx: Ctx, t: number, scale: number) {
    if (!this.grain) {
      this.grain = makeCanvas(256, 256);
      const g = this.grain.getContext("2d") as Ctx;
      const img = g.createImageData(256, 256);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() * 255;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    }
    const pattern = ctx.createPattern(this.grain as CanvasImageSource, "repeat");
    if (!pattern) return;
    const ox = Math.floor((Math.sin(t * 97) * 0.5 + 0.5) * 256);
    const oy = Math.floor((Math.cos(t * 71) * 0.5 + 0.5) * 256);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, -ox, -oy);
    ctx.globalAlpha = 0.045;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, W * scale + 512, H * scale + 512);
    ctx.restore();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }

  private captions(ctx: Ctx, t: number) {
    let g: CaptionGroup | undefined;
    for (let i = this.groups.length - 1; i >= 0; i--) {
      const c = this.groups[i];
      if (c.start - 0.05 <= t) {
        if (t < c.end + 0.3) g = c;
        break;
      }
    }
    if (!g) return;
    const intro = easeOut((t - g.start) / 0.2);
    const pop = 0.8 + 0.2 * intro + Math.sin(intro * Math.PI) * 0.06;
    const size = 90;
    ctx.save();
    // readability band
    const band = ctx.createLinearGradient(0, CAPTION_Y - 200, 0, CAPTION_Y + 200);
    band.addColorStop(0, "rgba(0,0,0,0)");
    band.addColorStop(0.5, `rgba(0,0,0,${0.35 * intro})`);
    band.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = band;
    ctx.fillRect(0, CAPTION_Y - 200, W, 400);

    ctx.font = `800 ${size}px ${this.project.fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    const space = ctx.measureText(" ").width;
    const maxW = 930;
    const lines: { words: Word[]; width: number }[] = [];
    let line: Word[] = [];
    let lw = 0;
    for (const w of g.words) {
      const ww = ctx.measureText(w.text).width;
      if (line.length && lw + space + ww > maxW) {
        lines.push({ words: line, width: lw });
        line = [];
        lw = 0;
      }
      lw += (line.length ? space : 0) + ww;
      line.push(w);
    }
    if (line.length) lines.push({ words: line, width: lw });
    const lh = size * 1.3;
    const y0 = CAPTION_Y - ((lines.length - 1) * lh) / 2;
    ctx.translate(W / 2, CAPTION_Y);
    ctx.scale(pop, pop);
    ctx.translate(-W / 2, -CAPTION_Y);
    lines.forEach((ln, li) => {
      let x = W / 2 - ln.width / 2;
      const y = y0 + li * lh;
      for (const w of ln.words) {
        const ww = ctx.measureText(w.text).width;
        const active = t >= w.start && t < w.end + 0.05;
        const cx = x + ww / 2;
        ctx.save();
        ctx.translate(cx, y);
        if (active) ctx.scale(1.08, 1.08);
        ctx.shadowColor = "rgba(0,0,0,0.6)";
        ctx.shadowBlur = 14;
        ctx.lineWidth = 16;
        ctx.strokeStyle = "#000";
        ctx.strokeText(w.text, 0, 0);
        ctx.shadowBlur = 0;
        ctx.fillStyle = active ? "#39FF14" : "#ffffff";
        ctx.fillText(w.text, 0, 0);
        ctx.restore();
        x += ww + space;
      }
    });
    ctx.restore();
  }
}
