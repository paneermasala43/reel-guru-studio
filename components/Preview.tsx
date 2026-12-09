"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatTime } from "@/lib/audio";
import { Renderer } from "@/lib/engine/render";
import { ensureCaptionFont } from "@/lib/fonts";
import type { RenderProject } from "@/lib/types";

export default function Preview({ project, audioBlob }: { project: RenderProject; audioBlob: Blob }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const projectRef = useRef(project);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const url = useMemo(() => URL.createObjectURL(audioBlob), [audioBlob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);

  useEffect(() => {
    projectRef.current = project;
    if (rendererRef.current) rendererRef.current.setProject(project);
    else rendererRef.current = new Renderer(project);
  }, [project]);

  useEffect(() => {
    let raf = 0;
    let alive = true;
    let lastUi = 0;
    void ensureCaptionFont();
    const loop = (now: number) => {
      if (!alive) return;
      const c = canvasRef.current;
      const a = audioRef.current;
      const r = rendererRef.current;
      if (c && a && r) {
        const ctx = c.getContext("2d");
        if (ctx) r.draw(ctx, a.currentTime);
        if (now - lastUi > 200) {
          setTime(a.currentTime);
          lastUi = now;
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, []);

  const scene = project.scenes.find((s) => time >= s.start && time < s.end);

  return (
    <div className="space-y-3">
      <div className="relative mx-auto aspect-[9/16] w-full max-w-[340px] overflow-hidden rounded-xl border border-line bg-black">
        <canvas ref={canvasRef} width={540} height={960} className="h-full w-full" />
      </div>
      <audio
        ref={audioRef}
        src={url}
        preload="auto"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      <div className="mx-auto max-w-[340px] space-y-2">
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              const a = audioRef.current;
              if (!a) return;
              if (a.paused) void a.play();
              else a.pause();
            }}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold text-black"
            aria-label={playing ? "Pause" : "Play"}
          >
            {playing ? "❚❚" : "▶"}
          </button>
          <input
            type="range"
            min={0}
            max={project.duration}
            step={0.05}
            value={time}
            onChange={(e) => {
              const a = audioRef.current;
              if (a) a.currentTime = Number(e.target.value);
              setTime(Number(e.target.value));
            }}
            className="flex-1"
          />
          <span className="w-20 text-right text-xs tabular-nums text-muted">
            {formatTime(time)} / {formatTime(project.duration)}
          </span>
        </div>
        {scene && (
          <p className="truncate text-center text-[11px] text-muted">
            Scene {project.scenes.indexOf(scene) + 1}/{project.scenes.length} · {scene.kind}
          </p>
        )}
      </div>
    </div>
  );
}
