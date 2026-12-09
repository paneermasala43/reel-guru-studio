"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { decodeToAudioBuffer, encodeMp3, formatTime } from "@/lib/audio";
import { saveMedia } from "@/lib/mediaStore";
import { useStudio } from "@/lib/store";
import { Button, Card, Notice, Progress, Waveform } from "./ui";

type Status = { kind: "idle" } | { kind: "busy"; label: string; pct: number } | { kind: "error"; msg: string } | { kind: "ok"; msg: string };

function baseName(name: string) {
  return (name.replace(/\.[^.]+$/, "").replace(/[^\p{L}\p{N}\-_ ]+/gu, "").trim().slice(0, 50) || "audio").replace(/\s+/g, "-");
}

export default function StepAudio() {
  const { audio, loadAudio, refreshMedia, setStep } = useStudio();
  const [link, setLink] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const fileRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const busy = status.kind === "busy";

  /** Shared pipeline: any audio/video blob → MP3 → Media Tray → loaded into Step 2. */
  async function processBlob(blob: Blob, name: string) {
    setStatus({ kind: "busy", label: "Audio decode ho raha hai…", pct: 15 });
    const buf = await decodeToAudioBuffer(blob);
    setStatus({ kind: "busy", label: "High-quality MP3 (256 kbps) ban raha hai…", pct: 35 });
    const mp3 = await encodeMp3(buf, 256, (p) =>
      setStatus({ kind: "busy", label: "High-quality MP3 (256 kbps) ban raha hai…", pct: 35 + p * 50 })
    );
    setStatus({ kind: "busy", label: "Media Tray mein save ho raha hai…", pct: 90 });
    const fileName = `${baseName(name)}.mp3`;
    const { item, stored } = await saveMedia(mp3, fileName, "audio", buf.duration);
    await refreshMedia();
    await loadAudio(item);
    setStatus({
      kind: "ok",
      msg: stored
        ? `MP3 ready (${formatTime(buf.duration)}) — Media Tray mein save ho gaya.`
        : `Browser storage full thi, isliye MP3 aapke computer par download kar diya gaya (${formatTime(buf.duration)}).`,
    });
  }

  async function fromLink() {
    try {
      setStatus({ kind: "busy", label: "Instagram se reel dhoond rahe hain…", pct: 5 });
      const r = await fetch("/api/instagram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: link }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Reel nahi mili.");
      setStatus({ kind: "busy", label: "Reel ka audio stream aa raha hai…", pct: 10 });
      const media = await fetch(`/api/proxy?u=${encodeURIComponent(j.mediaUrl)}`);
      if (!media.ok) throw new Error("Instagram CDN se media nahi aa paya. 'Upload file' try karein.");
      const blob = await media.blob();
      const code = link.match(/\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)/)?.[1] || "reel";
      await processBlob(blob, `reel-${code}`);
    } catch (e) {
      setStatus({ kind: "error", msg: e instanceof Error ? e.message : String(e) });
    }
  }

  async function fromFile(f: File | undefined) {
    if (!f) return;
    if (!/^(audio|video)\//.test(f.type) && !/\.(mp3|mp4|m4a|mov|wav|aac|ogg|webm)$/i.test(f.name)) {
      setStatus({ kind: "error", msg: "Sirf audio ya video file chalegi (MP4, MP3, M4A, WAV…)." });
      return;
    }
    try {
      await processBlob(f, f.name);
    } catch (e) {
      setStatus({ kind: "error", msg: e instanceof Error ? e.message : String(e) });
    }
  }

  const audioUrl = useMemo(() => (audio ? URL.createObjectURL(audio.blob) : null), [audio]);
  useEffect(() => () => void (audioUrl && URL.revokeObjectURL(audioUrl)), [audioUrl]);
  const [playPct, setPlayPct] = useState(0);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Card title="Step 1 · Insta Downloader">
        <label className="mb-1.5 block text-xs font-semibold text-muted">Public Instagram Reel link</label>
        <input
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && link && !busy && fromLink()}
          placeholder="https://www.instagram.com/reel/…"
          className="w-full rounded-lg border border-line bg-black px-3 py-3 text-sm outline-none focus:border-accent"
        />
        <Button className="mt-3 w-full" disabled={!link.trim() || busy} onClick={fromLink}>
          Extract MP3
        </Button>
        <p className="mt-2 text-[11px] leading-relaxed text-muted">
          Video aapke device par save nahi hota — sirf audio nikal kar MP3 Media Tray mein jaata hai. Instagram kabhi-kabhi
          servers ko block karta hai; tab neeche wala upload use karein. Sirf wahi reels use karein jinka aapke paas haq hai.
        </p>

        <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-wider text-muted">
          <div className="h-px flex-1 bg-line" /> ya <div className="h-px flex-1 bg-line" />
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            if (!busy) void fromFile(e.dataTransfer.files[0]);
          }}
          onClick={() => !busy && fileRef.current?.click()}
          className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition ${
            drag ? "border-accent bg-accent/5" : "border-line hover:border-neutral-600"
          }`}
        >
          <p className="text-sm font-semibold">Upload file (hamesha chalega)</p>
          <p className="mt-1 text-xs text-muted">Reel ki MP4 ya koi MP3 / M4A / WAV yahan drop karein ya click karein</p>
          <input
            ref={fileRef}
            type="file"
            accept="video/*,audio/*,.mp3,.m4a,.mp4,.mov,.wav"
            className="hidden"
            onChange={(e) => {
              void fromFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>

        <div className="mt-4 space-y-2">
          {status.kind === "busy" && <Progress value={status.pct} label={status.label} />}
          {status.kind === "error" && <Notice kind="error">{status.msg}</Notice>}
          {status.kind === "ok" && <Notice kind="ok">{status.msg}</Notice>}
        </div>
      </Card>

      {audio && audioUrl && (
        <Card
          title="Loaded audio"
          right={<span className="text-xs text-muted">{formatTime(audio.duration)}</span>}
        >
          <p className="mb-2 truncate text-sm font-semibold">{audio.name}</p>
          <Waveform peaks={audio.peaks} progress={playPct} />
          <audio
            src={audioUrl}
            controls
            className="mt-2 h-9 w-full"
            onTimeUpdate={(e) => setPlayPct(e.currentTarget.currentTime / (e.currentTarget.duration || 1))}
          />
          <Button className="mt-4 w-full" onClick={() => setStep(2)}>
            Next: Scenes banao →
          </Button>
        </Card>
      )}
    </div>
  );
}
