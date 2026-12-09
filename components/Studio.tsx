"use client";

import { useEffect } from "react";
import { useStudio } from "@/lib/store";
import MediaTray from "./MediaTray";
import StepAudio from "./StepAudio";
import StepRender from "./StepRender";
import StepScenes from "./StepScenes";

const STEPS = [
  { n: 1, label: "Insta Downloader", sub: "Audio → MP3" },
  { n: 2, label: "Scene Generator", sub: "Transcribe + animate" },
  { n: 3, label: "Render & Export", sub: "MP4 1080×1920" },
] as const;

export default function Studio() {
  const { step, setStep, audio, scenes, refreshMedia, media, trayOpen, setTrayOpen } = useStudio();

  useEffect(() => {
    void refreshMedia();
  }, [refreshMedia]);

  const unlocked = (n: number) => n === 1 || (n === 2 && !!audio) || (n === 3 && !!audio && scenes.length > 0);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-black/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-sm font-black text-black">RG</div>
            <div>
              <h1 className="text-sm font-bold leading-tight">Reel Guru Studio</h1>
              <p className="text-[11px] text-muted">Reel audio → animated story video</p>
            </div>
          </div>
          <button
            onClick={() => setTrayOpen(!trayOpen)}
            className="rounded-lg border border-line px-3 py-2 text-xs font-semibold lg:hidden"
          >
            Media Tray ({media.length})
          </button>
        </div>
        <nav className="mx-auto grid max-w-[1500px] grid-cols-3 gap-2 px-4 pb-3">
          {STEPS.map((s) => {
            const active = step === s.n;
            const ok = unlocked(s.n);
            return (
              <button
                key={s.n}
                disabled={!ok}
                onClick={() => setStep(s.n)}
                className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition disabled:opacity-35 ${
                  active ? "border-accent bg-accent/10" : "border-line hover:border-neutral-600"
                }`}
              >
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${
                    active ? "bg-accent text-black" : "bg-neutral-800 text-neutral-300"
                  }`}
                >
                  {s.n}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold sm:text-sm">{s.label}</span>
                  <span className="hidden truncate text-[11px] text-muted sm:block">{s.sub}</span>
                </span>
              </button>
            );
          })}
        </nav>
      </header>

      <div className="mx-auto flex w-full max-w-[1500px] flex-1 gap-5 px-4 py-5">
        <main className="min-w-0 flex-1">
          {step === 1 && <StepAudio />}
          {step === 2 && <StepScenes />}
          {step === 3 && <StepRender />}
        </main>
        <MediaTray />
      </div>
    </div>
  );
}
