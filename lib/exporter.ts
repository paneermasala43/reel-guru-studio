"use client";

import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  getFirstEncodableAudioCodec,
  getFirstEncodableVideoCodec,
  Mp4OutputFormat,
  Output,
} from "mediabunny";
import { Renderer } from "./engine/render";
import type { RenderProject } from "./types";

export interface ExportOptions {
  width: number; // 1080 or 720
  fps: number;
  onProgress: (p: number, etaSec: number) => void;
  signal?: AbortSignal;
}

/** Render every frame on a canvas and encode an MP4 fully in the browser (WebCodecs). */
export async function exportMp4(project: RenderProject, audio: AudioBuffer, opts: ExportOptions): Promise<Blob> {
  if (typeof VideoEncoder === "undefined") {
    throw new Error(
      "Ye browser video encoding (WebCodecs) support nahi karta. Laptop/PC par Chrome ya Edge ka latest version use karein."
    );
  }
  const width = opts.width;
  const height = Math.round((width * 16) / 9);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas not available");

  const videoCodec = await getFirstEncodableVideoCodec(["avc", "hevc", "vp9", "av1"], { width, height });
  if (!videoCodec) throw new Error("Is device par koi bhi video codec encode nahi ho pa raha.");
  const audioCodec = await getFirstEncodableAudioCodec(["aac", "opus"], {
    numberOfChannels: Math.min(2, audio.numberOfChannels),
    sampleRate: audio.sampleRate,
  });
  if (!audioCodec) throw new Error("Is device par audio encode nahi ho pa raha.");

  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
  // Instagram-friendly bitrates: crisp, but a 2-minute reel stays ~100–130 MB at most.
  const videoBitrate = width >= 1080 ? 7_000_000 : 4_000_000;
  const videoSource = new CanvasSource(canvas, { codec: videoCodec, bitrate: videoBitrate, keyFrameInterval: 2 });
  const audioSource = new AudioBufferSource({ codec: audioCodec, bitrate: 192_000 });
  output.addVideoTrack(videoSource, { frameRate: opts.fps });
  output.addAudioTrack(audioSource);
  await output.start();

  try {
    await audioSource.add(audio);
    audioSource.close();

    const renderer = new Renderer(project);
    const frames = Math.ceil(project.duration * opts.fps);
    const startedAt = performance.now();
    for (let i = 0; i < frames; i++) {
      if (opts.signal?.aborted) throw new DOMException("Render cancelled", "AbortError");
      const t = i / opts.fps;
      renderer.draw(ctx, t);
      await videoSource.add(t, 1 / opts.fps);
      if (i % 10 === 0 || i === frames - 1) {
        const done = (i + 1) / frames;
        const elapsed = (performance.now() - startedAt) / 1000;
        opts.onProgress(done, done > 0.01 ? (elapsed / done) * (1 - done) : 0);
        // yield so the UI stays responsive
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    videoSource.close();
    await output.finalize();
  } catch (e) {
    await output.cancel().catch(() => {});
    throw e;
  }
  const buf = output.target.buffer;
  if (!buf) throw new Error("Encoding produced no data");
  return new Blob([buf], { type: "video/mp4" });
}
