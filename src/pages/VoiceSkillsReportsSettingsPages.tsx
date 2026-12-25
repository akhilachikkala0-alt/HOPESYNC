import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Activity,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Info,
  Loader2,
  Mic,
  MicOff,
  Printer,
  RefreshCw,
  Send,
  ShieldCheck,
  Square,
  Upload,
  Volume2,
} from 'lucide-react';
import { GuidanceFeedbackCard } from '../components/GuidanceFeedbackCard.tsx';
import { authFetch } from '../lib/firebase.ts';
import { localizeSkill } from '../lib/catalogTe.ts';
import {
  formatINR,
  localizeCategory,
  localizeDistrict,
  localizeFinancialCategory,
  UI_TEXT,
} from '../lib/i18n.ts';
import { playNaturalSpeech, stopAllSpeech } from '../lib/speech.ts';
import type {
  AppUser,
  BusinessProfile,
  EntrepreneurSkill,
  FinancialRecord,
  FinancialSummary,
  ImprovementPlanItem,
  LanguageCode,
} from '../types/app.ts';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string; message?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface VoiceAssistantPageProps {
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  user: AppUser | null;
  onUpdateVoiceConsent: (granted: boolean) => Promise<void>;
  isAuthenticated?: boolean;
}

type CaptureMode = 'live' | 'record';

function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported?.(type)) {
      return type;
    }
  }
  return '';
}

function describeMicError(err: unknown, isTe = false): string {
  const domErr = err as { name?: string; message?: string } | undefined;
  const name = domErr?.name ?? '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return isTe
      ? 'బ్రౌజర్ మైక్రోఫోన్ అనుమతిని ఆపివేసింది. అడ్రస్ బార్‌లోని లాక్/సెట్టింగ్స్ ఐకాన్ నొక్కి మైక్రోఫోన్ అనుమతి ఇవ్వండి లేదా ఈ యాప్‌ను కొత్త ట్యాబ్‌లో తెరవండి.'
      : 'Microphone access was blocked by the browser or embedded preview frame. Allow microphone permission in the address bar (lock/site settings), or open the app in its own browser tab.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return isTe
      ? 'ఈ పరికరంలో మైక్రోఫోన్ కనిపించలేదు. హెడ్‌సెట్ లేదా USB మైక్ కలపండి, లేదా ఆడియో అప్‌లోడ్ చేసి/టైప్ చేసి ప్రశ్న అడగండి.'
      : 'No microphone was detected on this device (0 usable audio inputs). Connect a headset or USB microphone, enable your mic in Windows/macOS Sound Settings, or use Upload Audio / manual typing below.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return isTe
      ? 'మైక్రోఫోన్ మరో యాప్‌లో వాడుతున్నారు. ఆ యాప్‌లను మూసేసి మళ్ళీ ప్రయత్నించండి.'
      : 'Your microphone is busy in another app or tab. Close other voice/video apps and try again.';
  }
  if (name === 'SecurityError') {
    return isTe
      ? 'మైక్రోఫోన్ వాడటానికి సురక్షిత HTTPS కనెక్షన్ అవసరం.'
      : 'Microphone capture requires a secure HTTPS context or localhost.';
  }
  if (isTe) {
    return 'మైక్రోఫోన్ పని చేయలేదు. బ్రౌజర్ అనుమతులను చూడండి లేదా కింద మీ ప్రశ్నను టైప్ చేయండి.';
  }
  return domErr?.message
    ? `Microphone error (${name || 'capture'}): ${domErr.message}`
    : 'Unable to access the microphone. Check browser permissions or type your question manually below.';
}

type PermissionReadout = 'granted' | 'prompt' | 'denied' | 'unavailable';

async function safeParseJsonResponse<T>(
  res: Response,
): Promise<{ data: T | null; rawText: string }> {
  const rawText = await res.text();
  if (!rawText.trim()) {
    return { data: null, rawText: '' };
  }
  try {
    return { data: JSON.parse(rawText) as T, rawText };
  } catch {
    return { data: null, rawText };
  }
}

export function VoiceAssistantPage({
  language,
  onLanguageChange,
  user,
  onUpdateVoiceConsent,
  isAuthenticated = false,
}: VoiceAssistantPageProps) {
  const [voiceLang, setVoiceLang] = useState<'en' | 'te'>(language);
  const isTe = voiceLang === 'te';
  const [transcript, setTranscript] = useState('');
  const [listening, setListening] = useState(false);
  const [startingMic, setStartingMic] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [lastDiagCode, setLastDiagCode] = useState<string | null>(null);
  const [permissionState, setPermissionState] = useState<PermissionReadout>('unavailable');
  const [audioInputCount, setAudioInputCount] = useState<number | null>(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [micTestResult, setMicTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [testingMic, setTestingMic] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reply, setReply] = useState<{ spokenReply: string; keyPoints: string[] } | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speaking, setSpeaking] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const finalTextRef = useRef('');

  const SpeechRecognitionCtor =
    typeof window !== 'undefined'
      ? ((window as unknown as Record<string, unknown>).SpeechRecognition ||
          (window as unknown as Record<string, unknown>).webkitSpeechRecognition)
      : undefined;

  const sttSupported = Boolean(SpeechRecognitionCtor);
  const recorderSupported =
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia);
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const isSecureCtx = typeof window !== 'undefined' ? window.isSecureContext : false;
  const isEmbeddedFrame =
    typeof window !== 'undefined' ? window.self !== window.top : false;
  const preferredMimeType = pickSupportedAudioMimeType();

  const [captureMode, setCaptureMode] = useState<CaptureMode>(() =>
    sttSupported ? 'live' : 'record',
  );

  useEffect(() => {
    setVoiceLang(language);
  }, [language]);

  const refreshAudioInputs = async (): Promise<number | null> => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      setAudioInputCount(null);
      return null;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const count = devices.filter((d) => d.kind === 'audioinput').length;
      setAudioInputCount(count);
      return count;
    } catch {
      setAudioInputCount(null);
      return null;
    }
  };

  const refreshPermissionState = async () => {
    await refreshAudioInputs();
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
      setPermissionState('unavailable');
      return;
    }
    try {
      const status = await navigator.permissions.query({
        name: 'microphone' as PermissionName,
      });
      setPermissionState(status.state as PermissionReadout);
      status.onchange = () => {
        setPermissionState(status.state as PermissionReadout);
      };
    } catch {
      setPermissionState('unavailable');
    }
  };

  useEffect(() => {
    void refreshPermissionState();
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    const handleDeviceChange = () => {
      void refreshAudioInputs();
    };
    md?.addEventListener?.('devicechange', handleDeviceChange);
    return () => {
      md?.removeEventListener?.('devicechange', handleDeviceChange);
    };
  }, []);

  useEffect(() => {
    if (!ttsSupported) return;
    const loadVoices = () => {
      setVoices(window.speechSynthesis.getVoices());
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [ttsSupported]);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const releaseMediaStream = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearTimer();
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore teardown stop error
      }
      recognitionRef.current = null;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore teardown stop error
        }
      }
      releaseMediaStream();
      stopAllSpeech();
    };
  }, []);

  const matchingVoice = voices.find((v) =>
    voiceLang === 'te' ? v.lang.toLowerCase().startsWith('te') : v.lang.toLowerCase().startsWith('en'),
  );

  const recordConsentInBackground = () => {
    if (isAuthenticated && !user?.voiceConsentGranted) {
      onUpdateVoiceConsent(true).catch(() => {
        // Non-blocking: consent sync must never prevent microphone startup
      });
    }
  };

  const startLiveSpeech = () => {
    if (!SpeechRecognitionCtor) {
      setCaptureMode('record');
      setLastDiagCode('speech-recognition-unsupported');
      setMicError(
        isTe
          ? 'ఈ బ్రౌజర్‌లో నేరుగా మాట్లాడే సదుపాయం లేదు. రికార్డ్ ఆడియో మోడ్‌కు మార్చాము.'
          : 'Live browser speech recognition is unavailable in this browser. Switched to Record Audio mode.',
      );
      return;
    }

    try {
      if (recognitionRef.current) {
        const oldRec = recognitionRef.current;
        recognitionRef.current = null;
        try {
          oldRec.stop();
        } catch {
          // ignore
        }
      }

      const Ctor = SpeechRecognitionCtor as new () => SpeechRecognitionInstance;
      const rec = new Ctor();
      rec.lang = isTe ? 'te-IN' : 'en-IN';
      rec.interimResults = true;
      rec.continuous = false;
      finalTextRef.current = transcript.trim();

      rec.onstart = () => {
        if (recognitionRef.current !== rec) return;
        setStartingMic(false);
        setListening(true);
        setMicNotice(
          isTe
            ? 'తెలుగులో వింటున్నాము... దయచేసి స్పష్టంగా మాట్లాడండి.'
            : 'Listening in English (en-IN)... Speak clearly now.',
        );
        clearTimer();
        setRecordingSeconds(0);
        timerRef.current = window.setInterval(() => {
          setRecordingSeconds((s) => s + 1);
        }, 1000);
        void refreshPermissionState();
      };

      rec.onaudiostart = () => {
        if (recognitionRef.current !== rec) return;
      };

      rec.onresult = (event) => {
        if (recognitionRef.current !== rec) return;
        let sessionText = '';
        for (let i = 0; i < event.results.length; i++) {
          sessionText += event.results[i][0].transcript + ' ';
        }
        const combined = [finalTextRef.current, sessionText.trim()].filter(Boolean).join(' ');
        setTranscript(combined);
      };

      rec.onerror = (event) => {
        if (recognitionRef.current !== rec) return;
        recognitionRef.current = null;
        setStartingMic(false);
        setListening(false);
        clearTimer();
        void refreshPermissionState();

        if (event.error === 'aborted') {
          setLastDiagCode('aborted');
          return;
        }

        setLastDiagCode(event.error);

        if (event.error === 'no-speech') {
          setMicNotice(
            isTe
              ? 'మీ మాట వినిపించలేదు. మైక్ దగ్గరగా మాట్లాడి మళ్ళీ ప్రయత్నించండి.'
              : 'No speech was detected. Please speak closer to your microphone and try again.',
          );
          return;
        }

        if (event.error === 'not-allowed') {
          void refreshAudioInputs().then((count) => {
            if (count === 0) {
              setLastDiagCode('no-audio-input');
              setMicError(
                isTe
                  ? 'ఈ పరికరంలో మైక్రోఫోన్ కనిపించలేదు. హెడ్‌సెట్ కలపండి లేదా ఆడియో అప్‌లోడ్ చేసి/టైప్ చేసి అడగండి.'
                  : 'No microphone was detected on this device (0 audio inputs). Connect a headset or enable a microphone in your system Sound Settings, or use Upload Audio / manual typing below.',
              );
            } else {
              setMicError(
                isTe
                  ? 'మైక్రోఫోన్ అనుమతి ఆపివేయబడింది. బ్రౌజర్ సెట్టింగ్స్‌లో మైక్రోఫోన్ అనుమతి ఇవ్వండి లేదా ఆడియో అప్‌లోడ్ చేసి/టైప్ చేసి అడగండి.'
                  : isEmbeddedFrame
                    ? 'Microphone permission was blocked ("not-allowed") inside the embedded preview frame. Allow microphone access in your browser site settings, or open this app in its own browser tab, or use Upload Audio / manual typing.'
                    : 'Microphone permission was denied ("not-allowed"). Click the lock/settings icon in your browser address bar, set Microphone to Allow, reload, and try again.',
              );
            }
            setShowDiagnostics(true);
          });
          return;
        }

        if (
          event.error === 'service-not-allowed' ||
          event.error === 'network' ||
          event.error === 'audio-capture'
        ) {
          if (recorderSupported && isAuthenticated) {
            setCaptureMode('record');
            setMicError(
              isTe
                ? 'నేరుగా మాట్లాడే సర్వీస్ ఇప్పుడు పని చేయలేదు. రికార్డ్ ఆడియో మోడ్‌కు మార్చాము — రికార్డ్ బటన్ నొక్కి మాట్లాడండి.'
                : `Browser live speech service returned "${event.error}". Switched to Record Audio mode — click Start Recording, or use Upload Audio / manual typing.`,
            );
          } else {
            setMicError(
              isTe
                ? 'నేరుగా మాట్లాడే సర్వీస్ పని చేయలేదు. దయచేసి ఆడియో అప్‌లోడ్ చేయండి లేదా టైప్ చేసి అడగండి.'
                : `Browser live speech service returned "${event.error}". ${
                    isAuthenticated
                      ? 'Use Upload Audio or type your question below.'
                      : 'Sign in with Google to use AI audio transcription, or type your question below.'
                  }`,
            );
          }
          setShowDiagnostics(true);
          return;
        }

        setMicError(
          isTe
            ? 'మాటను వినడంలో సమస్య వచ్చింది. రికార్డ్ ఆడియో, ఆడియో అప్‌లోడ్ లేదా టైప్ చేయడం ప్రయత్నించండి.'
            : `Speech recognition notice (${event.error}). Try Record Audio, Upload Audio, or type your question manually below.`,
        );
        setShowDiagnostics(true);
      };

      rec.onend = () => {
        if (recognitionRef.current !== rec) return;
        recognitionRef.current = null;
        setStartingMic(false);
        setListening(false);
        clearTimer();
      };

      recognitionRef.current = rec;
      setStartingMic(true);
      setLastDiagCode(null);
      setMicNotice(isTe ? 'బ్రౌజర్ మైక్రోఫోన్ అనుమతి కోసం వేచి చూస్తున్నాము...' : 'Waiting for browser microphone access...');

      rec.start();
      recordConsentInBackground();
    } catch (err) {
      recognitionRef.current = null;
      setStartingMic(false);
      setListening(false);
      clearTimer();
      const errName = (err as { name?: string })?.name || 'start-failed';
      setLastDiagCode(errName);
      setMicError(describeMicError(err, isTe));
      setShowDiagnostics(true);
    }
  };

  const transcribeRecordedBlob = async (blob: Blob, mimeType: string) => {
    if (!isAuthenticated) {
      setLastDiagCode('auth-required');
      setMicError(
        isTe
          ? 'రికార్డ్ చేసిన ఆడియోను AI తో టెక్స్ట్‌గా మార్చడానికి దయచేసి Google తో లాగిన్ అవ్వండి.'
          : 'Please sign in with Google to transcribe recorded audio with AI.',
      );
      return;
    }
    if (blob.size < 400) {
      setLastDiagCode(`clip-too-small:${blob.size}b`);
      setMicError(
        isTe
          ? 'రికార్డింగ్ చాలా చిన్నగా లేదా నిశ్శబ్దంగా ఉంది. మాట్లాడేటప్పుడు 1–2 సెకన్లు ఆపకుండా మాట్లాడండి.'
          : 'Recording was too short or silent. Hold on for 1–2 seconds while speaking.',
      );
      return;
    }

    setTranscribing(true);
    setMicNotice(isTe ? 'మీ ఆడియోను టెక్స్ట్‌గా మారుస్తున్నాము...' : 'Transcribing your audio...');
    console.info(
      `[VoiceAssistant] Sending audio clip (${blob.size} bytes, ${mimeType || blob.type || 'audio/webm'}, lang=${voiceLang})`,
    );
    try {
      const base64Audio = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = typeof reader.result === 'string' ? reader.result : '';
          const commaIdx = result.indexOf(',');
          resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
        };
        reader.onerror = () =>
          reject(
            new Error(
              isTe
                ? 'రికార్డ్ చేసిన ఆడియోను చదవలేకపోయాము.'
                : 'Could not read recorded audio data.',
            ),
          );
        reader.readAsDataURL(blob);
      });

      const res = await authFetch('/api/voice/transcribe', {
        method: 'POST',
        body: JSON.stringify({
          audioBase64: base64Audio,
          mimeType: mimeType || blob.type || 'audio/webm',
          language: voiceLang,
        }),
      });
      const { data } = await safeParseJsonResponse<{ transcript?: string; error?: string }>(res);
      if (!res.ok) {
        setLastDiagCode(`transcribe-http-${res.status}`);
        throw new Error(
          data?.error ||
            (res.status === 413
              ? isTe
                ? 'రికార్డింగ్ ఫైల్ చాలా పెద్దదిగా ఉంది. దయచేసి 60 సెకన్లలోపు రికార్డ్ చేయండి.'
                : 'Recording was too large. Please keep recordings under 60 seconds.'
              : isTe
                ? `ఆడియోను టెక్స్ట్‌గా మార్చడంలో సమస్య వచ్చింది (HTTP ${res.status}).`
                : `Audio transcription failed (HTTP ${res.status}).`),
        );
      }

      if (data?.transcript) {
        setLastDiagCode('transcribe-ok');
        setTranscript((prev) => [prev.trim(), data.transcript!.trim()].filter(Boolean).join(' '));
        setMicNotice(
          isTe
            ? 'మీ మాట టెక్స్ట్‌గా సిద్ధమైంది. పంపించే ముందు కింద ఒకసారి చూసుకోండి.'
            : 'Transcription ready. Review the text below before submitting.',
        );
      } else {
        setLastDiagCode('transcribe-empty');
        setMicNotice(
          isTe
            ? 'రికార్డింగ్‌లో స్పష్టమైన మాటలు వినిపించలేదు. దయచేసి మళ్ళీ మాట్లాడండి.'
            : 'No clear speech detected in the recording. Please try speaking again.',
        );
      }
    } catch (err) {
      console.error('[VoiceAssistant] Transcription failed:', err);
      setMicError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'రికార్డింగ్‌ను టెక్స్ట్‌గా మార్చలేకపోయాము.'
            : 'Failed to transcribe recording.',
      );
    } finally {
      setTranscribing(false);
    }
  };

  const startRecordingClip = async () => {
    if (!recorderSupported) {
      setLastDiagCode('mediarecorder-unsupported');
      setMicError(
        isTe
          ? 'ఈ బ్రౌజర్‌లో ఆడియో రికార్డింగ్ సదుపాయం లేదు. దయచేసి మీ ప్రశ్నను కింద టైప్ చేయండి.'
          : 'Audio recording is not supported in this browser. Please type your question manually below.',
      );
      return;
    }
    if (!isAuthenticated) {
      setLastDiagCode('auth-required');
      setMicError(
        isTe
          ? 'రికార్డ్ ఆడియో కోసం Google తో లాగిన్ అవ్వాలి. లేదా లైవ్ స్పీచ్ / టైపింగ్ వాడండి.'
          : 'Record Audio mode uses server-side AI transcription. Please sign in with Google first, or use Live Speech / manual typing.',
      );
      return;
    }

    setStartingMic(true);
    setLastDiagCode(null);
    setMicNotice(isTe ? 'మైక్రోఫోన్ అనుమతి అడుగుతున్నాము...' : 'Requesting microphone access...');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      void refreshPermissionState();

      const mimeType = pickSupportedAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      console.info(
        `[VoiceAssistant] MediaRecorder started (${recorder.mimeType || mimeType || 'default'})`,
      );

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onerror = (event) => {
        console.error('[VoiceAssistant] MediaRecorder error:', event);
        setStartingMic(false);
        setListening(false);
        clearTimer();
        releaseMediaStream();
        setLastDiagCode('mediarecorder-error');
        setMicError(
          isTe
            ? 'రికార్డింగ్ మధ్యలో ఆగిపోయింది. మైక్రోఫోన్ చూసుకొని మళ్ళీ ప్రయత్నించండి.'
            : 'Recording failed unexpectedly. Please check your microphone and try again.',
        );
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: finalMime });
        audioChunksRef.current = [];
        releaseMediaStream();
        setStartingMic(false);
        setListening(false);
        clearTimer();
        void transcribeRecordedBlob(blob, finalMime);
      };

      mediaRecorderRef.current = recorder;
      setStartingMic(false);
      setListening(true);
      setRecordingSeconds(0);
      setMicNotice(
        isTe
          ? 'రికార్డింగ్ జరుగుతోంది... స్పష్టంగా మాట్లాడి, ఆపై "రికార్డింగ్ ఆపండి" నొక్కండి.'
          : 'Recording... Speak clearly, then click Stop Recording.',
      );
      clearTimer();
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => {
          if (s >= 59) {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
              mediaRecorderRef.current.stop();
            }
            return 60;
          }
          return s + 1;
        });
      }, 1000);

      // Timeslice ensures data chunks arrive reliably across browsers even on short clips
      recorder.start(250);
      recordConsentInBackground();
    } catch (err) {
      releaseMediaStream();
      setStartingMic(false);
      setListening(false);
      clearTimer();
      const errName = (err as { name?: string })?.name || 'getUserMedia-failed';
      setLastDiagCode(errName);
      console.warn('[VoiceAssistant] Microphone capture unavailable:', errName);
      void refreshPermissionState();
      setMicError(describeMicError(err, isTe));
      setShowDiagnostics(true);
    }
  };

  const handleAudioFileUpload = (file: File | undefined) => {
    if (!file) return;
    setMicError(null);
    setMicNotice(null);
    if (!isAuthenticated) {
      setLastDiagCode('auth-required');
      setMicError(
        isTe
          ? 'అప్‌లోడ్ చేసిన ఆడియో ఫైల్‌ను టెక్స్ట్‌గా మార్చడానికి దయచేసి Google తో లాగిన్ అవ్వండి.'
          : 'Please sign in with Google to transcribe an uploaded audio file with AI.',
      );
      return;
    }
    if (file.size > 6_000_000) {
      setLastDiagCode('file-too-large');
      setMicError(
        isTe
          ? 'ఆడియో ఫైల్ చాలా పెద్దదిగా ఉంది (గరిష్టంగా 6 MB). దయచేసి సుమారు 60 సెకన్లలోపు ఆడియో అప్‌లోడ్ చేయండి.'
          : 'Audio file is too large (max 6 MB). Please upload a clip under ~60 seconds.',
      );
      return;
    }
    void transcribeRecordedBlob(file, file.type || 'audio/webm');
  };

  const runMicHardwareTest = async () => {
    setTestingMic(true);
    setMicTestResult(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicTestResult({
        ok: false,
        message: isTe
          ? 'ఈ బ్రౌజర్‌లో మైక్రోఫోన్ యాక్సెస్ సదుపాయం అందుబాటులో లేదు.'
          : 'navigator.mediaDevices.getUserMedia is not available in this browser context.',
      });
      setLastDiagCode('getUserMedia-unavailable');
      setTestingMic(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const track = stream.getAudioTracks()[0];
      const label = track?.label || (isTe ? 'సాధారణ మైక్రోఫోన్' : 'Default microphone');
      const state = track?.readyState || 'unknown';
      stream.getTracks().forEach((t) => t.stop());
      await refreshPermissionState();
      setLastDiagCode('mic-test-ok');
      setMicTestResult({
        ok: true,
        message: isTe
          ? `మైక్రోఫోన్ బాగా పనిచేస్తోంది: "${label}" (${state}).`
          : `Microphone accessible: "${label}" (state: ${state}).`,
      });
      console.info(`[VoiceAssistant] Mic test passed: ${label} (${state})`);
    } catch (err) {
      const errName = (err as { name?: string })?.name || 'test-failed';
      setLastDiagCode(errName);
      await refreshPermissionState();
      setMicTestResult({
        ok: false,
        message: describeMicError(err, isTe),
      });
      console.warn('[VoiceAssistant] Mic test unavailable:', errName);
    } finally {
      setTestingMic(false);
    }
  };

  const startListening = () => {
    setMicError(null);
    setMicNotice(null);
    if (captureMode === 'record') {
      void startRecordingClip();
    } else {
      startLiveSpeech();
    }
  };

  const stopListening = () => {
    clearTimer();
    setStartingMic(false);
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      return; // onstop handles state cleanup and transcription
    }
    releaseMediaStream();
    setListening(false);
  };

  const speakText = async (text: string, targetLang: 'en' | 'te' = voiceLang) => {
    setMicError(null);
    const outcome = await playNaturalSpeech({
      text,
      language: targetLang,
      isAuthenticated,
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
    if (!outcome.ok && outcome.errorMessage) {
      setSpeaking(false);
      setMicError(outcome.errorMessage);
    }
  };

  const stopSpeaking = () => {
    stopAllSpeech();
    setSpeaking(false);
  };

  const submitInFlightRef = useRef(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitInFlightRef.current) return;
    if (transcript.trim().length < 2) return;
    if (!isAuthenticated) {
      setMicError(
        isTe
          ? 'వ్యాపార సలహా పొందడానికి దయచేసి ముందుగా సైన్ ఇన్ చేయండి.'
          : 'Please sign in with Google to receive live AI business advice.',
      );
      return;
    }
    submitInFlightRef.current = true;
    setMicError(null);
    setSubmitting(true);
    try {
      const res = await authFetch('/api/voice/ask', {
        method: 'POST',
        body: JSON.stringify({ transcript: transcript.trim(), language: voiceLang }),
      });
      const { data } = await safeParseJsonResponse<{
        spokenReply?: string;
        keyPoints?: string[];
        error?: string;
      }>(res);
      if (!res.ok) {
        setLastDiagCode(`voice-ask-http-${res.status}`);
        throw new Error(
          data?.error ||
            (isTe
              ? `వాయిస్ సహాయకుడు స్పందించలేకపోయాడు (HTTP ${res.status}).`
              : `Voice assistant failed (HTTP ${res.status}).`),
        );
      }
      if (!data?.spokenReply) {
        throw new Error(
          isTe ? 'సమాధానం ఖాళీగా వచ్చింది. మళ్ళీ ప్రయత్నించండి.' : 'Unexpected empty reply from voice assistant.',
        );
      }
      setReply({ spokenReply: data.spokenReply, keyPoints: data.keyPoints ?? [] });
      const combinedSpeech = [data.spokenReply, ...(data.keyPoints ?? []).slice(0, 3)]
        .filter(Boolean)
        .join('. ');
      await speakText(combinedSpeech, voiceLang);
    } catch (err) {
      setMicError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'మీ ప్రశ్నకు సమాధానం ఇవ్వడంలో సమస్య వచ్చింది.'
            : 'Failed to process voice query.',
      );
    } finally {
      submitInFlightRef.current = false;
      setSubmitting(false);
    }
  };

  const formatDuration = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${mins}:${String(rem).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#14532D]">
            {isTe ? 'తెలుగు & ఇంగ్లీష్ AI వాయిస్ సహాయకుడు' : 'Telugu & English AI Voice Assistant'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isTe
              ? 'మీ వ్యాపార ప్రశ్నను మాట్లాడండి లేదా టైప్ చేయండి. వచ్చిన అక్షరాలను సరిచూసుకొని పంపండి, తర్వాత AI సమాధానాన్ని తెలుగు వాయిస్‌లో వినండి.'
              : 'Speak or type your business question, verify the recognized text before sending, and listen to AI guidance.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 shrink-0 self-start">
          <button
            type="button"
            onClick={() => {
              if (listening || startingMic) stopListening();
              stopSpeaking();
              setVoiceLang('en');
              onLanguageChange('en');
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
              voiceLang === 'en' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            English (en-IN)
          </button>
          <button
            type="button"
            onClick={() => {
              if (listening || startingMic) stopListening();
              stopSpeaking();
              setVoiceLang('te');
              onLanguageChange('te');
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
              voiceLang === 'te' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            తెలుగు (te-IN)
          </button>
        </div>
      </div>

      {/* Browser Compatibility & Privacy Notice */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs text-slate-600">
        <div className="flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
          <span>
            {isTe
              ? 'గోప్యతా గమనిక: మీ వాయిస్ రికార్డింగ్‌ను మేము సేవ్ చేయము. రికార్డ్ చేసిన ఆడియోను అక్షరాలుగా మార్చి వెంటనే తొలగిస్తాము.'
              : 'Privacy Notice: Raw microphone audio recordings are never saved to our database. In Record Audio mode, audio is transcribed in memory and discarded immediately after converting to text.'}
          </span>
        </div>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-[#14532D] mt-0.5 shrink-0" />
            <span>
              {isTe
                ? `వాయిస్ సపోర్ట్: నేరుగా మాట్లాడటం (${sttSupported ? 'ఉంది' : 'లేదు'}) · రికార్డ్ ఆడియో (${recorderSupported ? 'ఉంది' : 'లేదు'}) · సహజమైన తెలుగు వాయిస్ (${isAuthenticated ? 'అందుబాటులో ఉంది' : 'సైన్ ఇన్ చేస్తే అందుబాటులో ఉంటుంది'}).`
                : `Device Speech Support: Live Speech (${sttSupported ? 'Available' : 'Not supported'}) · Record Audio (${recorderSupported ? 'Available' : 'Not supported'}) · Natural Voice Playback for English (${isAuthenticated ? 'Server AI voice ready' : matchingVoice ? `${matchingVoice.name} (${matchingVoice.lang})` : 'Sign in for natural AI voice'}).`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowDiagnostics((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D] hover:text-[#14532D] shrink-0"
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{isTe ? 'మైక్రోఫోన్ తనిఖీ' : 'Microphone Diagnostics'}</span>
            {showDiagnostics ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {showDiagnostics && (
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-[11px]">
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500 font-medium">
                  {isTe ? 'సురక్షిత కనెక్షన్ (HTTPS)' : 'Secure Context (HTTPS)'}
                </div>
                <div className={`font-semibold mt-0.5 ${isSecureCtx ? 'text-emerald-700' : 'text-red-700'}`}>
                  {isSecureCtx
                    ? isTe
                      ? 'అవును'
                      : 'Yes'
                    : isTe
                      ? 'కాదు (మైక్ ఆగిపోయింది)'
                      : 'No (mic blocked)'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500 font-medium">
                  {isTe ? 'బ్రౌజర్ విండో రకం' : 'Browser Window Mode'}
                </div>
                <div className="font-semibold mt-0.5 text-slate-900">
                  {isEmbeddedFrame
                    ? isTe
                      ? 'యాప్ లోపల ప్రివ్యూ ఫ్రేమ్'
                      : 'Embedded preview iframe'
                    : isTe
                      ? 'ప్రత్యేక బ్రౌజర్ ట్యాబ్'
                      : 'Standalone browser tab'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500 font-medium">
                  {isTe ? 'మైక్రోఫోన్ అనుమతి స్థితి' : 'Mic Permission Status'}
                </div>
                <div
                  className={`font-semibold mt-0.5 ${isTe ? '' : 'capitalize'} ${
                    permissionState === 'granted'
                      ? 'text-emerald-700'
                      : permissionState === 'denied'
                        ? 'text-red-700'
                        : 'text-slate-900'
                  }`}
                >
                  {isTe
                    ? permissionState === 'granted'
                      ? 'అనుమతి ఉంది'
                      : permissionState === 'denied'
                        ? 'ఆపివేయబడింది'
                        : permissionState === 'prompt'
                          ? 'అనుమతి అడగాలి'
                          : 'తెలియదు'
                    : permissionState}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500 font-medium">
                  {isTe ? 'కనిపించిన మైక్రోఫోన్లు' : 'Detected Microphones'}
                </div>
                <div
                  className={`font-semibold mt-0.5 ${
                    audioInputCount === 0
                      ? 'text-red-700'
                      : audioInputCount && audioInputCount > 0
                        ? 'text-emerald-700'
                        : 'text-slate-900'
                  }`}
                >
                  {audioInputCount === null
                    ? isTe
                      ? 'అందుబాటులో లేదు'
                      : 'Unavailable'
                    : audioInputCount === 0
                      ? isTe
                        ? '0 కనిపించాయి (మైక్ కనెక్ట్ కాలేదు)'
                        : '0 found (no mic detected)'
                      : isTe
                        ? `${audioInputCount} మైక్ కనిపించింది`
                        : `${audioInputCount} input${audioInputCount > 1 ? 's' : ''} detected`}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500 font-medium">
                  {isTe ? 'రికార్డ్ ఫార్మాట్ (MIME)' : 'Record Format (MIME)'}
                </div>
                <div className="font-semibold mt-0.5 text-slate-900 truncate">
                  {preferredMimeType || (isTe ? 'బ్రౌజర్ డిఫాల్ట్' : 'Browser default')}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-slate-500 font-medium">
                  {isTe ? 'ఖాతా స్థితి' : 'Account Status'}
                </div>
                <div className="font-semibold mt-0.5 text-slate-900">
                  {isAuthenticated
                    ? isTe
                      ? 'లాగిన్ అయి ఉంది'
                      : 'Signed in'
                    : isTe
                      ? 'డెమో ప్రివ్యూ (AI ఆడియో కోసం లాగిన్ అవ్వండి)'
                      : 'Demo Preview (Sign in for AI audio)'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 sm:col-span-2 lg:col-span-3">
                <div className="text-slate-500 font-medium">
                  {isTe ? 'చివరి సమస్య / స్థితి కోడ్' : 'Last Error / Status Code'}
                </div>
                <div className="font-semibold mt-0.5 text-slate-900 font-mono-num">
                  {lastDiagCode ?? (isTe ? 'ఏ సమస్య నమోదు కాలేదు' : 'None recorded yet')}
                </div>
              </div>
            </div>

            {audioInputCount === 0 && (
              <p className="text-[11px] text-red-900 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {isTe ? (
                  <>
                    మీ బ్రౌజర్‌లో <strong>మైక్రోఫోన్లు ఏవీ కనిపించలేదు</strong>. హెడ్‌సెట్ లేదా USB మైక్ కలపండి,
                    కంప్యూటర్ సౌండ్ సెట్టింగ్స్‌లో మైక్ ఆన్ చేసి <strong>మళ్ళీ తనిఖీ చేయండి</strong> నొక్కండి —
                    లేదా ఫోన్‌లో రికార్డ్ చేసిన వాయిస్‌ని <strong>ఆడియో అప్‌లోడ్</strong> ద్వారా పంపండి.
                  </>
                ) : (
                  <>
                    Your browser reports <strong>0 connected microphones</strong>. Connect a headset or
                    USB mic and check Windows/macOS Sound Settings (Input device), then click{' '}
                    <strong>Refresh Check</strong> — or use <strong>Upload Audio</strong> to transcribe
                    a voice clip recorded on your phone.
                  </>
                )}
              </p>
            )}

            {isEmbeddedFrame && (
              <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                {isTe
                  ? 'మీరు ఈ యాప్‌ను ప్రివ్యూ ఫ్రేమ్ లోపల చూస్తున్నారు. మైక్రోఫోన్ పని చేయకపోతే, ఈ యాప్‌ను కొత్త బ్రౌజర్ ట్యాబ్‌లో తెరిచి మైక్ అనుమతి ఇవ్వండి.'
                  : 'You are viewing this app inside an embedded preview frame. If Live Speech or Test Microphone returns "not-allowed", open the app URL in a dedicated browser tab and allow microphone access for that site.'}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={testingMic || listening || startingMic}
                onClick={runMicHardwareTest}
                className="px-3 py-1.5 rounded-md bg-slate-900 hover:bg-[#0F3F22] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Mic className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {testingMic
                    ? isTe
                      ? 'మైక్రోఫోన్ పరీక్షిస్తున్నాము...'
                      : 'Testing Microphone...'
                    : isTe
                      ? 'మైక్రోఫోన్ పరీక్షించండి'
                      : 'Test Microphone Access'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void refreshPermissionState()}
                className="px-3 py-1.5 rounded-md border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isTe ? 'మళ్ళీ తనిఖీ చేయండి' : 'Refresh Check'}</span>
              </button>
            </div>

            {micTestResult && (
              <div
                className={`p-2.5 rounded-lg border text-xs ${
                  micTestResult.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                {micTestResult.message}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Microphone & Transcript Review Box */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {!listening && !startingMic ? (
              <button
                type="button"
                disabled={transcribing}
                onClick={startListening}
                className="px-5 py-3 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Mic className="w-4 h-4 text-emerald-400" />
                <span>
                  {transcribing
                    ? isTe
                      ? 'మాటను రాస్తున్నాము...'
                      : 'Transcribing...'
                    : captureMode === 'record'
                      ? isTe
                        ? 'రికార్డింగ్ ప్రారంభించండి'
                        : 'Start Recording'
                      : isTe
                        ? 'తెలుగులో మాట్లాడండి'
                        : 'Start Voice Input'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopListening}
                className="px-5 py-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
              >
                <MicOff className="w-4 h-4" />
                <span>
                  {startingMic
                    ? isTe
                      ? 'రద్దు చేయండి'
                      : 'Cancel'
                    : captureMode === 'record'
                      ? isTe
                        ? 'రికార్డింగ్ ఆపండి'
                        : 'Stop Recording'
                      : isTe
                        ? 'వినడం ఆపండి'
                        : 'Stop Listening'}{' '}
                  {listening && (
                    <>
                      (<span className="font-mono-num">{formatDuration(recordingSeconds)}</span>)
                    </>
                  )}
                </span>
              </button>
            )}

            <span className="text-xs text-slate-500">
              {startingMic
                ? isTe
                  ? 'మైక్రోఫోన్ మొదలవుతోంది...'
                  : 'Starting microphone...'
                : listening
                  ? captureMode === 'record'
                    ? isTe
                      ? 'ఆడియో రికార్డ్ అవుతోంది (గరిష్టంగా 60 సెకన్లు)...'
                      : 'Recording audio clip (max 60s)...'
                    : isTe
                      ? 'తెలుగులో వింటున్నాము...'
                      : 'Listening in English (en-IN)...'
                  : isTe
                    ? 'పంపే ముందు కింద ఉన్న అక్షరాలను సరిచూసుకోండి.'
                    : 'Review or edit the recognized text below before submitting.'}
            </span>
          </div>

          <div
            className="flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200 shrink-0"
            role="group"
            aria-label={isTe ? 'వాయిస్ ఎంపిక' : 'Voice capture mode'}
          >
            <button
              type="button"
              disabled={listening || startingMic || transcribing}
              onClick={() => {
                setCaptureMode('live');
                setMicError(null);
                setMicNotice(null);
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                captureMode === 'live'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {isTe ? 'నేరుగా మాట్లాడండి' : 'Live Speech'}
            </button>
            <button
              type="button"
              disabled={listening || startingMic || transcribing}
              onClick={() => {
                setCaptureMode('record');
                setMicError(null);
                setMicNotice(null);
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                captureMode === 'record'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {isTe ? 'ఆడియో రికార్డ్' : 'Record Audio'}
            </button>
            <button
              type="button"
              disabled={listening || startingMic || transcribing}
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
              title={
                isTe
                  ? 'వాయిస్ రికార్డింగ్ ఫైల్ అప్‌లోడ్ చేయండి'
                  : 'Upload a voice recording (.mp3, .wav, .m4a, .ogg, .webm)'
              }
            >
              <Upload className="w-3 h-3" />
              <span>{isTe ? 'ఆడియో అప్‌లోడ్' : 'Upload Audio'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                handleAudioFileUpload(file);
              }}
            />
          </div>
        </div>

        {micNotice && !micError && (
          <div className="p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#14532D]">
            {micNotice}
          </div>
        )}

        {micError && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
            {micError}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            {isTe ? 'మీ మాట / టైప్ చేసిన ప్రశ్న' : 'Recognized Text / Manual Question Input'}
          </label>
          <textarea
            rows={3}
            required
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder={
              isTe
                ? 'ఉదాహరణ: నా టైలరింగ్ దుకాణానికి కస్టమర్లను ఎలా పెంచుకోవాలి?'
                : 'Example: How can I reduce waste expenses and increase steady sales in my village shop?'
            }
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting || transcribing || transcript.trim().length < 2}
            className="px-5 py-2.5 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>
              {submitting
                ? isTe
                  ? 'సమాధానం తయారవుతోంది...'
                  : 'Generating Reply...'
                : isTe
                  ? 'ప్రశ్న పంపండి'
                  : 'Submit Question'}
            </span>
          </button>
        </div>
      </form>

      {/* AI Voice Response + Playback */}
      {reply && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900">
              {isTe ? 'AI తెలుగు సలహా' : 'Spoken Advisory Response'}
            </h2>
            <div className="flex items-center gap-2">
              {!speaking ? (
                <button
                  type="button"
                  onClick={() =>
                    void speakText(
                      [reply.spokenReply, ...(reply.keyPoints ?? []).slice(0, 3)]
                        .filter(Boolean)
                        .join('. '),
                      voiceLang,
                    )
                  }
                  className="px-3.5 py-1.5 rounded-lg border border-[#14532D] bg-[#F0FDF4] hover:bg-[#DCFCE7] text-[#14532D] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{isTe ? 'వినండి' : 'Listen'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopSpeaking}
                  className="px-3.5 py-1.5 rounded-lg border border-red-300 bg-red-50 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Square className="w-3 h-3" />
                  <span>{isTe ? 'ఆడియో ఆపండి' : 'Stop Audio'}</span>
                </button>
              )}
            </div>
          </div>

          <p className="text-sm text-slate-800 leading-relaxed bg-slate-50 p-4 rounded-lg border border-slate-200 whitespace-pre-line">
            {reply.spokenReply}
          </p>

          <div>
            <p className="text-xs font-semibold text-slate-700 mb-2">
              {isTe ? 'ముఖ్యమైన సూచనలు:' : 'Key Action Points:'}
            </p>
            <ul className="space-y-1.5 text-sm text-slate-700">
              {reply.keyPoints.map((pt, i) => (
                <li key={i} className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          <GuidanceFeedbackCard
            language={language}
            moduleType="voice"
            guidanceSummary={reply.spokenReply.slice(0, 180)}
            recommendationId={(reply as { recommendationId?: number | null }).recommendationId ?? null}
          />
        </div>
      )}
    </div>
  );
}

interface SkillsPageProps {
  language: LanguageCode;
  skills: EntrepreneurSkill[];
  onRefreshSkills: () => Promise<void>;
}

export function SkillsPage({ language, skills, onRefreshSkills }: SkillsPageProps) {
  const [selectedKey, setSelectedKey] = useState<string>(skills[0]?.skillKey ?? 'leadership');
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [quizChecked, setQuizChecked] = useState(false);
  const [scenarioInput, setScenarioInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    encouragement: string;
    practicalTips: string[];
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const rawActiveSkill = skills.find((s) => s.skillKey === selectedKey) ?? skills[0];
  const activeSkill = rawActiveSkill ? localizeSkill(rawActiveSkill, language) : undefined;
  const totalChallengesDone = skills.reduce(
    (sum, s) => sum + (s.userProgress?.completedChallenges ?? 0),
    0,
  );
  const practicedSkillsCount = skills.filter(
    (s) => (s.userProgress?.completedChallenges ?? 0) > 0 || (s.userProgress?.quizScore ?? 0) > 0,
  ).length;

  const isTe = language === 'te';
  const inFlightRef = useRef(false);

  const handleCompleteChallenge = async () => {
    if (!activeSkill || inFlightRef.current) return;
    inFlightRef.current = true;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/skills/practice', {
        method: 'POST',
        body: JSON.stringify({
          skillKey: activeSkill.skillKey,
          completedChallenge: true,
          quizScore: quizChecked && selectedOption === 0 ? 100 : activeSkill.userProgress.quizScore,
          language,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(
          data?.error || (isTe ? 'ప్రగతిని సేవ్ చేయలేకపోయాము.' : 'Failed to save progress.'),
        );
      }
      await onRefreshSkills();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isTe
            ? 'ప్రగతిని సేవ్ చేయలేకపోయాము.'
            : 'Failed to save progress.',
      );
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  const handleScenarioSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeSkill || inFlightRef.current || scenarioInput.trim().length < 5) return;
    inFlightRef.current = true;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/skills/practice', {
        method: 'POST',
        body: JSON.stringify({
          skillKey: activeSkill.skillKey,
          skillTitle: activeSkill.title,
          scenarioPrompt: activeSkill.scenarioPrompt,
          scenarioResponse: scenarioInput.trim(),
          quizScore: quizChecked && selectedOption === 0 ? 100 : activeSkill.userProgress.quizScore,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error ||
            (isTe ? 'సలహా తయారు చేయలేకపోయాము.' : 'Could not generate feedback.'),
        );
      }
      setFeedback(data.feedback);
      await onRefreshSkills();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isTe
            ? 'సలహా పొందడంలో సమస్య వచ్చింది.'
            : 'Failed to get coaching feedback.',
      );
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  if (!activeSkill) {
    return (
      <div className="text-sm text-slate-600">
        {isTe ? 'వ్యాపార నైపుణ్యాలు లోడ్ అవుతున్నాయి...' : 'Loading entrepreneurial skills...'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#14532D]">
            {isTe
              ? 'వ్యాపార నైపుణ్య అభివృద్ధి సహాయకుడు'
              : 'Smart Entrepreneur Development Assistant'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isTe
              ? '11 ముఖ్యమైన వ్యాపార నైపుణ్యాలపై రోజువారీ పనులు, సులభమైన ప్రశ్నలు మరియు AI మార్గదర్శనం.'
              : 'Practical daily challenges, communication scenarios, and constructive coaching across 11 core entrepreneurial qualities.'}
          </p>
        </div>
        <div className="flex items-center gap-5 shrink-0">
          <div className="text-right">
            <span className="text-xs text-slate-500 block">
              {isTe ? 'నేర్చుకున్న నైపుణ్యాలు' : 'Skills Explored'}
            </span>
            <span className="font-mono-num text-lg font-bold text-slate-900">
              {practicedSkillsCount} / {skills.length}
            </span>
          </div>
          <div className="text-right">
            <span className="text-xs text-slate-500 block">
              {isTe ? 'పూర్తి చేసిన పనులు' : 'Challenges Done'}
            </span>
            <span className="font-mono-num text-lg font-bold text-emerald-700">
              {totalChallengesDone}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 11 Skills Selector */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="px-2 py-1 text-xs font-semibold text-slate-500">
            {isTe ? '11 ముఖ్య వ్యాపార నైపుణ్యాలు' : '11 Core Entrepreneurial Skills'}
          </p>
          {skills.map((skill) => {
            const active = skill.skillKey === activeSkill.skillKey;
            const done = (skill.userProgress?.completedChallenges ?? 0) > 0;
            return (
              <button
                key={skill.skillKey}
                type="button"
                onClick={() => {
                  setSelectedKey(skill.skillKey);
                  setSelectedOption(null);
                  setQuizChecked(false);
                  setFeedback(null);
                  setScenarioInput('');
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-left text-sm transition-colors ${
                  active ? 'bg-[#14532D] text-white font-medium' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="truncate">{isTe ? skill.titleTe : skill.title}</span>
                {done && (
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-300' : 'text-emerald-700'}`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Active Skill Practice Workspace */}
        <div className="lg:col-span-8 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-[#14532D]">
                  {isTe ? activeSkill.titleTe : activeSkill.title}
                </h2>
                <p className="text-sm text-slate-600 mt-1">{activeSkill.description}</p>
              </div>
              <span className="font-mono-num text-xs text-slate-500 shrink-0">
                {isTe
                  ? `పూర్తి: ${activeSkill.userProgress?.completedChallenges ?? 0}`
                  : `Completed: ${activeSkill.userProgress?.completedChallenges ?? 0}`}
              </span>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {errorMsg}
              </div>
            )}

            {/* Daily Challenge */}
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#14532D]">
                  {isTe ? 'ఈరోజు చిన్న సాధన' : 'Today’s Practical Challenge'}
                </p>
                <Award className="w-4 h-4 text-[#14532D]" />
              </div>
              <p className="text-sm text-slate-800">{activeSkill.dailyChallenge}</p>
              <button
                type="button"
                disabled={submitting}
                onClick={handleCompleteChallenge}
                className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold"
              >
                {isTe ? 'ఈరోజు సాధన పూర్తయిందని గుర్తించండి' : 'Mark Today’s Practice Complete'}
              </button>
            </div>

            {/* Interactive Quiz */}
            <div className="pt-2 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">
                {isTe ? 'త్వరిత నిర్ణయ ప్రశ్న' : 'Quick Decision Check'}
              </h3>
              <p className="text-sm text-slate-700">{activeSkill.quizQuestion}</p>
              <div className="space-y-2">
                {activeSkill.quizOptions.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setSelectedOption(idx);
                      setQuizChecked(true);
                    }}
                    className={`w-full text-left p-3 rounded-lg border text-xs sm:text-sm transition-colors ${
                      selectedOption === idx
                        ? 'border-[#14532D] bg-[#F0FDF4] text-slate-900 font-medium'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {quizChecked && (
                <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                  <strong>{isTe ? 'మంచి పాఠం: ' : 'Constructive Takeaway: '}</strong>
                  {activeSkill.constructiveTakeaway}
                </div>
              )}
            </div>

            {/* Real-World Scenario & Gemini Constructive Feedback */}
            <form onSubmit={handleScenarioSubmit} className="pt-4 border-t border-slate-200 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">
                {isTe ? 'కస్టమర్ & నిర్ణయ సాధన' : 'Real-World Customer & Decision Practice'}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">{activeSkill.scenarioPrompt}</p>
              <textarea
                rows={3}
                value={scenarioInput}
                onChange={(e) => setScenarioInput(e.target.value)}
                placeholder={
                  isTe
                    ? 'మీ వ్యాపారంలో ఈ పరిస్థితిని ఎలా పరిష్కరిస్తారో తెలుగులో రాయండి...'
                    : 'Write how you would handle this situation in your own business...'
                }
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
              />
              <button
                type="submit"
                disabled={submitting || scenarioInput.trim().length < 5}
                className="px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {submitting
                    ? isTe
                      ? 'సూచనలు తయారవుతున్నాయి...'
                      : 'Getting Coach Feedback...'
                    : isTe
                      ? 'మంచి సలహా పొందండి'
                      : 'Get Constructive Feedback'}
                </span>
              </button>

              {feedback && (
                <div className="p-4 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] space-y-2 text-xs text-slate-800">
                  <p className="font-medium">{feedback.encouragement}</p>
                  <ul className="list-disc pl-4 space-y-1">
                    {feedback.practicalTips.map((tip, i) => (
                      <li key={i}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ReportsPageProps {
  language: LanguageCode;
  profile: BusinessProfile | null;
  records: FinancialRecord[];
  summary: FinancialSummary;
  plans: ImprovementPlanItem[];
  skills: EntrepreneurSkill[];
}

export function ReportsPage({
  language,
  profile,
  records,
  summary,
  plans,
  skills,
}: ReportsPageProps) {
  const isTe = language === 'te';
  const downloadCsv = () => {
    const headers = isTe
      ? ['తేదీ', 'రకం', 'విభాగం', 'వివరాలు', 'మొత్తం_INR']
      : ['Date', 'Type', 'Category', 'Description', 'Amount_INR'];
    const rows = records.map((r) => [
      r.recordDate,
      isTe
        ? r.recordType === 'income'
          ? 'ఆదాయం'
          : r.recordType === 'expense'
            ? 'ఖర్చు'
            : 'పొదుపు'
        : r.recordType,
      `"${localizeFinancialCategory(r.category, language).replace(/"/g, '""')}"`,
      `"${r.description.replace(/"/g, '""')}"`,
      String(r.amount),
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `hopesync-financial-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const completedPlans = plans.filter((p) => p.status === 'completed').length;
  const totalChallenges = skills.reduce(
    (sum, s) => sum + (s.userProgress?.completedChallenges ?? 0),
    0,
  );

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#14532D]">
            {isTe ? 'వ్యాపార ప్రగతి మరియు నివేదికలు' : 'Reports & Progress Tracking'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isTe
              ? 'మీ ఆర్థిక లెక్కలను CSV ఫైల్‌గా డౌన్‌లోడ్ చేసుకోండి లేదా బ్యాంకుకు చూపించడానికి ప్రింట్ తీయండి.'
              : 'Export your structured financial ledger to CSV or print a clean bank-ready summary.'}
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0 no-print">
          <button
            type="button"
            onClick={downloadCsv}
            className="px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>{isTe ? 'CSV డౌన్‌లోడ్' : 'Download CSV'}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>{isTe ? 'ప్రింట్ చేయండి' : 'Print Summary'}</span>
          </button>
        </div>
      </div>

      {/* Printable Summary Sheet */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="pb-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#14532D]">
              {profile?.businessName ||
                (isTe ? 'వ్యాపార సారాంశ నివేదిక' : 'Micro-Enterprise Summary Report')}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {profile
                ? `${profile.entrepreneurName} · ${profile.village}, ${localizeDistrict(profile.district, language)}, ${isTe && profile.state === 'Andhra Pradesh' ? 'ఆంధ్రప్రదేశ్' : profile.state} · ${localizeCategory(profile.category, language)}`
                : isTe
                  ? 'ఇంకా వ్యాపార ప్రొఫైల్ సేవ్ చేయలేదు'
                  : 'No business profile configured yet'}
            </p>
          </div>
          <p className="text-xs text-slate-500 font-mono-num">
            {isTe ? 'తేదీ: ' : 'Generated: '}
            {new Date().toISOString().slice(0, 10)}
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
            <span className="text-xs text-slate-500 block">
              {isTe ? 'మొత్తం ఆదాయం' : 'Total Income'}
            </span>
            <span className="font-mono-num text-lg font-bold text-slate-900">
              {formatINR(summary.totalIncome)}
            </span>
          </div>
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
            <span className="text-xs text-slate-500 block">
              {isTe ? 'మొత్తం ఖర్చులు' : 'Total Expenses'}
            </span>
            <span className="font-mono-num text-lg font-bold text-slate-900">
              {formatINR(summary.totalExpenses)}
            </span>
          </div>
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
            <span className="text-xs text-slate-500 block">
              {summary.isProfit
                ? isTe
                  ? 'నికర లాభం'
                  : 'Net Profit'
                : isTe
                  ? 'నికర నష్టం'
                  : 'Net Loss'}
            </span>
            <span
              className={`font-mono-num text-lg font-bold ${
                summary.isProfit ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {summary.isProfit ? '+' : '-'}
              {formatINR(Math.abs(summary.netProfitOrLoss))}
            </span>
          </div>
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
            <span className="text-xs text-slate-500 block">
              {isTe ? 'మొత్తం పొదుపు' : 'Total Savings'}
            </span>
            <span className="font-mono-num text-lg font-bold text-[#14532D]">
              {formatINR(summary.totalSavings)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-2">
              {isTe ? 'నెలవారీ సారాంశం' : 'Monthly Summary'}
            </h3>
            {summary.monthlySeries.length === 0 ? (
              <p className="text-xs text-slate-500">
                {isTe ? 'ఇంకా నెలవారీ లెక్కలు నమోదు చేయలేదు.' : 'No monthly transactions logged yet.'}
              </p>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 font-medium">{isTe ? 'నెల' : 'Month'}</th>
                    <th className="py-2 text-right font-medium">{isTe ? 'ఆదాయం' : 'Income'}</th>
                    <th className="py-2 text-right font-medium">{isTe ? 'ఖర్చులు' : 'Expenses'}</th>
                    <th className="py-2 text-right font-medium">{isTe ? 'లాభం/నష్టం' : 'Net'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.monthlySeries.map((m) => (
                    <tr key={m.month}>
                      <td className="py-2 font-mono-num">{m.month}</td>
                      <td className="py-2 text-right font-mono-num">{formatINR(m.income)}</td>
                      <td className="py-2 text-right font-mono-num">{formatINR(m.expenses)}</td>
                      <td
                        className={`py-2 text-right font-mono-num font-semibold ${
                          m.netProfit >= 0 ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {formatINR(m.netProfit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-2">
              {isTe ? 'మెరుగుదల & నేర్చుకున్న ప్రగతి' : 'Improvement & Learning Progress'}
            </h3>
            <div className="space-y-2 text-xs text-slate-700">
              <p>
                {isTe
                  ? 'పూర్తి చేసిన 30 రోజుల పనులు: '
                  : '30-Day Improvement Tasks Completed: '}
                <strong className="font-mono-num">
                  {completedPlans} / {plans.length}
                </strong>
              </p>
              <p>
                {isTe ? 'సాధన చేసిన నైపుణ్యాలు: ' : 'Entrepreneurial Challenges Practiced: '}
                <strong className="font-mono-num">{totalChallenges}</strong>
              </p>
              <p>
                {isTe ? 'నమోదు చేసిన మొత్తం లెక్కలు: ' : 'Ledger Entries Logged: '}
                <strong className="font-mono-num">{records.length}</strong>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface SettingsPageProps {
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  user: AppUser | null;
  profile: BusinessProfile | null;
  onLoadDemo: () => Promise<void>;
  onClearData: () => Promise<void>;
  onUpdateVoiceConsent: (granted: boolean) => Promise<void>;
}

export function SettingsPage({
  language,
  onLanguageChange,
  user,
  profile,
  onLoadDemo,
  onClearData,
  onUpdateVoiceConsent,
}: SettingsPageProps) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const t = UI_TEXT[language];

  const handleLoadDemo = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await onLoadDemo();
      setNotice(
        language === 'te'
          ? 'నమూనా టైలరింగ్ వ్యాపార ప్రొఫైల్ మరియు లెక్కలు లోడ్ అయ్యాయి.'
          : 'Demo tailoring business profile and sample ledger loaded.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await onClearData();
      setNotice(
        language === 'te'
          ? 'అన్ని ఆర్థిక లెక్కలు మరియు నమూనా వివరాలు తొలగించబడ్డాయి.'
          : 'All financial entries and demo markers cleared.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h1 className="font-display text-2xl font-bold text-[#14532D]">
          {language === 'te' ? 'సెట్టింగులు & భాష ఎంపిక' : 'Settings & Language Selection'}
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          {language === 'te'
            ? 'మీ ఇంటర్‌ఫేస్ భాష, వాయిస్ గోప్యత ఎంపిక మరియు డెమో డేటాను నిర్వహించండి.'
            : 'Configure your interface language, voice privacy preference, and demo workspace data.'}
        </p>
      </div>

      {notice && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
          {notice}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 mb-2">
            {language === 'te' ? 'ప్రధాన సలహా & UI భాష' : 'Primary Advisory & UI Language'}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onLanguageChange('en')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold border ${
                language === 'en'
                  ? 'bg-[#14532D] text-white border-[#14532D]'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => onLanguageChange('te')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold border ${
                language === 'te'
                  ? 'bg-[#14532D] text-white border-[#14532D]'
                  : 'bg-white text-slate-700 border-slate-300'
              }`}
            >
              తెలుగు (Telugu)
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900 mb-1.5">
            {language === 'te'
              ? 'వాయిస్ గోప్యతా ఎంపిక'
              : 'Voice Interaction Privacy Preference'}
          </h2>
          <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(user?.voiceConsentGranted)}
              onChange={(e) => onUpdateVoiceConsent(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>
              {language === 'te'
                ? 'వాయిస్ సహాయకుడి కోసం బ్రౌజర్ మైక్రోఫోన్ ట్రాన్స్‌క్రిప్షన్‌ను అనుమతించండి (ఆడియో ఎప్పటికీ సేవ్ చేయబడదు).'
                : 'Allow browser microphone transcription for Voice Assistant (raw audio is never saved to our database).'}
            </span>
          </label>
        </div>

        <div className="pt-4 border-t border-slate-200 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">
            {language === 'te'
              ? 'డెమో మోడ్ & డేటా రీసెట్'
              : 'Demonstration Mode & Data Reset'}
          </h2>
          <p className="text-xs text-slate-600">
            {language === 'te'
              ? 'చార్ట్‌లు మరియు AI నష్ట పునరుద్ధరణను పరీక్షించడానికి నమూనా టైలరింగ్ డేటాను లోడ్ చేయండి లేదా మీ లెడ్జర్‌ను రీసెట్ చేయండి.'
              : 'Load a clearly labeled rural tailoring shop demo to demonstrate charts and AI loss recovery, or reset your ledger to enter real business numbers.'}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={handleLoadDemo}
              className="px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 text-white text-xs font-semibold"
            >
              {t.loadDemo}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleClear}
              className="px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold"
            >
              {profile?.isDemo
                ? t.exitDemo
                : language === 'te'
                  ? 'ఆర్థిక లెడ్జర్‌ను క్లియర్ చేయండి'
                  : 'Clear Financial Ledger'}
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 text-xs text-slate-500">
          {language === 'te' ? 'సైన్ ఇన్ చేసిన ఖాతా: ' : 'Signed in account: '}
          <span className="font-medium text-slate-800">{user?.email}</span>
        </div>
      </div>
    </div>
  );
}
