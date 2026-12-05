import { VOICE } from "@/game/data.js";

// Narration audio: edge-tts via the server, browser speechSynthesis as fallback.
let current = null; // the <audio> playing now, so stop() can cut it

/** Fetch one narration mp3. Resolves to a blob URL, or null when TTS is unavailable. */
export async function fetchNarration(text, timeoutMs = 8000) {
  try {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, voice: VOICE }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return URL.createObjectURL(await res.blob());
  } catch {
    return null;
  }
}

function speakWithBrowser(text, maxMs) {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = VOICE.slice(0, 5);
    u.onend = u.onerror = () => resolve();
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
    setTimeout(resolve, maxMs); // ponytail: some browsers never fire onend, the cap keeps the film moving
  });
}

/** Play a narration and resolve when it ends (or after maxMs). url null means browser voice. */
export function playNarration(url, text, maxMs = 16000) {
  if (!url) return speakWithBrowser(text, maxMs);
  return new Promise((resolve) => {
    const audio = new Audio(url);
    current = audio;
    const done = () => resolve();
    audio.onended = done;
    audio.onerror = () => speakWithBrowser(text, maxMs).then(done);
    audio.play().catch(() => speakWithBrowser(text, maxMs).then(done));
    setTimeout(done, maxMs);
  });
}

export function stopNarration() {
  current?.pause();
  current = null;
  window.speechSynthesis?.cancel();
}
