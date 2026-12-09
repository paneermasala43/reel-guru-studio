import type { Camera, Gesture, Scene, SceneKind, Segment, Transition, Word } from "./types";

/** Keyword → visual metaphor. Hindi (Devanagari), Hinglish and English. */
const KEYWORDS: [SceneKind, string[]][] = [
  ["thief", ["चोर", "चोरी", "लुटेर", "chor", "thief", "steal"]],
  ["diya", ["दीया", "दीये", "दीपक", "दीप", "ज्योति", "रोशनी", "प्रकाश", "लौ", "deepak", "diya", "lamp", "flame", "light"]],
  ["lotus", ["कमल", "फूल", "खिल", "कीचड़", "kamal", "lotus", "flower", "bloom"]],
  ["river", ["नदी", "धारा", "बहत", "बहना", "सागर", "समुद्र", "लहर", "पानी", "nadi", "river", "flow", "ocean", "wave", "water"]],
  ["cage", ["पिंजर", "बंधन", "जंजीर", "कैद", "मुक्त", "आज़ाद", "आजाद", "स्वतंत्र", "cage", "chain", "prison", "free"]],
  ["mirror", ["आईना", "आइना", "दर्पण", "प्रतिबिंब", "परछाई", "mirror", "reflection"]],
  ["cosmos", ["आकाश", "आसमान", "तारे", "ब्रह्मांड", "अस्तित्व", "अनंत", "परमात्मा", "sky", "star", "cosmos", "universe", "existence", "infinite"]],
  ["sunrise", ["सुबह", "सूरज", "सूर्य", "भोर", "सवेरा", "जाग", "subah", "morning", "sunrise", "dawn", "awake"]],
  ["moon", ["चाँद", "चांद", "चंद्र", "रात", "अंधेर", "chand", "raat", "moon", "night", "dark"]],
  ["rain", ["बारिश", "वर्षा", "बादल", "baarish", "rain", "cloud"]],
  ["disciples", ["शिष्य", "भिक्षु", "भिक्खु", "साधु", "शिष्यों", "disciple", "monk", "bhikshu"]],
];

const GENERIC_METAPHORS: SceneKind[] = ["cosmos", "lotus", "river", "diya"];
const ROTATION: SceneKind[] = ["guru", "disciples", "gesture", "wide", "guru", "disciples", "guru"];

function matchKind(text: string): SceneKind | null {
  const t = text.toLowerCase();
  for (const [kind, words] of KEYWORDS) if (words.some((w) => t.includes(w.toLowerCase()))) return kind;
  return null;
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Split transcript chunks into words with estimated per-word timings. */
export function segmentsToWords(segments: Segment[]): Word[] {
  const words: Word[] = [];
  for (const seg of segments) {
    const parts = seg.text.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) continue;
    const weights = parts.map((p) => Math.max(2, p.length) + 1);
    const total = weights.reduce((a, b) => a + b, 0);
    const span = Math.max(0.2, seg.end - seg.start);
    let t = seg.start;
    parts.forEach((p, i) => {
      const d = (weights[i] / total) * span;
      words.push({ start: t, end: t + d, text: p });
      t += d;
    });
  }
  return words;
}

/** Quiet moments in the audio (in seconds) — good places to cut. */
function findPauses(envelope: Float32Array, fps: number): number[] {
  const pauses: number[] = [];
  let run = 0;
  for (let i = 0; i < envelope.length; i++) {
    if (envelope[i] < 0.12) run++;
    else {
      if (run >= fps * 0.15) pauses.push((i - run / 2) / fps);
      run = 0;
    }
  }
  return pauses;
}

/**
 * Break the full audio into 3–5 s scenes. Cut points prefer sentence
 * boundaries, then audio pauses, and fall back to a fixed rhythm.
 */
export function planScenes(
  duration: number,
  segments: Segment[],
  envelope: Float32Array,
  fps: number
): Scene[] {
  const MIN = 3;
  const MAX = 5;
  const sentenceCuts = segments.flatMap((s) => [s.start, s.end]).filter((t) => t > 0.5 && t < duration - 0.5);
  const pauseCuts = findPauses(envelope, fps);

  const bounds: number[] = [0];
  let cur = 0;
  while (duration - cur > MAX) {
    const inWindow = (t: number) => t >= cur + MIN && t <= cur + MAX;
    const s = sentenceCuts.filter(inWindow);
    const p = pauseCuts.filter(inWindow);
    let next: number;
    if (s.length) next = s.reduce((a, b) => (Math.abs(b - cur - 4) < Math.abs(a - cur - 4) ? b : a));
    else if (p.length) next = p.reduce((a, b) => (Math.abs(b - cur - 4) < Math.abs(a - cur - 4) ? b : a));
    else next = cur + 4;
    bounds.push(next);
    cur = next;
  }
  if (duration - cur < 2 && bounds.length > 1) bounds.pop();
  bounds.push(duration);

  const cameras: Camera[] = ["pushIn", "panLeft", "pullOut", "panRight", "rise", "drift"];
  const transitions: Transition[] = ["fade", "cut", "zoom", "cut", "flash", "cut"];
  const gestures: Gesture[] = ["explain", "point", "offer", "mudra", "heart"];

  const scenes: Scene[] = [];
  let rot = 0;
  let sinceMetaphor = 0;
  for (let i = 0; i < bounds.length - 1; i++) {
    const start = bounds[i];
    const end = bounds[i + 1];
    // a sentence belongs to the scene that contains its midpoint
    let own = segments.filter((s) => {
      const mid = (s.start + s.end) / 2;
      return mid >= start && mid < end;
    });
    if (!own.length) own = segments.filter((s) => s.end > start + 0.2 && s.start < end - 0.2);
    const text = own.map((s) => s.text.trim()).join(" ");
    const prev = scenes[i - 1]?.kind;
    let kind: SceneKind;
    const matched = matchKind(text);
    if (i === 0) kind = "wide";
    else if (i === bounds.length - 2 && bounds.length > 4)
      kind = KEYWORDS.find(([k]) => k === "sunrise")![1].some((w) => text.toLowerCase().includes(w)) ? "sunrise" : "wide";
    else if (matched && matched !== prev) kind = matched;
    else if (sinceMetaphor >= 5) kind = GENERIC_METAPHORS[hash(text + i) % GENERIC_METAPHORS.length];
    else {
      kind = ROTATION[rot++ % ROTATION.length];
      if (kind === prev) kind = ROTATION[rot++ % ROTATION.length];
    }
    sinceMetaphor = ["wide", "guru", "gesture", "disciples"].includes(kind) ? sinceMetaphor + 1 : 0;
    scenes.push({
      id: `s${i}`,
      start,
      end,
      kind,
      camera: cameras[i % cameras.length],
      transition: i === 0 ? "fade" : transitions[i % transitions.length],
      gesture: gestures[i % gestures.length],
      text,
    });
  }
  return scenes;
}
