'use client';

/**
 * Human-like Hindi speech engine:
 * 1. Fetches neural Indian Hindi voice from /api/tts (Gemini TTS) with in-memory caching & prefetching
 * 2. Falls back cleanly to best installed browser Hindi voice (Microsoft Swara / Hemant / Google Hindi)
 */

const audioCache = new Map<string, string>(); // text -> object URL or data URL
const inflightRequests = new Map<string, Promise<string | null>>();

let activeAudio: HTMLAudioElement | null = null;
let currentSpeakToken = 0;

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const byteChars = atob(base64);
  const byteNumbers = new Uint8Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++) {
    byteNumbers[i] = byteChars.charCodeAt(i);
  }
  const blob = new Blob([byteNumbers], { type: mimeType });
  return URL.createObjectURL(blob);
}

async function fetchTtsAudioUrl(text: string): Promise<string | null> {
  const key = text.trim();
  if (!key) return null;

  const cached = audioCache.get(key);
  if (cached) return cached;

  const inflight = inflightRequests.get(key);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: key }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) return null;
      const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
      if (!data.audioBase64) return null;

      const url = base64ToBlobUrl(data.audioBase64, data.mimeType || 'audio/wav');
      if (audioCache.size > 40) {
        const oldestKey = audioCache.keys().next().value;
        if (oldestKey) {
          const oldestUrl = audioCache.get(oldestKey);
          if (oldestUrl?.startsWith('blob:')) URL.revokeObjectURL(oldestUrl);
          audioCache.delete(oldestKey);
        }
      }
      audioCache.set(key, url);
      return url;
    } catch {
      return null;
    } finally {
      inflightRequests.delete(key);
    }
  })();

  inflightRequests.set(key, promise);
  return promise;
}

export function prefetchHindiSpeech(texts: Array<string | undefined | null>): void {
  if (typeof window === 'undefined') return;
  texts.forEach((t) => {
    const clean = (t || '').trim();
    if (clean && !audioCache.has(clean) && !inflightRequests.has(clean)) {
      void fetchTtsAudioUrl(clean);
    }
  });
}

function pickBestBrowserHindiVoice(synth: SpeechSynthesis): SpeechSynthesisVoice | null {
  const voices = synth.getVoices();
  if (!voices.length) return null;
  return (
    voices.find((v) => v.name.includes('Swara')) ||
    voices.find((v) => v.name.includes('Google हिन्दी')) ||
    voices.find((v) => v.name.includes('Hemant')) ||
    voices.find((v) => v.name.toLowerCase().includes('hindi')) ||
    voices.find((v) => v.lang === 'hi-IN') ||
    voices.find((v) => v.lang.startsWith('hi')) ||
    null
  );
}

function speakWithBrowserFallback(
  text: string,
  token: number,
  onStart?: () => void,
  onDone?: () => void
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onDone?.();
    return;
  }

  const synth = window.speechSynthesis;
  synth.cancel();

  const run = () => {
    if (token !== currentSpeakToken) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'hi-IN';
    utterance.rate = 0.9;
    utterance.pitch = 1.03;
    utterance.volume = 1.0;

    const voice = pickBestBrowserHindiVoice(synth);
    if (voice) utterance.voice = voice;

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      onDone?.();
    };

    utterance.onstart = () => onStart?.();
    utterance.onend = finish;
    utterance.onerror = finish;

    onStart?.();
    synth.speak(utterance);

    setTimeout(() => {
      if (!finished && !synth.speaking && !synth.pending) {
        finish();
      }
    }, 1000);
  };

  if (!synth.getVoices().length) {
    setTimeout(run, 200);
  } else {
    run();
  }
}

export function stopHindiSpeech(): void {
  currentSpeakToken += 1;
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {}
    activeAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export async function speakHindiNatural(
  text: string,
  callbacks?: {
    onStart?: () => void;
    onEnd?: () => void;
  }
): Promise<void> {
  const clean = (text || '').trim();
  if (!clean) {
    callbacks?.onEnd?.();
    return;
  }

  stopHindiSpeech();
  const token = currentSpeakToken;

  callbacks?.onStart?.();

  const audioUrl = await fetchTtsAudioUrl(clean);
  if (token !== currentSpeakToken) return;

  if (audioUrl) {
    try {
      const audio = new Audio(audioUrl);
      activeAudio = audio;
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        if (activeAudio === audio) activeAudio = null;
        if (token === currentSpeakToken) {
          callbacks?.onEnd?.();
        }
      };
      audio.onended = finish;
      audio.onerror = () => {
        if (activeAudio === audio) activeAudio = null;
        speakWithBrowserFallback(clean, token, callbacks?.onStart, callbacks?.onEnd);
      };
      await audio.play();
      return;
    } catch {
      if (activeAudio) activeAudio = null;
      // Autoplay blocked or audio decode issue — fall back to browser TTS
    }
  }

  if (token !== currentSpeakToken) return;
  speakWithBrowserFallback(clean, token, callbacks?.onStart, callbacks?.onEnd);
}
