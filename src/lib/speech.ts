import { authFetch } from './firebase.ts';
import type { LanguageCode } from '../types/app.ts';

export interface SpeakResult {
  ok: boolean;
  source: 'gemini-tts' | 'browser-voice' | 'none';
  errorMessage?: string;
}

let activeAudio: HTMLAudioElement | null = null;

export function stopAllSpeech(): void {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.src = '';
    } catch {
      // ignore cleanup error
    }
    activeAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore cleanup error
    }
  }
}

/**
 * Plays natural Telugu (te-IN) or English (en-IN) speech.
 * 1. Prefers server-side Gemini TTS (natural Telugu WAV audio, works even when device lacks a Telugu OS voice pack).
 * 2. Falls back to browser SpeechSynthesis ONLY if a matching language voice exists (never reads Telugu with an English voice).
 */
export async function playNaturalSpeech(params: {
  text: string;
  language: LanguageCode;
  isAuthenticated: boolean;
  onStart?: () => void;
  onEnd?: () => void;
}): Promise<SpeakResult> {
  stopAllSpeech();
  const cleanText = params.text.trim();
  if (!cleanText) {
    return {
      ok: false,
      source: 'none',
      errorMessage:
        params.language === 'te' ? 'చదవడానికి సమాధానం అందుబాటులో లేదు.' : 'No text available to read aloud.',
    };
  }

  // 1. Try server-side Gemini TTS for natural Telugu / English voice
  if (params.isAuthenticated) {
    try {
      const res = await authFetch('/api/voice/tts', {
        method: 'POST',
        body: JSON.stringify({ text: cleanText.slice(0, 3500), language: params.language }),
      });
      if (res.ok) {
        const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
        if (data.audioBase64) {
          const mime = data.mimeType || 'audio/wav';
          const audio = new Audio(`data:${mime};base64,${data.audioBase64}`);
          activeAudio = audio;

          await new Promise<void>((resolve, reject) => {
            audio.onplay = () => params.onStart?.();
            audio.onended = () => {
              if (activeAudio === audio) activeAudio = null;
              params.onEnd?.();
              resolve();
            };
            audio.onerror = () => {
              if (activeAudio === audio) activeAudio = null;
              reject(new Error('Audio playback failed.'));
            };
            void audio.play().catch(reject);
          });
          return { ok: true, source: 'gemini-tts' };
        }
      }
    } catch {
      // Fall through cleanly to native matching browser voice check
    }
  }

  // 2. Native browser SpeechSynthesis fallback — ONLY when matching language voice exists
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const voices = window.speechSynthesis.getVoices();
    const targetPrefix = params.language === 'te' ? 'te' : 'en';
    const matchingVoice = voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix));

    if (matchingVoice) {
      await new Promise<void>((resolve) => {
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.lang = params.language === 'te' ? 'te-IN' : 'en-IN';
        utterance.voice = matchingVoice;
        utterance.onstart = () => params.onStart?.();
        utterance.onend = () => {
          params.onEnd?.();
          resolve();
        };
        utterance.onerror = () => {
          params.onEnd?.();
          resolve();
        };
        window.speechSynthesis.speak(utterance);
      });
      return { ok: true, source: 'browser-voice' };
    }
  }

  params.onEnd?.();
  return {
    ok: false,
    source: 'none',
    errorMessage:
      params.language === 'te'
        ? 'ఈ డివైజ్‌లో తెలుగు వాయిస్ అందుబాటులో లేదు మరియు సర్వర్ వాయిస్ ప్లేబ్యాక్ ఇప్పుడు రాలేదు. దయచేసి కింద ఉన్న పూర్తి తెలుగు సమాధానాన్ని చదవండి లేదా కాసేపు తర్వాత మళ్ళీ ప్రయత్నించండి.'
        : 'Voice playback is currently unavailable on this device. Please read the full answer below or try again shortly.',
  };
}
