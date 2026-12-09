// Speech-to-text in the browser with Whisper (transformers.js). Free, no API key.
// Loaded from a CDN inside a module worker so the app bundle stays small.
import { pipeline, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2";

env.allowLocalModels = false;

let asr = null;
let loadedModel = null;

self.onmessage = async (e) => {
  const { type, audio, model, language } = e.data || {};
  if (type !== "transcribe") return;
  try {
    if (!asr || loadedModel !== model) {
      asr = await pipeline("automatic-speech-recognition", model, {
        device: "wasm",
        dtype: "q8",
        progress_callback: (p) => self.postMessage({ type: "progress", data: p }),
      });
      loadedModel = model;
    }
    self.postMessage({ type: "status", message: "transcribing" });
    const opts = {
      task: "transcribe",
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: true,
    };
    if (language && language !== "auto") opts.language = language;
    const out = await asr(audio, opts);
    self.postMessage({ type: "result", data: out });
  } catch (err) {
    self.postMessage({ type: "error", message: String((err && err.message) || err) });
  }
};
