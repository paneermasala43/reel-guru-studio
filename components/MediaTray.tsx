"use client";

import { useEffect, useMemo, useState } from "react";
import { formatBytes, formatTime } from "@/lib/audio";
import { deleteMedia, downloadBlob, MediaItem, storageEstimate } from "@/lib/mediaStore";
import { useStudio } from "@/lib/store";

function ItemRow({ item }: { item: MediaItem }) {
  const { loadAudio, setStep, refreshMedia, audio, setTrayOpen } = useStudio();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const url = useMemo(() => (open ? URL.createObjectURL(item.blob) : null), [open, item.blob]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  const inUse = audio?.mediaId === item.id;

  return (
    <li className={`rounded-lg border p-2.5 ${inUse ? "border-accent/60" : "border-line"} bg-black`}>
      <div className="flex items-start gap-2.5">
        <div
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-md text-[10px] font-bold ${
            item.kind === "audio" ? "bg-accent/15 text-accent" : "bg-accent2/20 text-blue-300"
          }`}
        >
          {item.kind === "audio" ? "MP3" : "MP4"}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold" title={item.name}>
            {item.name}
          </p>
          <p className="text-[11px] text-muted">
            {formatBytes(item.size)}
            {item.duration ? ` · ${formatTime(item.duration)}` : ""}
            {inUse ? " · in use" : ""}
          </p>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button onClick={() => setOpen(!open)} className="rounded-md border border-line px-2 py-1 text-[11px] hover:border-neutral-500">
          {open ? "Hide" : "Play"}
        </button>
        {item.kind === "audio" && (
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await loadAudio(item);
                setStep(2);
                setTrayOpen(false);
              } finally {
                setBusy(false);
              }
            }}
            className="rounded-md bg-accent px-2 py-1 text-[11px] font-semibold text-black disabled:opacity-50"
          >
            {busy ? "Loading…" : "Use"}
          </button>
        )}
        <button
          onClick={() => downloadBlob(item.blob, item.name)}
          className="rounded-md border border-line px-2 py-1 text-[11px] hover:border-neutral-500"
        >
          Download
        </button>
        <button
          onClick={async () => {
            if (!window.confirm(`"${item.name}" ko Media Tray se hata dein? Ye wapas nahi aayega.`)) return;
            await deleteMedia(item.id);
            await refreshMedia();
          }}
          className="rounded-md border border-red-950 px-2 py-1 text-[11px] text-red-400 hover:bg-red-950"
        >
          Delete
        </button>
      </div>
      {open && url && (
        <div className="mt-2">
          {item.kind === "audio" ? (
            <audio src={url} controls className="h-8 w-full" />
          ) : (
            <video src={url} controls playsInline className="mx-auto max-h-80 rounded-md" />
          )}
        </div>
      )}
    </li>
  );
}

export default function MediaTray() {
  const { media, trayOpen, setTrayOpen } = useStudio();
  const [est, setEst] = useState<{ usage: number; quota: number } | null>(null);
  useEffect(() => {
    void storageEstimate().then(setEst);
  }, [media]);

  const panel = (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold">Media Tray</h2>
          <p className="text-[11px] text-muted">Browser mein save — Downloads folder saaf rehta hai</p>
        </div>
        <button onClick={() => setTrayOpen(false)} className="text-xs text-muted lg:hidden">
          Close
        </button>
      </div>
      {est && est.quota > 0 && (
        <div className="mb-3">
          <div className="h-1.5 overflow-hidden rounded-full bg-neutral-900">
            <div className="h-full bg-accent2" style={{ width: `${Math.min(100, (est.usage / est.quota) * 100)}%` }} />
          </div>
          <p className="mt-1 text-[11px] text-muted">
            {formatBytes(est.usage)} used of {formatBytes(est.quota)}
          </p>
        </div>
      )}
      {media.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line p-4 text-center text-xs text-muted">
          Abhi khaali hai. Extract kiye MP3 aur final videos yahan dikhenge.
        </p>
      ) : (
        <ul className="space-y-2 overflow-y-auto pr-1">
          {media.map((m) => (
            <ItemRow key={m.id} item={m} />
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <>
      <aside className="sticky top-[132px] hidden h-[calc(100vh-150px)] w-80 shrink-0 rounded-xl border border-line bg-panel p-4 lg:block">
        {panel}
      </aside>
      {trayOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/70" onClick={() => setTrayOpen(false)} />
          <div className="absolute right-0 top-0 h-full w-[88%] max-w-sm border-l border-line bg-panel p-4">{panel}</div>
        </div>
      )}
    </>
  );
}
