"use client";

import { Mp3Encoder } from "@breezystack/lamejs";
import { ALL_FORMATS, AudioBufferSink, BlobSource, Input } from "mediabunny";

/** Decode any audio/video blob (mp3, m4a, mp4, webm…) into an AudioBuffer. */
export async function decodeToAudioBuffer(blob: Blob): Promise<AudioBuffer> {
  const data = await blob.arrayBuffer();
  const ctx = new AudioContext();
  try {
    return await ctx.decodeAudioData(data.slice(0));
  } catch (first) {
    // Fallback: demux + decode with Mediabunny (WebCodecs) for containers the
    // browser's decodeAudioData does not understand.
    try {
      return await decodeWithMediabunny(blob, ctx.sampleRate);
    } catch {
      throw new Error(
        "Is file se audio nahi nikal paya. Koi aur MP4/MP3 file try karein. (" +
          (first instanceof Error ? first.message : String(first)) +
          ")"
      );
    }
  } finally {
    void ctx.close();
  }
}

async function decodeWithMediabunny(blob: Blob, sampleRate: number): Promise<AudioBuffer> {
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  const track = await input.getPrimaryAudioTrack();
  if (!track) throw new Error("No audio track");
  const sink = new AudioBufferSink(track);
  const parts: AudioBuffer[] = [];
  for await (const wrapped of sink.buffers()) parts.push(wrapped.buffer);
  if (!parts.length) throw new Error("Empty audio track");
  const channels = Math.min(2, parts[0].numberOfChannels);
  const sr = parts[0].sampleRate || sampleRate;
  const length = parts.reduce((n, b) => n + b.length, 0);
  const out = new AudioBuffer({ numberOfChannels: channels, length, sampleRate: sr });
  for (let c = 0; c < channels; c++) {
    const dest = out.getChannelData(c);
    let off = 0;
    for (const p of parts) {
      dest.set(p.getChannelData(Math.min(c, p.numberOfChannels - 1)), off);
      off += p.length;
    }
  }
  return out;
}

function floatTo16(src: Float32Array): Int16Array {
  const out = new Int16Array(src.length);
  for (let i = 0; i < src.length; i++) {
    const s = Math.max(-1, Math.min(1, src[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

/** Encode an AudioBuffer to a high quality MP3 (default 256 kbps). */
export async function encodeMp3(
  buf: AudioBuffer,
  kbps = 256,
  onProgress?: (p: number) => void
): Promise<Blob> {
  // LAME only accepts standard rates; resample if needed.
  const okRates = [32000, 44100, 48000];
  let src = buf;
  if (!okRates.includes(buf.sampleRate)) src = await resample(buf, 44100, Math.min(2, buf.numberOfChannels));
  const channels = Math.min(2, src.numberOfChannels);
  const enc = new Mp3Encoder(channels, src.sampleRate, kbps);
  const left = floatTo16(src.getChannelData(0));
  const right = channels > 1 ? floatTo16(src.getChannelData(1)) : undefined;
  const block = 1152;
  const chunks: BlobPart[] = [];
  for (let i = 0; i < left.length; i += block) {
    const l = left.subarray(i, i + block);
    const out = right ? enc.encodeBuffer(l, right.subarray(i, i + block)) : enc.encodeBuffer(l);
    if (out.length) chunks.push(new Uint8Array(out));
    if ((i / block) % 400 === 0) {
      onProgress?.(i / left.length);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  const end = enc.flush();
  if (end.length) chunks.push(new Uint8Array(end));
  onProgress?.(1);
  return new Blob(chunks, { type: "audio/mpeg" });
}

export async function resample(buf: AudioBuffer, rate: number, channels = 1): Promise<AudioBuffer> {
  const length = Math.ceil(buf.duration * rate);
  const ctx = new OfflineAudioContext(channels, length, rate);
  const node = ctx.createBufferSource();
  node.buffer = buf;
  node.connect(ctx.destination);
  node.start();
  return ctx.startRendering();
}

/** 16 kHz mono Float32 samples — the format Whisper expects. */
export async function toWhisperInput(buf: AudioBuffer): Promise<Float32Array> {
  const r = await resample(buf, 16000, 1);
  return r.getChannelData(0).slice();
}

/** Min/max peaks for a waveform preview. */
export function computePeaks(buf: AudioBuffer, count = 160): number[] {
  const data = buf.getChannelData(0);
  const step = Math.max(1, Math.floor(data.length / count));
  const peaks: number[] = [];
  let max = 0;
  for (let i = 0; i < count; i++) {
    let m = 0;
    const s = i * step;
    for (let j = s; j < Math.min(s + step, data.length); j += 16) m = Math.max(m, Math.abs(data[j]));
    peaks.push(m);
    max = Math.max(max, m);
  }
  return peaks.map((p) => (max ? p / max : 0));
}

/** Smoothed loudness per video frame (0..1) — drives lip sync & emphasis. */
export function computeEnvelope(buf: AudioBuffer, fps = 30): Float32Array {
  const data = buf.getChannelData(0);
  const per = buf.sampleRate / fps;
  const frames = Math.ceil(buf.duration * fps);
  const env = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    const s = Math.floor(f * per);
    const e = Math.min(data.length, Math.floor(s + per));
    let sum = 0;
    let n = 0;
    for (let i = s; i < e; i += 4) {
      sum += data[i] * data[i];
      n++;
    }
    env[f] = n ? Math.sqrt(sum / n) : 0;
  }
  // normalise against the 95th percentile so a few loud spikes don't dominate
  const sorted = Array.from(env).sort((a, b) => a - b);
  const ref = sorted[Math.floor(sorted.length * 0.95)] || 1;
  let prev = 0;
  for (let f = 0; f < frames; f++) {
    const v = Math.min(1, env[f] / ref);
    // fast attack, slower release
    prev = v > prev ? prev + (v - prev) * 0.7 : prev + (v - prev) * 0.35;
    env[f] = prev;
  }
  return env;
}

export function formatTime(sec: number): string {
  if (!isFinite(sec)) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
