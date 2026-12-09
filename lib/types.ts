export interface Segment {
  start: number;
  end: number;
  text: string;
}

export interface Word {
  start: number;
  end: number;
  text: string;
}

export const SCENE_KINDS = [
  "wide",
  "guru",
  "gesture",
  "disciples",
  "cosmos",
  "river",
  "lotus",
  "cage",
  "mirror",
  "diya",
  "thief",
  "moon",
  "sunrise",
  "rain",
] as const;
export type SceneKind = (typeof SCENE_KINDS)[number];

export const SCENE_LABELS: Record<SceneKind, string> = {
  wide: "Ashram wide (banyan tree)",
  guru: "Guru close-up",
  gesture: "Hand gesture close-up",
  disciples: "Disciples listening",
  cosmos: "Cosmos / existence",
  river: "Flowing river",
  lotus: "Blooming lotus",
  cage: "Cage breaking / freedom",
  mirror: "Mirror / reflection",
  diya: "Diya flame / light",
  thief: "Thief in the night",
  moon: "Moonrise",
  sunrise: "Sunrise / awakening",
  rain: "Rain / clouds",
};

export const CAMERAS = ["pushIn", "pullOut", "panLeft", "panRight", "rise", "drift"] as const;
export type Camera = (typeof CAMERAS)[number];

export const TRANSITIONS = ["cut", "fade", "flash", "zoom"] as const;
export type Transition = (typeof TRANSITIONS)[number];

export const GESTURES = ["explain", "point", "mudra", "offer", "heart"] as const;
export type Gesture = (typeof GESTURES)[number];

export interface Scene {
  id: string;
  start: number;
  end: number;
  kind: SceneKind;
  camera: Camera;
  transition: Transition;
  gesture: Gesture;
  text: string;
}

export interface RenderProject {
  duration: number;
  fps: number;
  scenes: Scene[];
  words: Word[];
  envelope: Float32Array;
  captions: boolean;
  fontFamily: string;
}
