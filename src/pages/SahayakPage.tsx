import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  Landmark,
  Loader2,
  Mic,
  Send,
  Smartphone,
  Square,
  Volume2,
  Wallet,
} from 'lucide-react';
import { GuidanceFeedbackCard } from '../components/GuidanceFeedbackCard.tsx';
import { authFetch } from '../lib/firebase.ts';
import { localizeSourceCategory } from '../lib/i18n.ts';
import { playNaturalSpeech, stopAllSpeech } from '../lib/speech.ts';
import type {
  AppPage,
  LanguageCode,
  RagSourceChunk,
  VerifiedSchemeSummary,
} from '../types/app.ts';

type SahayakScriptMode = 'en' | 'te' | 'te-roman';

interface SahayakReply {
  directAnswer: string;
  requiredResources: string[];
  estimatedInvestmentNote: string;
  preparationSteps: string[];
  potentialRisks: string[];
  governmentSupport: string[];
  digitalAndRecordTips: string[];
  practicalNextSteps: string[];
  disclaimer: string;
}

interface SahayakPageProps {
  language: LanguageCode;
  isAuthenticated: boolean;
  onNavigate: (page: AppPage) => void;
}

const TOPICS: Array<{ id: string; en: string; te: string }> = [
  { id: 'rural-business', en: 'Rural Business Ideas', te: 'గ్రామీణ వ్యాపార ఆలోచనలు' },
  { id: 'financial-literacy', en: 'Financial Literacy', te: 'ఆర్థిక అవగాహన' },
  { id: 'govt-schemes', en: 'Government Schemes', te: 'ప్రభుత్వ పథకాలు' },
  { id: 'digital-payments', en: 'Digital Payments & UPI', te: 'డిజిటల్ చెల్లింపులు & UPI' },
  { id: 'record-keeping', en: 'Record-Keeping', te: 'లెక్కల నమోదు' },
  { id: 'education', en: 'Business Basics', te: 'వ్యాపార ప్రాథమికాలు' },
];

const QUICK_QUESTIONS: Array<{ topic: string; en: string; te: string; roman: string }> = [
  {
    topic: 'rural-business',
    en: 'I want to start a small dairy business. What should I do?',
    te: 'నేను చిన్న పాడి వ్యాపారం ప్రారంభించాలనుకుంటున్నాను. ఏం చేయాలి?',
    roman: 'Nenu chinna dairy vyaparam start cheyalanukuntunnanu. Em cheyali?',
  },
  {
    topic: 'digital-payments',
    en: 'How should a village grocery shop safely use UPI QR payments?',
    te: 'గ్రామ కిరాణా దుకాణంలో UPI QR చెల్లింపులను సురక్షితంగా ఎలా వాడాలి?',
    roman: 'Village kirana shop lo UPI QR payments safe ga ela use cheyali?',
  },
  {
    topic: 'record-keeping',
    en: 'How do I maintain a simple daily income and expense notebook?',
    te: 'రోజువారీ ఆదాయం మరియు ఖర్చుల పుస్తకాన్ని సులభంగా ఎలా రాయాలి?',
    roman: 'Daily income mariyu kharchula notebook simple ga ela rayali?',
  },
  {
    topic: 'govt-schemes',
    en: 'Which official schemes help small rural shopkeepers get startup credit?',
    te: 'చిన్న గ్రామీణ దుకాణదారులకు రుణం కోసం ఏ ప్రభుత్వ పథకాలు ఉపయోగపడతాయి?',
    roman: 'Chinna grameena shopkeepers ki loan kosam ae government schemes upayogapadathayi?',
  },
];

export function SahayakPage({ language, isAuthenticated, onNavigate }: SahayakPageProps) {
  const isTe = language === 'te';
  const [scriptMode, setScriptMode] = useState<SahayakScriptMode>(language === 'te' ? 'te' : 'en');
  const [topic, setTopic] = useState<string>('rural-business');
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const inFlightRef = useRef(false);

  useEffect(() => {
    setScriptMode(language === 'te' ? 'te' : 'en');
  }, [language]);

  useEffect(() => {
    return () => {
      stopAllSpeech();
    };
  }, []);

  const [result, setResult] = useState<{
    questionAsked: string;
    scriptMode: SahayakScriptMode;
    reply: SahayakReply;
    matchedSchemes: VerifiedSchemeSummary[];
    ragSources: RagSourceChunk[];
  } | null>(null);

  const handleListenReply = async () => {
    if (!result) return;
    setSpeechNotice(null);
    const speakLang = result.scriptMode === 'en' ? 'en' : 'te';
    const fullText = [
      result.reply.directAnswer,
      ...(result.reply.practicalNextSteps ?? []).slice(0, 3),
    ]
      .filter(Boolean)
      .join('. ');
    const outcome = await playNaturalSpeech({
      text: fullText,
      language: speakLang,
      isAuthenticated,
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
    if (!outcome.ok && outcome.errorMessage) {
      setSpeechNotice(outcome.errorMessage);
      setSpeaking(false);
    }
  };

  const submitQuestion = async (qText: string, selectedTopic = topic, mode = scriptMode) => {
    const clean = qText.trim();
    if (clean.length < 3) return;
    if (!isAuthenticated) {
      onNavigate('login');
      return;
    }
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/sahayak/ask', {
        method: 'POST',
        body: JSON.stringify({ question: clean, topic: selectedTopic, scriptMode: mode }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error ||
            (isTe
              ? 'HopeSync సహాయక్ ప్రస్తుతం స్పందించలేకపోతోంది.'
              : 'HopeSync Sahayak could not respond right now.'),
        );
      }
      setResult({
        questionAsked: clean,
        scriptMode: data.scriptMode ?? mode,
        reply: data.reply,
        matchedSchemes: data.matchedSchemes ?? [],
        ragSources: data.ragSources ?? [],
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'సమాధానం పొందడంలో సమస్య వచ్చింది.'
            : 'Unable to fetch guidance right now.',
      );
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitQuestion(question);
  };

  const startVoice = async () => {
    if (!isAuthenticated) {
      onNavigate('login');
      return;
    }
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 100) return;
        setTranscribing(true);
        try {
          const reader = new FileReader();
          const base64: string = await new Promise((resolve, reject) => {
            reader.onloadend = () => {
              const out = String(reader.result || '');
              resolve(out.split(',')[1] || '');
            };
            reader.onerror = () =>
              reject(new Error(isTe ? 'ఆడియో చదవలేకపోయాము.' : 'Audio read error'));
            reader.readAsDataURL(blob);
          });
          const res = await authFetch('/api/voice/transcribe', {
            method: 'POST',
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: blob.type || 'audio/webm',
              language: scriptMode === 'te' ? 'te' : 'en',
            }),
          });
          const data = await res.json();
          if (!res.ok)
            throw new Error(
              data.error ||
                (isTe ? 'మీ మాటను అక్షరాలుగా మార్చలేకపోయాము.' : 'Could not transcribe audio.'),
            );
          if (data.transcript) {
            setQuestion(data.transcript);
          }
        } catch (err) {
          setError(
            err instanceof Error
              ? err.message
              : isTe
                ? 'వాయిస్ రికార్డింగ్ మార్చడంలో సమస్య వచ్చింది.'
                : 'Voice transcription failed.',
          );
        } finally {
          setTranscribing(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError(
        isTe
          ? 'మైక్రోఫోన్ అనుమతి నిరాకరించబడింది. దయచేసి టైప్ చేసి ప్రశ్న అడగండి.'
          : 'Microphone access was denied. Please type your question instead.',
      );
    }
  };

  const stopVoice = () => {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#14532D] inline-flex items-center gap-1.5">
            <HelpCircle className="w-3.5 h-3.5" />
            <span>{isTe ? 'గ్రామీణ AI సహాయకుడు' : 'Rural AI Companion'}</span>
          </p>
          <h1 className="font-display text-2xl font-bold text-[#111827] mt-1">
            {isTe ? 'HopeSync సహాయక్' : 'HopeSync Sahayak'}
          </h1>
          <p className="text-sm text-gray-600 mt-1 max-w-2xl">
            {isTe
              ? 'వ్యాపార ఆలోచనలు, ఆర్థిక అవగాహన, ప్రభుత్వ పథకాలు, UPI డిజిటల్ చెల్లింపులు మరియు లెక్కల నమోదుపై సులభమైన తెలుగు, రోమన్ తెలుగు లేదా ఇంగ్లీషులో మార్గదర్శనం పొందండి.'
              : 'Get simple, practical guidance on business basics, financial literacy, government schemes, UPI digital payments, and record-keeping in English, Telugu script, or Roman Telugu.'}
          </p>
        </div>

        {/* Script Mode Toggle */}
        <div className="shrink-0">
          <p className="text-[11px] font-semibold text-gray-500 mb-1.5">
            {isTe ? 'సమాధాన భాష / లిపి' : 'Answer Language / Script'}
          </p>
          <div className="inline-flex p-1 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5] gap-1">
            {(
              [
                { id: 'en', label: 'English' },
                { id: 'te', label: 'తెలుగు' },
                { id: 'te-roman', label: 'Roman Telugu' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScriptMode(opt.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  scriptMode === opt.id
                    ? 'bg-[#14532D] text-white'
                    : 'text-gray-700 hover:bg-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Topic Selector + Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4"
      >
        <div>
          <p className="text-xs font-semibold text-gray-700 mb-2">
            {isTe ? 'విషయాన్ని ఎంచుకోండి' : 'Choose a Topic'}
          </p>
          <div className="flex flex-wrap gap-2">
            {TOPICS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTopic(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  topic === t.id
                    ? 'bg-[#F0FDF4] border-[#14532D] text-[#14532D] font-semibold'
                    : 'bg-white border-[#E2E8E5] text-gray-700 hover:bg-[#F6F8F7]'
                }`}
              >
                {isTe ? t.te : t.en}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            {isTe
              ? 'మీ ప్రశ్నను టైప్ చేయండి లేదా మాట్లాడండి'
              : 'Type or Speak Your Question'}
          </label>
          <textarea
            rows={3}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={
              scriptMode === 'te'
                ? 'ఉదా: నేను చిన్న పాడి వ్యాపారం ప్రారంభించాలనుకుంటున్నాను. ఏం చేయాలి?'
                : scriptMode === 'te-roman'
                  ? 'e.g., Nenu chinna dairy vyaparam start cheyali, em cheyali?'
                  : 'e.g., I want to start a small dairy business. What should I do?'
            }
            className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={recording ? stopVoice : () => void startVoice()}
              disabled={transcribing || loading}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                recording
                  ? 'bg-red-600 border-red-600 text-white'
                  : 'bg-[#F6F8F7] border-[#E2E8E5] text-[#111827] hover:bg-[#ECFDF5]'
              }`}
            >
              {transcribing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : recording ? (
                <Square className="w-3.5 h-3.5" />
              ) : (
                <Mic className="w-3.5 h-3.5 text-[#14532D]" />
              )}
              <span>
                {transcribing
                  ? isTe
                    ? 'మాటను లిఖిస్తున్నాము...'
                    : 'Transcribing...'
                  : recording
                    ? isTe
                      ? 'ఆపండి'
                      : 'Stop Recording'
                    : isTe
                      ? 'మాట్లాడండి'
                      : 'Ask by Voice'}
              </span>
            </button>
          </div>

          <button
            type="submit"
            disabled={loading || question.trim().length < 3}
            className="px-5 py-2.5 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>
              {loading
                ? isTe
                  ? 'సమాధానం సిద్ధమవుతోంది...'
                  : 'Preparing Guidance...'
                : isTe
                  ? 'సహాయక్‌ని అడగండి'
                  : 'Ask Sahayak'}
            </span>
          </button>
        </div>

        {/* Starter questions */}
        <div className="pt-2 border-t border-[#E2E8E5]">
          <p className="text-[11px] font-semibold text-gray-500 mb-2">
            {isTe ? 'నమూనా ప్రశ్నలు (క్లిక్ చేసి అడగండి)' : 'Try a Quick Question'}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {QUICK_QUESTIONS.map((qq, idx) => {
              const displayText =
                scriptMode === 'te' ? qq.te : scriptMode === 'te-roman' ? qq.roman : qq.en;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setTopic(qq.topic);
                    setQuestion(displayText);
                    void submitQuestion(displayText, qq.topic, scriptMode);
                  }}
                  className="text-left p-2.5 rounded-lg border border-[#E2E8E5] bg-[#F6F8F7] hover:bg-[#F0FDF4] hover:border-[#BBF7D0] text-xs text-gray-800 transition-colors"
                >
                  {displayText}
                </button>
              );
            })}
          </div>
        </div>
      </form>

      {/* Response Panel */}
      {result && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-5">
            <div className="border-b border-[#E2E8E5] pb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#14532D]">
                  {isTe ? 'మీ ప్రశ్న' : 'Your Question'} ·{' '}
                  {result.scriptMode === 'te'
                    ? 'తెలుగు'
                    : result.scriptMode === 'te-roman'
                      ? 'Roman Telugu'
                      : 'English'}
                </p>
                <p className="text-sm font-medium text-[#111827] mt-1">{result.questionAsked}</p>
              </div>
              {!speaking ? (
                <button
                  type="button"
                  onClick={() => void handleListenReply()}
                  className="px-3 py-1.5 rounded-lg border border-[#14532D] bg-[#F0FDF4] hover:bg-[#DCFCE7] text-[#14532D] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{isTe ? 'వినండి' : 'Listen'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    stopAllSpeech();
                    setSpeaking(false);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-red-300 bg-red-50 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Square className="w-3 h-3" />
                  <span>{isTe ? 'ఆపండి' : 'Stop'}</span>
                </button>
              )}
            </div>

            {speechNotice && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                {speechNotice}
              </div>
            )}

            <div className="p-4 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0]">
              <p className="text-sm text-[#111827] leading-relaxed">{result.reply.directAnswer}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="p-4 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5] space-y-2">
                <h3 className="text-sm font-semibold text-[#111827] inline-flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-[#14532D]" />
                  <span>{isTe ? 'పెట్టుబడి అంచనా' : 'Estimated Investment'}</span>
                </h3>
                <p className="text-xs text-gray-700 leading-relaxed">
                  {result.reply.estimatedInvestmentNote}
                </p>
                <h4 className="text-xs font-semibold text-[#111827] pt-2">
                  {isTe ? 'అవసరమైన వనరులు' : 'Required Resources'}
                </h4>
                <ul className="list-disc pl-4 text-xs text-gray-700 space-y-1">
                  {result.reply.requiredResources.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="p-4 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5] space-y-2">
                <h3 className="text-sm font-semibold text-[#111827] inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#14532D]" />
                  <span>{isTe ? 'సిద్ధత & తదుపరి దశలు' : 'Preparation & Next Steps'}</span>
                </h3>
                <ol className="list-decimal pl-4 text-xs text-gray-700 space-y-1">
                  {result.reply.preparationSteps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
                {result.reply.practicalNextSteps.length > 0 && (
                  <>
                    <h4 className="text-xs font-semibold text-[#14532D] pt-2">
                      {isTe ? 'వెంటనే చేయాల్సిన పనులు' : 'Immediate Next Steps'}
                    </h4>
                    <ul className="list-disc pl-4 text-xs text-gray-700 space-y-1">
                      {result.reply.practicalNextSteps.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-lg border border-[#E2E8E5] space-y-1.5">
                <h3 className="text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                  <span>{isTe ? 'జాగ్రత్తలు & రిస్క్‌లు' : 'Risks to Watch'}</span>
                </h3>
                <ul className="list-disc pl-4 text-xs text-gray-700 space-y-1">
                  {result.reply.potentialRisks.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
              <div className="p-4 rounded-lg border border-[#E2E8E5] space-y-1.5">
                <h3 className="text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5">
                  <Landmark className="w-3.5 h-3.5 text-[#14532D]" />
                  <span>{isTe ? 'ప్రభుత్వ మద్దతు' : 'Government Support'}</span>
                </h3>
                <ul className="list-disc pl-4 text-xs text-gray-700 space-y-1">
                  {result.reply.governmentSupport.map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              </div>
              <div className="p-4 rounded-lg border border-[#E2E8E5] space-y-1.5">
                <h3 className="text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-[#14532D]" />
                  <span>{isTe ? 'డిజిటల్ & లెక్కల చిట్కాలు' : 'Digital & Record Tips'}</span>
                </h3>
                <ul className="list-disc pl-4 text-xs text-gray-700 space-y-1">
                  {result.reply.digitalAndRecordTips.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
              <span>{result.reply.disclaimer}</span>
            </div>

            <GuidanceFeedbackCard
              language={language}
              moduleType="sahayak"
              guidanceSummary={result.reply.directAnswer.slice(0, 180)}
              recommendationId={(result as { recommendationId?: number | null }).recommendationId ?? null}
            />
          </div>

          {result.matchedSchemes.length > 0 && (
            <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-3">
              <h3 className="text-sm font-semibold text-[#111827] inline-flex items-center gap-2">
                <Landmark className="w-4 h-4 text-[#14532D]" />
                <span>{isTe ? 'సంబంధిత ధృవీకరించబడిన పథకాలు' : 'Verified Government Schemes'}</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {result.matchedSchemes.map((s) => (
                  <div
                    key={s.code}
                    className="p-3.5 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5] space-y-1.5"
                  >
                    <p className="text-xs font-semibold text-[#111827]">
                      {result.scriptMode === 'te' && !/[\u0C00-\u0C7F]/.test(s.name)
                        ? s.nameTe || s.name
                        : s.name}
                    </p>
                    <p className="text-[11px] text-gray-600">{s.authority}</p>
                    <p className="text-[11px] font-semibold text-[#166534]">{s.maxSupportAmount}</p>
                    <a
                      href={s.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-[#14532D] hover:underline inline-flex items-center gap-1 pt-1"
                    >
                      <span>{isTe ? 'అధికారిక పోర్టల్' : 'Official Portal'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}

          {result.ragSources.length > 0 && (
            <div className="bg-white border border-[#BBF7D0] rounded-xl p-6 space-y-3">
              <h3 className="text-sm font-semibold text-[#14532D] inline-flex items-center gap-2">
                <BookOpen className="w-4 h-4" />
                <span>
                  {isTe
                    ? 'ధృవీకరించబడిన నాలెడ్జ్ బేస్ ఆధారాలు'
                    : 'Retrieved Knowledge Base Sources'}
                </span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {result.ragSources.map((src) => (
                  <div
                    key={src.chunkId}
                    className="p-3.5 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5] space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-[#111827]">{src.title}</p>
                      <span className="text-[10px] font-mono-num font-semibold text-[#14532D] bg-[#DCFCE7] px-1.5 py-0.5 rounded shrink-0">
                        {Math.round(src.similarity * 100)}%
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500">
                      {localizeSourceCategory(src.category, isTe ? 'te' : 'en')} · {src.sourceName}
                    </p>
                    <p className="text-xs text-gray-700 leading-relaxed line-clamp-3">{src.excerpt}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
