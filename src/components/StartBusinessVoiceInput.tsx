import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Mic, RotateCcw, Square, X } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  formatVoiceResultPreview,
  isAmountVoiceField,
  START_BUSINESS_CATEGORIES,
  type VoiceInputField,
} from '../lib/voiceFieldParser.ts';
import type { LanguageCode } from '../types/app.ts';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type VoiceInputStatus = 'idle' | 'listening' | 'processing' | 'completed' | 'error';

export function getFieldVoiceSupport() {
  if (typeof window === 'undefined') {
    return { speechRecognition: false, mediaRecorder: false, ctor: null as (new () => SpeechRecognitionInstance) | null };
  }
  const win = window as unknown as Record<string, unknown>;
  const ctor = (win.SpeechRecognition || win.webkitSpeechRecognition || null) as
    | (new () => SpeechRecognitionInstance)
    | null;
  const mediaRecorder =
    typeof MediaRecorder !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia);
  return {
    speechRecognition: Boolean(ctor),
    mediaRecorder,
    ctor,
  };
}

function getPreferredAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
  for (const type of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

interface MicButtonProps {
  active: boolean;
  disabled?: boolean;
  language: LanguageCode;
  fieldLabel: string;
  onClick: () => void;
}

/**
 * Compact, clearly visible microphone button placed beside each Start a Business input field.
 */
export function StartBusinessMicButton({
  active,
  disabled,
  language,
  fieldLabel,
  onClick,
}: MicButtonProps) {
  const isTe = language === 'te';
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={
        isTe
          ? `${fieldLabel} కోసం వాయిస్ ఇన్‌పుట్`
          : `Voice input for ${fieldLabel}`
      }
      title={
        isTe
          ? `${fieldLabel} - మాట్లాడి నమోదు చేయండి`
          : `Speak to fill ${fieldLabel}`
      }
      className={`shrink-0 h-10 w-10 rounded-lg border inline-flex items-center justify-center transition-colors focus:outline-none focus:ring-2 focus:ring-[#14532D] ${
        active
          ? 'bg-red-600 border-red-600 text-white animate-pulse'
          : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#14532D] hover:bg-[#DCFCE7]'
      } disabled:opacity-50`}
    >
      <Mic className="w-4 h-4" />
    </button>
  );
}

interface VoiceSessionPanelProps {
  activeField: VoiceInputField;
  fieldLabel: string;
  uiLanguage: LanguageCode;
  voiceLanguage: LanguageCode;
  onChangeVoiceLanguage: (lang: LanguageCode) => void;
  isAuthenticated: boolean;
  categoryLabelsTe: Record<string, string>;
  onConfirmValue: (field: VoiceInputField, value: string, rawTranscript: string) => void;
  onClose: () => void;
  autoStartNonce: number;
}

/**
 * Dedicated Start a Business voice capture & confirmation panel.
 * Supports Web Speech API (en-IN / te-IN) with automatic MediaRecorder + /api/voice/transcribe fallback.
 */
export function StartBusinessVoiceSessionPanel({
  activeField,
  fieldLabel,
  uiLanguage,
  voiceLanguage,
  onChangeVoiceLanguage,
  isAuthenticated,
  categoryLabelsTe,
  onConfirmValue,
  onClose,
  autoStartNonce,
}: VoiceSessionPanelProps) {
  const isTe = uiLanguage === 'te';
  const [status, setStatus] = useState<VoiceInputStatus>('idle');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [editedValue, setEditedValue] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>(START_BUSINESS_CATEGORIES[0]);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [engineUsed, setEngineUsed] = useState<'browser' | 'server' | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelledRef = useRef(false);
  const finalTranscriptRef = useRef('');
  const activeFieldRef = useRef(activeField);
  const voiceLangRef = useRef(voiceLanguage);
  const uiLangRef = useRef(uiLanguage);
  const lastStartedKeyRef = useRef<string | null>(null);

  activeFieldRef.current = activeField;
  voiceLangRef.current = voiceLanguage;
  uiLangRef.current = uiLanguage;

  const stopHardware = () => {
    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore abort errors
    }
    recognitionRef.current = null;

    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // ignore stop errors
    }
    mediaRecorderRef.current = null;

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      stopHardware();
    };
  }, []);

  const applyParsedTranscript = (raw: string) => {
    const cleaned = raw.trim();
    if (!cleaned) {
      setStatus('error');
      setErrorMsg(
        uiLangRef.current === 'te'
          ? 'మాట వినిపించలేదు. దయచేసి మైక్రోఫోన్ దగ్గర స్పష్టంగా మాట్లాడి మళ్లీ ప్రయత్నించండి.'
          : 'No speech was detected. Please speak clearly near the microphone and try again.',
      );
      return;
    }

    const preview = formatVoiceResultPreview(
      activeFieldRef.current,
      cleaned,
      uiLangRef.current,
    );
    setLiveTranscript(cleaned);
    setEditedValue(preview.cleanedText);
    if (preview.matchedCategory) {
      setSelectedCategory(preview.matchedCategory);
    }
    setWarningMsg(preview.warning);
    setErrorMsg(null);
    setStatus('completed');
  };

  const transcribeWithServer = async (blob: Blob, mimeType: string) => {
    if (cancelledRef.current) return;
    setStatus('processing');
    try {
      const base64: string = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const out = String(reader.result ?? '');
          resolve(out.split(',')[1] ?? '');
        };
        reader.onerror = () =>
          reject(
            new Error(
              uiLangRef.current === 'te'
                ? 'ఆడియో చదవలేకపోయాము.'
                : 'Could not read recorded audio.',
            ),
          );
        reader.readAsDataURL(blob);
      });

      const res = await authFetch('/api/voice/transcribe', {
        method: 'POST',
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: mimeType || 'audio/webm',
          language: voiceLangRef.current,
        }),
      });
      const data = await res.json();
      if (cancelledRef.current) return;
      if (!res.ok) {
        throw new Error(
          data.error ||
            (uiLangRef.current === 'te'
              ? 'మీ మాటను అక్షరాలుగా మార్చలేకపోయాము.'
              : 'Could not convert speech to text.'),
        );
      }
      applyParsedTranscript(String(data.transcript ?? ''));
    } catch (err) {
      if (cancelledRef.current) return;
      setStatus('error');
      setErrorMsg(
        err instanceof Error
          ? err.message
          : uiLangRef.current === 'te'
            ? 'వాయిస్ ప్రాసెసింగ్ విఫలమైంది. దయచేసి మళ్లీ ప్రయత్నించండి.'
            : 'Voice processing failed. Please try again or type manually.',
      );
    }
  };

  const startMediaRecorderFallback = async () => {
    if (!isAuthenticated) {
      setStatus('error');
      setErrorMsg(
        uiLangRef.current === 'te'
          ? 'ఈ బ్రౌజర్‌లో డైరెక్ట్ వాయిస్ రికగ్నిషన్ అందుబాటులో లేదు. AI వాయిస్ మార్పిడి కోసం లాగిన్ అవ్వండి లేదా టైప్ చేయండి.'
          : 'Live speech recognition is not supported in this browser. Sign in to use audio transcription or type normally.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (cancelledRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStreamRef.current = stream;
      const mimeType = getPreferredAudioMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      setEngineUsed('server');
      setStatus('listening');

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        if (cancelledRef.current) return;
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        if (blob.size < 120) {
          setStatus('error');
          setErrorMsg(
            uiLangRef.current === 'te'
              ? 'రికార్డింగ్ చాలా చిన్నగా ఉంది. దయచేసి మళ్లీ ప్రయత్నించండి.'
              : 'Recording was too short. Please speak clearly and try again.',
          );
          return;
        }
        void transcribeWithServer(blob, finalMime);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      const denied = name === 'NotAllowedError' || name === 'PermissionDeniedError';
      setStatus('error');
      setErrorMsg(
        denied
          ? uiLangRef.current === 'te'
            ? 'మైక్రోఫోన్ అనుమతి నిరాకరించబడింది. దయచేసి బ్రౌజర్ సెట్టింగ్స్‌లో మైక్రోఫోన్‌ను అనుమతించి మళ్లీ ప్రయత్నించండి లేదా నేరుగా టైప్ చేయండి.'
            : 'Microphone permission was denied. Please allow microphone access in your browser settings to use voice input, or type manually.'
          : uiLangRef.current === 'te'
            ? 'మైక్రోఫోన్‌ను ప్రారంభించలేకపోయాము. దయచేసి మైక్రోఫోన్ కనెక్షన్‌ను తనిఖీ చేయండి లేదా టైప్ చేయండి.'
            : 'Could not start the microphone. Please check your device microphone or type manually.',
      );
    }
  };

  const startListening = () => {
    stopHardware();
    cancelledRef.current = false;
    finalTranscriptRef.current = '';
    setLiveTranscript('');
    setEditedValue('');
    setWarningMsg(null);
    setErrorMsg(null);

    const support = getFieldVoiceSupport();

    if (support.speechRecognition && support.ctor) {
      try {
        const recognition = new support.ctor();
        recognition.lang = voiceLangRef.current === 'te' ? 'te-IN' : 'en-IN';
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;
        setEngineUsed('browser');

        recognition.onstart = () => {
          if (!cancelledRef.current) {
            setStatus('listening');
          }
        };

        recognition.onresult = (event) => {
          if (cancelledRef.current) return;
          let finalStr = '';
          let interimStr = '';
          for (let i = 0; i < event.results.length; i += 1) {
            const res = event.results[i];
            const piece = res[0]?.transcript ?? '';
            if (res.isFinal) {
              finalStr += `${piece} `;
            } else {
              interimStr += piece;
            }
          }
          const combined = `${finalStr}${interimStr}`.trim();
          finalTranscriptRef.current = combined;
          setLiveTranscript(combined);
        };

        recognition.onerror = (event) => {
          if (cancelledRef.current) return;
          const code = event.error;
          if (code === 'not-allowed' || code === 'service-not-allowed') {
            stopHardware();
            setStatus('error');
            setErrorMsg(
              uiLangRef.current === 'te'
                ? 'మైక్రోఫోన్ అనుమతి నిరాకరించబడింది. దయచేసి బ్రౌజర్ సెట్టింగ్స్‌లో మైక్రోఫోన్‌ను అనుమతించండి లేదా నేరుగా టైప్ చేయండి.'
                : 'Microphone permission was denied. Please allow microphone access in your browser settings, or continue typing manually.',
            );
            return;
          }
          if (code === 'audio-capture') {
            stopHardware();
            setStatus('error');
            setErrorMsg(
              uiLangRef.current === 'te'
                ? 'మైక్రోఫోన్ కనుగొనబడలేదు. దయచేసి మైక్రోఫోన్ కనెక్ట్ చేసి మళ్లీ ప్రయత్నించండి.'
                : 'No microphone was found on this device. Please connect one or type manually.',
            );
            return;
          }
          if (code === 'network' && support.mediaRecorder && isAuthenticated) {
            stopHardware();
            void startMediaRecorderFallback();
            return;
          }
          if (code === 'no-speech') {
            stopHardware();
            setStatus('error');
            setErrorMsg(
              uiLangRef.current === 'te'
                ? 'మాట వినిపించలేదు. దయచేసి స్పష్టంగా మాట్లాడి మళ్లీ ప్రయత్నించండి.'
                : 'No speech detected. Please speak clearly and click Try Again.',
            );
            return;
          }
          stopHardware();
          setStatus('error');
          setErrorMsg(
            uiLangRef.current === 'te'
              ? 'వాయిస్ రికగ్నిషన్ సమయంలో సమస్య వచ్చింది. దయచేసి మళ్లీ ప్రయత్నించండి లేదా టైప్ చేయండి.'
              : 'Voice recognition encountered an issue. Please try again or type manually.',
          );
        };

        recognition.onend = () => {
          recognitionRef.current = null;
          if (cancelledRef.current) return;
          setStatus((prev) => {
            if (prev === 'error' || prev === 'completed') return prev;
            const heard = finalTranscriptRef.current.trim();
            if (heard) {
              // Run processing state briefly so user sees Listening -> Processing -> Completed clearly
              window.setTimeout(() => {
                if (!cancelledRef.current) applyParsedTranscript(heard);
              }, 120);
              return 'processing';
            }
            return prev === 'listening' || prev === 'processing' ? 'error' : prev;
          });
          if (!finalTranscriptRef.current.trim() && !cancelledRef.current) {
            setErrorMsg((curr) =>
              curr ??
              (uiLangRef.current === 'te'
                ? 'మాట వినిపించలేదు. దయచేసి స్పష్టంగా మాట్లాడి మళ్లీ ప్రయత్నించండి.'
                : 'No speech was detected. Please speak clearly and click Try Again.'),
            );
          }
        };

        recognitionRef.current = recognition;
        setStatus('listening');
        recognition.start();
        return;
      } catch {
        // Fall through to MediaRecorder fallback if browser blocks SpeechRecognition construction
      }
    }

    if (support.mediaRecorder) {
      void startMediaRecorderFallback();
      return;
    }

    setStatus('error');
    setErrorMsg(
      uiLangRef.current === 'te'
        ? 'ఈ బ్రౌజర్‌లో వాయిస్ ఇన్‌పుట్ సపోర్ట్ లేదు. దయచేసి Chrome/Edge వంటి ఆధునిక బ్రౌజర్ ఉపయోగించండి లేదా నేరుగా టైప్ చేయండి.'
        : 'Voice recognition is not supported in this browser. Please try Chrome, Edge, or Safari, or continue typing normally.',
    );
  };

  useEffect(() => {
    const runKey = `${activeField}:${autoStartNonce}`;
    if (lastStartedKeyRef.current === runKey) return;
    lastStartedKeyRef.current = runKey;
    startListening();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeField, autoStartNonce]);

  const handleStop = () => {
    if (engineUsed === 'server' && mediaRecorderRef.current) {
      setStatus('processing');
      if (mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      return;
    }
    if (recognitionRef.current) {
      setStatus('processing');
      try {
        recognitionRef.current.stop();
      } catch {
        applyParsedTranscript(finalTranscriptRef.current);
      }
      return;
    }
    if (liveTranscript.trim()) {
      setStatus('processing');
      window.setTimeout(() => applyParsedTranscript(liveTranscript), 120);
    }
  };

  const handleCancel = () => {
    cancelledRef.current = true;
    stopHardware();
    onClose();
  };

  const handleConfirm = () => {
    const finalValue =
      activeField === 'businessType' ? selectedCategory : editedValue.trim();
    if (!finalValue) {
      setErrorMsg(
        isTe
          ? 'నిర్ధారించే ముందు దయచేసి సరైన విలువను నమోదు చేయండి.'
          : 'Please enter or select a valid value before confirming.',
      );
      return;
    }
    if (
      isAmountVoiceField(activeField) &&
      (!/^\d+$/.test(finalValue) || Number(finalValue) < 0)
    ) {
      setErrorMsg(
        isTe
          ? 'దయచేసి 0 లేదా అంతకంటే ఎక్కువ సరైన సంఖ్యను నమోదు చేయండి.'
          : 'Please enter a valid non-negative number.',
      );
      return;
    }
    onConfirmValue(activeField, finalValue, liveTranscript);
  };

  const isAmountField = isAmountVoiceField(activeField);
  const isMultilineField =
    activeField === 'businessIdea' ||
    activeField === 'financialChallenges' ||
    activeField === 'customerDemand' ||
    activeField === 'existingProblems' ||
    activeField === 'recoveryNotes';

  return (
    <div
      className="rounded-xl border border-[#14532D]/30 bg-[#F0FDF4] p-4 space-y-3"
      role="region"
      aria-live="polite"
    >
      {/* Top Row: Field & Status + Voice Language Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
              status === 'listening'
                ? 'bg-red-600 text-white animate-pulse'
                : status === 'processing'
                  ? 'bg-[#14532D] text-white'
                  : status === 'completed'
                    ? 'bg-[#166534] text-white'
                    : 'bg-white border border-[#BBF7D0] text-[#14532D]'
            }`}
          >
            {status === 'processing' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : status === 'completed' ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Mic className="w-3.5 h-3.5" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#14532D] truncate">
              {status === 'listening'
                ? isTe
                  ? 'వింటున్నాము...'
                  : 'Listening...'
                : status === 'processing'
                  ? isTe
                    ? 'ప్రాసెస్ అవుతోంది...'
                    : 'Processing...'
                  : status === 'completed'
                    ? isTe
                      ? 'వాయిస్ ఇన్‌పుట్ పూర్తయింది'
                      : 'Voice input completed'
                    : isTe
                      ? 'వాయిస్ ఇన్‌పుట్'
                      : 'Voice Input'}
              {' · '}
              <span className="font-semibold text-[#111827]">{fieldLabel}</span>
            </p>
            <p className="text-[11px] text-gray-600">
              {status === 'listening'
                ? isTe
                  ? 'సహజంగా మాట్లాడండి, పూర్తయ్యాక ఆపండి నొక్కండి.'
                  : 'Speak naturally, then tap Stop when finished.'
                : status === 'processing'
                  ? isTe
                    ? 'మీ మాటను అక్షరాలుగా మారుస్తున్నాము...'
                    : 'Converting your speech into text...'
                  : status === 'completed'
                    ? isTe
                      ? 'ఫారమ్‌లో ఉంచి సేవ్ చేసే ముందు ఈ విలువను నిర్ధారించండి.'
                      : 'Review and confirm this converted text before applying it.'
                    : isTe
                      ? 'ఇంగ్లీష్ లేదా తెలుగులో మాట్లాడవచ్చు.'
                      : 'Switch between English or Telugu speech anytime.'}
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-lg border border-[#BBF7D0] bg-white p-0.5 text-[11px] font-semibold shrink-0">
          <button
            type="button"
            disabled={status === 'listening' || status === 'processing'}
            onClick={() => onChangeVoiceLanguage('en')}
            className={`px-2.5 py-1 rounded-md transition-colors ${
              voiceLanguage === 'en'
                ? 'bg-[#14532D] text-white'
                : 'text-gray-700 hover:bg-[#F0FDF4]'
            } disabled:opacity-50`}
          >
            English
          </button>
          <button
            type="button"
            disabled={status === 'listening' || status === 'processing'}
            onClick={() => onChangeVoiceLanguage('te')}
            className={`px-2.5 py-1 rounded-md transition-colors ${
              voiceLanguage === 'te'
                ? 'bg-[#14532D] text-white'
                : 'text-gray-700 hover:bg-[#F0FDF4]'
            } disabled:opacity-50`}
          >
            తెలుగు
          </button>
        </div>
      </div>

      {/* Live Preview while Listening / Processing */}
      {(status === 'listening' || status === 'processing') && liveTranscript && (
        <div className="rounded-lg bg-white border border-[#D1FAE5] px-3 py-2 text-sm text-[#111827]">
          {liveTranscript}
        </div>
      )}

      {/* Confirmation Editor after Completion */}
      {status === 'completed' && (
        <div className="space-y-2.5">
          {liveTranscript && liveTranscript !== editedValue && (
            <p className="text-[11px] text-gray-600">
              {isTe ? 'వినిపించిన మాట: ' : 'Heard: '}
              <span className="italic text-[#111827]">“{liveTranscript}”</span>
            </p>
          )}
          {warningMsg && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
              {warningMsg}
            </div>
          )}

          {activeField === 'businessType' ? (
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#BBF7D0] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            >
              {START_BUSINESS_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {isTe ? categoryLabelsTe[cat] ?? cat : cat}
                </option>
              ))}
            </select>
          ) : isMultilineField ? (
            <textarea
              rows={3}
              value={editedValue}
              onChange={(e) => setEditedValue(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#BBF7D0] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          ) : (
            <input
              type={isAmountField ? 'number' : 'text'}
              min={isAmountField ? 0 : undefined}
              value={editedValue}
              onChange={(e) => setEditedValue(e.target.value)}
              className={`w-full px-3.5 py-2.5 rounded-lg border border-[#BBF7D0] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D] ${
                isAmountField ? 'font-mono-num' : ''
              }`}
            />
          )}
        </div>
      )}

      {/* Helpful Error Message */}
      {status === 'error' && errorMsg && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Action Controls: Stop, Confirm, Try Again, Cancel */}
      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        {status === 'listening' && (
          <button
            type="button"
            onClick={handleStop}
            className="px-3.5 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>{isTe ? 'ఆపండి' : 'Stop'}</span>
          </button>
        )}

        {status === 'completed' && (
          <button
            type="button"
            onClick={handleConfirm}
            className="px-3.5 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{isTe ? 'నిర్ధారించి ఉపయోగించండి' : 'Confirm & Use'}</span>
          </button>
        )}

        {(status === 'completed' || status === 'error') && (
          <button
            type="button"
            onClick={startListening}
            className="px-3.5 py-2 rounded-lg bg-white hover:bg-[#DCFCE7] border border-[#BBF7D0] text-[#14532D] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isTe ? 'మళ్లీ ప్రయత్నించండి' : 'Try Again'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleCancel}
          className="px-3.5 py-2 rounded-lg bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <X className="w-3.5 h-3.5" />
          <span>{isTe ? 'రద్దు చేయండి' : 'Cancel'}</span>
        </button>
      </div>
    </div>
  );
}
