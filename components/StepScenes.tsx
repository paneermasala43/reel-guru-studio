"use client";

import { useMemo, useState } from "react";
import { formatTime, toWhisperInput } from "@/lib/audio";
import { CAPTION_FONT } from "@/lib/fonts";
import { planScenes, segmentsToWords } from "@/lib/planner";
import { ENV_FPS } from "@/lib/engine/render";
import { useStudio } from "@/lib/store";
import { resetWorker, transcribe, WhisperModel } from "@/lib/transcribe";
import { CAMERAS, RenderProject, SCENE_KINDS, SCENE_LABELS, Scene, TRANSITIONS } from "@/lib/types";
import Preview from "./Preview";
import { Button, Card, Notice, Progress } from "./ui";

export default function StepScenes() {
  const { audio, segments, setSegments, scenes, setScenes, captions, setCaptions, setStep } = useStudio();
  const [model, setModel] = useState<WhisperModel>("Xenova/whisper-small");
  const [language, setLanguage] = useState("hindi");
  const [busy, setBusy] = useState<null | { label: string; pct: number }>(null);
  const [error, setError] = useState<string | null>(null);

  const project: RenderProject | null = useMemo(
    () =>
      audio && scenes.length
        ? {
            duration: audio.duration,
            fps: 30,
            scenes,
            words: segmentsToWords(segments),
            envelope: audio.envelope,
            captions,
            fontFamily: CAPTION_FONT,
          }
        : null,
    [audio, scenes, segments, captions]
  );

  if (!audio) return <Notice>Pehle Step 1 mein audio load karein.</Notice>;

  const regenerate = (segs = segments) => setScenes(planScenes(audio.duration, segs, audio.envelope, ENV_FPS));

  async function run() {
    if (!audio) return;
    setError(null);
    setBusy({ label: "Audio taiyaar ho raha hai…", pct: 2 });
    try {
      const samples = await toWhisperInput(audio.buffer);
      const segs = await transcribe(samples, audio.duration, model, language, (p) => {
        if (p.stage === "download")
          setBusy({ label: `AI model download (sirf pehli baar)… ${Math.round(p.percent || 0)}%`, pct: (p.percent || 0) * 0.5 });
        else setBusy({ label: "Bol ko text mein badal rahe hain… (lambi audio mein kuch minute lagte hain)", pct: 60 });
      });
      setSegments(segs);
      regenerate(segs);
    } catch (e) {
      resetWorker();
      setError(
        (e instanceof Error ? e.message : String(e)) +
          " — Internet check karein ya 'Bina transcription ke scenes banao' use karein."
      );
    } finally {
      setBusy(null);
    }
  }

  const updateScene = (id: string, patch: Partial<Scene>) => setScenes(scenes.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
      <div className="min-w-0 space-y-5">
        <Card title="Step 2a · Transcription (free, browser mein)">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-muted">
              Model
              <select
                value={model}
                onChange={(e) => setModel(e.target.value as WhisperModel)}
                className="mt-1 w-full rounded-lg border border-line bg-black px-3 py-2.5 text-sm text-foreground"
              >
                <option value="Xenova/whisper-small">Better Hindi (~250 MB, slower)</option>
                <option value="Xenova/whisper-base">Fast (~80 MB, kam accurate)</option>
              </select>
            </label>
            <label className="text-xs text-muted">
              Language
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-black px-3 py-2.5 text-sm text-foreground"
              >
                <option value="hindi">Hindi</option>
                <option value="english">English</option>
                <option value="auto">Auto detect</option>
              </select>
            </label>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button disabled={!!busy} onClick={run}>
              {segments.length ? "Dobara transcribe karo" : "Transcribe + scenes banao"}
            </Button>
            <Button
              variant="ghost"
              disabled={!!busy}
              onClick={() => {
                setSegments([]);
                regenerate([]);
              }}
            >
              Bina transcription ke scenes banao
            </Button>
          </div>
          <div className="mt-3 space-y-2">
            {busy && <Progress value={busy.pct} label={busy.label} />}
            {error && <Notice kind="error">{error}</Notice>}
          </div>
        </Card>

        {segments.length > 0 && (
          <Card
            title={`Subtitles (${segments.length}) — galat shabd yahan theek karein`}
            right={
              <Button variant="ghost" className="px-3 py-1.5 text-xs" onClick={() => regenerate()}>
                Scenes refresh
              </Button>
            }
          >
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {segments.map((s, i) => (
                <div key={i} className="flex gap-2">
                  <span className="w-12 shrink-0 pt-2 text-[11px] tabular-nums text-muted">{formatTime(s.start)}</span>
                  <textarea
                    value={s.text}
                    rows={1}
                    onChange={(e) => setSegments(segments.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
                    className="min-h-9 flex-1 resize-y rounded-md border border-line bg-black px-2 py-1.5 text-sm outline-none focus:border-accent"
                  />
                </div>
              ))}
            </div>
          </Card>
        )}

        {scenes.length > 0 && (
          <Card
            title={`Step 2b · Scenes (${scenes.length}) — har 3–5 sec mein naya shot`}
            right={
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={captions} onChange={(e) => setCaptions(e.target.checked)} className="accent-[#39FF14]" />
                Subtitles
              </label>
            }
          >
            <div className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
              {scenes.map((s, i) => (
                <div key={s.id} className="rounded-lg border border-line bg-black p-2.5">
                  <div className="mb-2 flex items-center justify-between text-[11px] text-muted">
                    <span>
                      #{i + 1} · {formatTime(s.start)}–{formatTime(s.end)}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <select
                      value={s.kind}
                      onChange={(e) => updateScene(s.id, { kind: e.target.value as Scene["kind"] })}
                      className="rounded-md border border-line bg-black px-2 py-1.5 text-xs"
                    >
                      {SCENE_KINDS.map((k) => (
                        <option key={k} value={k}>
                          {SCENE_LABELS[k]}
                        </option>
                      ))}
                    </select>
                    <select
                      value={s.camera}
                      onChange={(e) => updateScene(s.id, { camera: e.target.value as Scene["camera"] })}
                      className="rounded-md border border-line bg-black px-2 py-1.5 text-xs"
                    >
                      {CAMERAS.map((k) => (
                        <option key={k} value={k}>
                          Camera: {k}
                        </option>
                      ))}
                    </select>
                    <select
                      value={s.transition}
                      onChange={(e) => updateScene(s.id, { transition: e.target.value as Scene["transition"] })}
                      className="rounded-md border border-line bg-black px-2 py-1.5 text-xs"
                    >
                      {TRANSITIONS.map((k) => (
                        <option key={k} value={k}>
                          Transition: {k}
                        </option>
                      ))}
                    </select>
                  </div>
                  {s.text && <p className="mt-2 line-clamp-2 text-xs text-neutral-400">{s.text}</p>}
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>

      <div className="xl:sticky xl:top-[132px] xl:self-start">
        <Card title="Live preview">
          {project ? (
            <>
              <Preview project={project} audioBlob={audio.blob} />
              <Button className="mt-4 w-full" onClick={() => setStep(3)}>
                Next: Final render →
              </Button>
            </>
          ) : (
            <p className="py-10 text-center text-sm text-muted">Scenes banne ke baad preview yahan chalega.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
