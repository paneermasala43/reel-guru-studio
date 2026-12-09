"use client";

import { create } from "zustand";
import { computeEnvelope, computePeaks, decodeToAudioBuffer } from "./audio";
import { ENV_FPS } from "./engine/render";
import { listMedia, MediaItem } from "./mediaStore";
import type { Scene, Segment } from "./types";

export interface LoadedAudio {
  mediaId: string;
  name: string;
  blob: Blob;
  buffer: AudioBuffer;
  duration: number;
  peaks: number[];
  envelope: Float32Array;
}

interface StudioState {
  step: 1 | 2 | 3;
  audio: LoadedAudio | null;
  segments: Segment[];
  scenes: Scene[];
  captions: boolean;
  media: MediaItem[];
  trayOpen: boolean;
  setStep: (s: 1 | 2 | 3) => void;
  setSegments: (s: Segment[]) => void;
  setScenes: (s: Scene[]) => void;
  setCaptions: (v: boolean) => void;
  setTrayOpen: (v: boolean) => void;
  refreshMedia: () => Promise<void>;
  loadAudio: (item: Pick<MediaItem, "id" | "name" | "blob">) => Promise<void>;
}

export const useStudio = create<StudioState>((set) => ({
  step: 1,
  audio: null,
  segments: [],
  scenes: [],
  captions: true,
  media: [],
  trayOpen: false,
  setStep: (step) => set({ step }),
  setSegments: (segments) => set({ segments }),
  setScenes: (scenes) => set({ scenes }),
  setCaptions: (captions) => set({ captions }),
  setTrayOpen: (trayOpen) => set({ trayOpen }),
  refreshMedia: async () => set({ media: await listMedia() }),
  loadAudio: async (item) => {
    const buffer = await decodeToAudioBuffer(item.blob);
    set({
      audio: {
        mediaId: item.id,
        name: item.name,
        blob: item.blob,
        buffer,
        duration: buffer.duration,
        peaks: computePeaks(buffer),
        envelope: computeEnvelope(buffer, ENV_FPS),
      },
      segments: [],
      scenes: [],
    });
  },
}));
