"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatBytes, formatTime } from "@/lib/audio";
import { exportMp4 } from "@/lib/exporter";
import { CAPTION_FONT, ensureCaptionFont } from "@/lib/fonts";
import { downloadBlob, saveMedia } from "@/lib/mediaStore";
import { segmentsToWords } from "@/lib/planner";
import { useStudio } from "@/lib/store";
import { Button, Card, Notice, Progress } from "./ui";

export default function StepRender() {
  const { audio, scenes, segments, captions, setCaptions, refreshMedia } = useStudio();
  const [width, setWidth] = useState(1080);
  const [progress, setProgress] = useState<{ p: number; eta: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; name: string; stored: boolean } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const url = useMemo(() => (result ? URL.createObjectURL(result.blob) : null), [result]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  if (!audio || !scenes.length) return <Notice>Pehle Step 2 mein scenes banayein.</Notice>;

  async function render() {
    if (!audio) return;
    setError(null);
    setResult(null);
    const ac = new AbortController();
    abortRef.current = ac;
    setProgress({ p: 0, eta: 0 });
    try {
      await ensureCaptionFont();
      const blob = await exportMp4(
        {
          duration: audio.duration,
          fps: 30,
          scenes,
          words: segmentsToWords(segments),
          envelope: audio.envelope,
          captions,
          fontFamily: CAPTION_FONT,
        },
        audio.buffer,
        { width, fps: 30, signal: ac.signal, onProgress: (p, eta) => setProgress({ p, eta }) }
      );
      const name = `${audio.name.replace(/\.mp3$/i, "")}-story-${width === 1080 ? "1080x1920" : "720x1280"}.mp4`;
      const { stored } = await saveMedia(blob, name, "video", audio.duration);
      await refreshMedia();
      setResult({ blob, name, stored });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setError(e instanceof Error ? e.message : String(e));
    } finally {
      setProgress(null);
      abortRef.current = null;
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Card title="Step 3 · Final render (browser mein, free)">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-muted">
            Quality
            <select
              value={width}
              onChange={(e) => setWidth(Number(e.target.value))}
              disabled={!!progress}
              className="mt-1 w-full rounded-lg border border-line bg-black px-3 py-2.5 text-sm text-foreground"
            >
              <option value={1080}>Full HD 1080×1920 (best)</option>
              <option value={720}>HD 720×1280 (fast, mobile ke liye)</option>
            </select>
          </label>
          <label className="flex items-end gap-2 pb-3 text-sm">
            <input
              type="checkbox"
              checked={captions}
              disabled={!!progress}
              onChange={(e) => setCaptions(e.target.checked)}
              className="accent-[#39FF14]"
            />
            Animated subtitles burn-in
          </label>
        </div>
        <p className="mt-3 text-xs text-muted">
          Length: {formatTime(audio.duration)} · {scenes.length} scenes · 30 fps. Render ke dauraan ye tab khula rakhein.
        </p>
        <div className="mt-4 flex gap-2">
          <Button className="flex-1" disabled={!!progress} onClick={render}>
            {progress ? "Rendering…" : "Render MP4"}
          </Button>
          {progress && (
            <Button variant="danger" onClick={() => abortRef.current?.abort()}>
              Cancel
            </Button>
          )}
        </div>
        <div className="mt-3 space-y-2">
          {progress && (
            <Progress
              value={progress.p * 100}
              label={`${Math.round(progress.p * 100)}%${progress.eta ? ` · lagbhag ${formatTime(progress.eta)} baaki` : ""}`}
            />
          )}
          {error && <Notice kind="error">{error}</Notice>}
        </div>
      </Card>

      {result && url && (
        <Card title="Final video ready">
          <video src={url} controls playsInline className="mx-auto max-h-[70vh] rounded-xl border border-line" />
          <Button className="mt-4 w-full py-4 text-base" onClick={() => downloadBlob(result.blob, result.name)}>
            Download Final Video (MP4)
          </Button>
          <p className="mt-2 text-center text-xs text-muted">
            {formatBytes(result.blob.size)} ·{" "}
            {result.stored ? "Ek copy Media Tray mein bhi save hai." : "Browser storage full thi, isliye copy seedha download ho gayi."}
          </p>
        </Card>
      )}
    </div>
  );
}
