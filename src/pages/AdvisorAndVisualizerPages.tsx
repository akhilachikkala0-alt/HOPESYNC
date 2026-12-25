import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FilePlus2,
  Info,
  Landmark,
  Loader2,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { GuidanceFeedbackCard } from '../components/GuidanceFeedbackCard.tsx';
import { authFetch } from '../lib/firebase.ts';
import {
  formatDateLocalized,
  formatINR,
  localizeModuleType,
  localizeSourceCategory,
} from '../lib/i18n.ts';
import { playNaturalSpeech, stopAllSpeech } from '../lib/speech.ts';
import type {
  AdvisorDataContext,
  AdvisorMessage,
  AiHistoryItem,
  BusinessProfile,
  KnowledgeDocSummary,
  LanguageCode,
  RagSourceChunk,
  VerifiedSchemeSummary,
} from '../types/app.ts';

const FOCUS_AREAS = [
  { value: 'Business Improvement Suggestions', te: 'వ్యాపారాన్ని మెరుగుపరిచే సూచనలు' },
  { value: 'Customer Attraction Strategies', te: 'కస్టమర్లను ఆకర్షించే మార్గాలు' },
  { value: 'Business Growth Suggestions', te: 'వ్యాపారం పెంచుకునే సూచనలు' },
  { value: 'Marketing Guidance', te: 'మార్కెటింగ్ సలహా' },
  { value: 'Business Ideas & Diversification', te: 'కొత్త వ్యాపార ఆలోచనలు' },
  { value: 'Business Problem Analysis', te: 'వ్యాపార సమస్యల విశ్లేషణ' },
];

const QUICK_PROMPTS: Array<{ en: string; te: string }> = [
  {
    en: 'How can I attract more repeat customers from nearby villages without spending much on ads?',
    te: 'ఎక్కువ ఖర్చు లేకుండా పక్క గ్రామాల కస్టమర్లు మళ్ళీ మళ్ళీ వచ్చేలా ఎలా చేయాలి?',
  },
  {
    en: 'What low-cost side products can I add to stabilize income during off-season months?',
    te: 'వ్యాపారం తక్కువగా ఉండే నెలల్లో ఆదాయం నిలబడటానికి తక్కువ ఖర్చుతో ఏ అదనపు వస్తువులు పెట్టాలి?',
  },
  {
    en: 'How should I price my products so I cover electricity, rent, and labor properly?',
    te: 'కరెంట్, అద్దె, కూలీ ఖర్చులు పోయి లాభం వచ్చేలా వస్తువుల ధరలు ఎలా పెట్టాలి?',
  },
  {
    en: 'Which government loan scheme is best for expanding a small village shop?',
    te: 'చిన్న గ్రామ షాపును పెంచుకోవడానికి ఏ ప్రభుత్వ లోన్ స్కీమ్ బాగుంటుంది?',
  },
];

const DEFAULT_KB_CATEGORIES = [
  'Rural Business Development',
  'Micro-Enterprise Finance',
  'Government Schemes & Support',
  'Local Market & Customers',
  'Cost Reduction & Margins',
  'Business Recovery & Stability',
  'Entrepreneur Skills & Operations',
];

const KB_CATEGORY_TE: Record<string, string> = {
  'Rural Business Development': 'గ్రామీణ వ్యాపార అభివృద్ధి',
  'Micro-Enterprise Finance': 'చిన్న వ్యాపార ఆర్థిక విషయాలు',
  'Government Schemes & Support': 'ప్రభుత్వ పథకాలు & సహాయం',
  'Local Market & Customers': 'స్థానిక మార్కెట్ & కస్టమర్లు',
  'Cost Reduction & Margins': 'ఖర్చులు తగ్గించడం & లాభం',
  'Business Recovery & Stability': 'నష్టాల నుండి కోలుకోవడం',
  'Entrepreneur Skills & Operations': 'వ్యాపార నైపుణ్యాలు & నిర్వహణ',
};

interface AdvisorResult {
  headline: string;
  directAnswer: string;
  actionableSteps: string[];
  customerAttractionIdeas: string[];
  dataAvailabilityNotes?: string[];
  financialCaution: string;
}

interface StoredAdvisorPayload extends AdvisorResult {
  verifiedSchemes?: VerifiedSchemeSummary[];
  ragSources?: RagSourceChunk[];
  dataContext?: AdvisorDataContext;
  threadId?: string;
}

interface AdvisorThreadSummary {
  threadId: string;
  lastMessageAt: string;
  preview: string;
  messageCount: number;
}

function parseHistoryPayload(item: AiHistoryItem): StoredAdvisorPayload | null {
  try {
    const parsed = JSON.parse(item.responseJson);
    if (parsed && typeof parsed === 'object') {
      return parsed as StoredAdvisorPayload;
    }
    return null;
  } catch {
    return null;
  }
}

function makeThreadId(): string {
  return `thr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

interface AdvisorPageProps {
  language: LanguageCode;
  profile: BusinessProfile | null;
  history: AiHistoryItem[];
  onRefreshHistory: () => Promise<void>;
  launchPrompt?: { id: number; question: string; focusArea?: string } | null;
  onLaunchPromptConsumed?: () => void;
}

export function AdvisorPage({
  language,
  profile,
  history,
  onRefreshHistory,
  launchPrompt = null,
  onLaunchPromptConsumed,
}: AdvisorPageProps) {
  const isTe = language === 'te';
  const [activeTab, setActiveTab] = useState<'chat' | 'kb'>('chat');
  const [focusArea, setFocusArea] = useState(FOCUS_AREAS[0].value);
  const [question, setQuestion] = useState('');
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AdvisorResult | null>(null);
  const [verifiedSchemes, setVerifiedSchemes] = useState<VerifiedSchemeSummary[]>([]);
  const [ragSources, setRagSources] = useState<RagSourceChunk[]>([]);
  const [dataContext, setDataContext] = useState<AdvisorDataContext | null>(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState<number | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  // Thread state for follow-up questions
  const [threadId, setThreadId] = useState<string>(makeThreadId);
  const [threads, setThreads] = useState<AdvisorThreadSummary[]>([]);
  const [threadMessages, setThreadMessages] = useState<AdvisorMessage[]>([]);

  // Knowledge base manager state
  const [kbDocs, setKbDocs] = useState<KnowledgeDocSummary[]>([]);
  const [kbCategories, setKbCategories] = useState<string[]>(DEFAULT_KB_CATEGORIES);
  const [kbLoading, setKbLoading] = useState(false);
  const [kbError, setKbError] = useState<string | null>(null);
  const [kbSuccess, setKbSuccess] = useState<string | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState(DEFAULT_KB_CATEGORIES[0]);
  const [docSourceName, setDocSourceName] = useState('');
  const [docSourceUrl, setDocSourceUrl] = useState('');
  const [docContent, setDocContent] = useState('');
  const [ingesting, setIngesting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const inFlightRef = useRef(false);

  const loadThreads = async () => {
    try {
      const res = await authFetch('/api/advisor/threads');
      if (res.ok) {
        const data = await res.json();
        setThreads(data.threads ?? []);
      }
    } catch {
      // Non-blocking
    }
  };

  const loadThreadMessages = async (targetThreadId: string) => {
    try {
      const res = await authFetch(`/api/advisor/threads/${encodeURIComponent(targetThreadId)}`);
      if (res.ok) {
        const data = await res.json();
        setThreadMessages(data.messages ?? []);
        setThreadId(targetThreadId);
      }
    } catch {
      setErrorMsg(isTe ? 'పాత సంభాషణను లోడ్ చేయలేకపోయాము.' : 'Could not load conversation thread.');
    }
  };

  const loadKbDocuments = async () => {
    setKbLoading(true);
    setKbError(null);
    try {
      const res = await authFetch('/api/rag/documents');
      const data = await res.json();
      if (!res.ok)
        throw new Error(
          data.error ||
            (isTe ? 'సమాచార పత్రాలను లోడ్ చేయలేకపోయాము.' : 'Could not load knowledge base documents.'),
        );
      setKbDocs(data.documents ?? []);
      if (Array.isArray(data.categories) && data.categories.length > 0) {
        setKbCategories(data.categories);
      }
    } catch (err) {
      setKbError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'సమాచార విభాగం లోడ్ కాలేదు.'
            : 'Failed to load knowledge base.',
      );
    } finally {
      setKbLoading(false);
    }
  };

  useEffect(() => {
    void loadThreads();
    void loadKbDocuments();
    return () => {
      stopAllSpeech();
    };
  }, []);

  const handlePlayAdvice = async () => {
    if (!result) return;
    setSpeechNotice(null);
    const speakLang = dataContext?.detectedLanguage === 'te' || isTe ? 'te' : 'en';
    const fullText = [
      result.headline,
      result.directAnswer,
      ...(result.actionableSteps ?? []).slice(0, 4),
    ]
      .filter(Boolean)
      .join('. ');
    const outcome = await playNaturalSpeech({
      text: fullText,
      language: speakLang,
      isAuthenticated: true,
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
    if (!outcome.ok && outcome.errorMessage) {
      setSpeechNotice(outcome.errorMessage);
      setSpeaking(false);
    }
  };

  const handleNewThread = () => {
    setThreadId(makeThreadId());
    setThreadMessages([]);
    setResult(null);
    setRagSources([]);
    setVerifiedSchemes([]);
    setErrorMsg(null);
  };

  const runAdvisor = async (promptText: string, overrideFocusArea?: string, overrideThreadId?: string) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setErrorMsg(null);
    setRunning(true);
    const activeFocus = overrideFocusArea ?? focusArea;
    const activeThreadId = overrideThreadId ?? threadId;

    try {
      const response = await authFetch('/api/ai/advisor/stream', {
        method: 'POST',
        body: JSON.stringify({
          question: promptText,
          focusArea: activeFocus,
          language,
          threadId: activeThreadId,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => null);
        throw new Error(
          errData?.error ||
            (isTe
              ? `సలహాదారు అభ్యర్థన విఫలమైంది (HTTP ${response.status}).`
              : `AI Advisor request failed (HTTP ${response.status}).`),
        );
      }

      if (!response.body) {
        throw new Error(isTe ? 'సమాధానం అందడం ఆగిపోయింది.' : 'Streaming unavailable.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const rawEvent of events) {
          const line = rawEvent.split('\n').find((l) => l.startsWith('data: '));
          if (!line) continue;
          const payload = JSON.parse(line.slice(6));

          if (payload.type === 'result') {
            setResult(payload.data.advice);
            setVerifiedSchemes(payload.data.matchedSchemes ?? []);
            setRagSources(payload.data.ragSources ?? []);
            setDataContext(payload.data.dataContext ?? null);
            setSpeechNotice(null);
            const activeThread = payload.data.threadId || threadId;
            setThreadId(activeThread);
            setQuestion('');
            await Promise.all([onRefreshHistory(), loadThreads(), loadThreadMessages(activeThread)]);
          } else if (payload.type === 'error') {
            setErrorMsg(payload.message);
          }
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isTe
            ? 'AI సలహాదారును నడపడంలో సమస్య వచ్చింది.'
            : 'Failed to run AI Advisor.',
      );
    } finally {
      inFlightRef.current = false;
      setRunning(false);
    }
  };

  const lastConsumedLaunchIdRef = useRef<number | null>(null);
  useEffect(() => {
    if (!launchPrompt || lastConsumedLaunchIdRef.current === launchPrompt.id) return;
    lastConsumedLaunchIdRef.current = launchPrompt.id;
    const targetFocus =
      launchPrompt.focusArea && FOCUS_AREAS.some((f) => f.value === launchPrompt.focusArea)
        ? launchPrompt.focusArea
        : focusArea;
    const freshThreadId = makeThreadId();
    setActiveTab('chat');
    setFocusArea(targetFocus);
    setThreadId(freshThreadId);
    setThreadMessages([]);
    setResult(null);
    setRagSources([]);
    setVerifiedSchemes([]);
    setErrorMsg(null);
    setQuestion(launchPrompt.question);
    onLaunchPromptConsumed?.();
    void runAdvisor(launchPrompt.question, targetFocus, freshThreadId);
  }, [launchPrompt]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (question.trim().length < 3) return;
    runAdvisor(question.trim());
  };

  const handleIngestText = async (e: FormEvent) => {
    e.preventDefault();
    setKbError(null);
    setKbSuccess(null);
    setIngesting(true);
    try {
      const res = await authFetch('/api/rag/ingest', {
        method: 'POST',
        body: JSON.stringify({
          title: docTitle.trim(),
          category: docCategory,
          sourceName: docSourceName.trim() || 'User Uploaded Reference',
          sourceUrl: docSourceUrl.trim(),
          content: docContent.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(
          data.error || (isTe ? 'పత్రాన్ని జోడించడంలో సమస్య వచ్చింది.' : 'Document ingestion failed.'),
        );
      setKbSuccess(
        isTe
          ? `"${docTitle.trim()}" జోడించబడింది (${data.chunkCount ?? 1} భాగాలు).`
          : `Added "${docTitle.trim()}" (${data.chunkCount ?? 1} embedded chunks).`,
      );
      setDocTitle('');
      setDocSourceName('');
      setDocSourceUrl('');
      setDocContent('');
      await loadKbDocuments();
    } catch (err) {
      setKbError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'సమాచారాన్ని జోడించలేకపోయాము.'
            : 'Failed to ingest text.',
      );
    } finally {
      setIngesting(false);
    }
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setKbError(null);
    setKbSuccess(null);
    if (file.size > 4 * 1024 * 1024) {
      setKbError(
        isTe
          ? 'దయచేసి 4 MB లోపు ఉన్న ఫైల్ (.txt, .md, .csv, లేదా .pdf) అప్‌లోడ్ చేయండి.'
          : 'Please upload a file smaller than 4 MB (.txt, .md, .csv, or .pdf).',
      );
      e.target.value = '';
      return;
    }
    setIngesting(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const resultStr = String(reader.result ?? '');
          const comma = resultStr.indexOf(',');
          resolve(comma >= 0 ? resultStr.slice(comma + 1) : resultStr);
        };
        reader.onerror = () => reject(new Error(isTe ? 'ఫైల్ చదవలేకపోయాము.' : 'Could not read file.'));
        reader.readAsDataURL(file);
      });

      const res = await authFetch('/api/rag/ingest-file', {
        method: 'POST',
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          dataBase64: base64,
          category: docCategory,
          sourceName:
            docSourceName.trim() ||
            (isTe ? `అప్‌లోడ్ చేసిన ఫైల్: ${file.name}` : `Uploaded file: ${file.name}`),
          sourceUrl: docSourceUrl.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(
          data.error || (isTe ? 'ఫైల్ అప్‌లోడ్ కాలేదు.' : 'File ingestion failed.'),
        );
      setKbSuccess(
        isTe
          ? `"${data.title || file.name}" సేవ్ అయింది (${data.chunkCount ?? 1} భాగాలు).`
          : `Indexed "${data.title || file.name}" (${data.chunkCount ?? 1} vector chunks, ${data.extractedChars ?? 0} chars).`,
      );
      await loadKbDocuments();
    } catch (err) {
      setKbError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'ఫైల్ అప్‌లోడ్ విఫలమైంది.'
            : 'File upload failed.',
      );
    } finally {
      setIngesting(false);
      e.target.value = '';
    }
  };

  const handleDeleteDoc = async (docId: number) => {
    setKbError(null);
    try {
      const res = await authFetch(`/api/rag/documents/${docId}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(
          data.error || (isTe ? 'పత్రాన్ని తొలగించలేకపోయాము.' : 'Could not delete document.'),
        );
      }
      await loadKbDocuments();
    } catch (err) {
      setKbError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'పత్రాన్ని తొలగించడంలో సమస్య వచ్చింది.'
            : 'Failed to delete document.',
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#14532D] font-semibold">
            {profile
              ? isTe
                ? `${profile.businessName} · ${profile.category} · ${profile.village}, ${profile.district} కోసం ప్రత్యేక సలహాలు`
                : `Tailored for ${profile.businessName} · ${profile.category} · ${profile.village}, ${profile.district}`
              : isTe
                ? 'సాధారణ సలహా మోడ్ (మీకు తగిన సలహాల కోసం వ్యాపార ప్రొఫైల్ సేవ్ చేయండి)'
                : 'General Advisory Mode (Save Business Profile for personalized context)'}
          </p>
          <h1 className="font-display text-2xl font-bold text-[#111827] mt-0.5">
            {isTe ? 'AI వ్యాపార సలహాదారు' : 'AI Business Advisor & Knowledge Base'}
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            {isTe
              ? 'మీ వ్యాపార లెక్కలు, ప్రభుత్వ పథకాలు, మరియు నమ్మదగిన పత్రాల ఆధారంగా సులభమైన తెలుగులో స్పష్టమైన సలహాలు పొందండి.'
              : 'Answers in English or Telugu grounded in verified PostgreSQL pgvector documents, official government schemes, and your real financial records.'}
          </p>
        </div>

        <div className="flex items-center p-1 bg-[#F6F8F7] border border-[#E2E8E5] rounded-lg shrink-0 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'chat' ? 'bg-[#14532D] text-white' : 'text-gray-600 hover:text-[#111827]'
            }`}
          >
            {isTe ? 'సలహా చాట్' : 'Advisory Chat'}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('kb');
              void loadKbDocuments();
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'kb' ? 'bg-[#14532D] text-white' : 'text-gray-600 hover:text-[#111827]'
            }`}
          >
            {isTe ? `సమాచార పత్రాలు (${kbDocs.length})` : `Knowledge Base (${kbDocs.length})`}
          </button>
        </div>
      </div>

      {activeTab === 'kb' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <FilePlus2 className="w-5 h-5 text-[#14532D]" />
                <h2 className="text-base font-semibold text-[#111827]">
                  {isTe ? 'సమాచార పత్రం జోడించండి' : 'Add Reference Document'}
                </h2>
              </div>
              <p className="text-xs text-gray-600">
                {isTe ? (
                  <>
                    <strong>.txt, .md, .csv, లేదా .pdf</strong> ఫైల్ (4 MB లోపు) అప్‌లోడ్ చేయండి లేదా కింద
                    సమాచారం పేస్ట్ చేయండి. ఇది మీ ఖాతాకు మాత్రమే సురక్షితంగా సేవ్ అవుతుంది.
                  </>
                ) : (
                  <>
                    Upload a <strong>.txt, .md, .csv, or .pdf</strong> file (up to 4 MB) or paste text
                    below. It is chunked and embedded with <code>gemini-embedding-2</code> privately for
                    your account.
                  </>
                )}
              </p>

              {kbSuccess && (
                <div className="p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#14532D]">
                  {kbSuccess}
                </div>
              )}
              {kbError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {kbError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {isTe ? 'విభాగం' : 'Category'}
                </label>
                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
                >
                  {kbCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {isTe ? KB_CATEGORY_TE[cat] || cat : cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3.5 rounded-lg border border-dashed border-[#14532D]/40 bg-[#F0FDF4]/60 flex items-center justify-between gap-3">
                <div className="text-xs text-gray-700">
                  <p className="font-semibold text-[#111827]">
                    {isTe ? 'ఫైల్ అప్‌లోడ్ చేయండి' : 'Upload Document File'}
                  </p>
                  <p className="text-[11px] text-gray-500">
                    {isTe ? 'PDF, TXT, MD, లేదా CSV (4 MB లోపు)' : 'PDF, TXT, MD, or CSV (max 4 MB)'}
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.md,.csv,.pdf,text/plain,text/markdown,text/csv,application/pdf"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={ingesting}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  {ingesting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{isTe ? 'ఫైల్ ఎంచుకోండి' : 'Choose File'}</span>
                </button>
              </div>

              <form onSubmit={handleIngestText} className="space-y-3 pt-2 border-t border-[#E2E8E5]">
                <p className="text-xs font-semibold text-gray-700">
                  {isTe ? 'లేదా సమాచారాన్ని ఇక్కడ పేస్ట్ చేయండి' : 'Or Paste Verified Text'}
                </p>
                <input
                  type="text"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder={isTe ? 'పత్రం పేరు' : 'Document Title'}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={docSourceName}
                    onChange={(e) => setDocSourceName(e.target.value)}
                    placeholder={isTe ? 'సమాచార మూలం / సంస్థ పేరు' : 'Source / Authority name'}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs"
                  />
                  <input
                    type="url"
                    value={docSourceUrl}
                    onChange={(e) => setDocSourceUrl(e.target.value)}
                    placeholder={isTe ? 'అధికారిక వెబ్‌సైట్ లింక్ (ఐచ్ఛికం)' : 'Official URL (optional)'}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs"
                  />
                </div>
                <textarea
                  required
                  rows={5}
                  value={docContent}
                  onChange={(e) => setDocContent(e.target.value)}
                  placeholder={
                    isTe
                      ? 'వ్యాపార గైడ్, సప్లయర్ ధరలు లేదా స్కీమ్ వివరాలను ఇక్కడ పేస్ట్ చేయండి (కనీసం 40 అక్షరాలు)...'
                      : 'Paste business guide, supplier price notes, or scheme guidelines (at least 40 characters)...'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                />
                <button
                  type="submit"
                  disabled={ingesting || docContent.trim().length < 40}
                  className="w-full py-2.5 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 text-white text-xs font-semibold"
                >
                  {ingesting
                    ? isTe
                      ? 'సేవ్ అవుతోంది...'
                      : 'Embedding & Saving...'
                    : isTe
                      ? 'నా సమాచార జాబితాలో జోడించండి'
                      : 'Add to Private Knowledge Base'}
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[#111827]">
                    {isTe ? `సేవ్ చేసిన పత్రాలు (${kbDocs.length})` : `Indexed Documents (${kbDocs.length})`}
                  </h2>
                  <p className="text-xs text-gray-500">
                    {isTe
                      ? 'ధృవీకరించిన ప్రభుత్వ గైడ్‌లు మరియు మీరు అప్‌లోడ్ చేసిన పత్రాలు'
                      : 'Global verified guides plus documents uploaded exclusively by your account'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadKbDocuments()}
                  className="text-xs font-semibold text-[#14532D] hover:underline"
                >
                  {isTe ? 'రిఫ్రెష్' : 'Refresh'}
                </button>
              </div>

              {kbLoading ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-gray-500">
                  <Loader2 className="w-4 h-4 animate-spin text-[#14532D]" />
                  <span>{isTe ? 'పత్రాలు లోడ్ అవుతున్నాయి...' : 'Loading pgvector index...'}</span>
                </div>
              ) : kbDocs.length === 0 ? (
                <p className="py-8 text-center text-xs text-gray-500">
                  {isTe ? 'ఇంకా ఏ పత్రాలు జోడించలేదు.' : 'No knowledge documents indexed yet.'}
                </p>
              ) : (
                <div className="divide-y divide-[#E2E8E5] max-h-[540px] overflow-y-auto pr-1">
                  {kbDocs.map((doc) => (
                    <div key={doc.id} className="py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-[#111827]">{doc.title}</p>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                              doc.isUserUploaded
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-[#DCFCE7] text-[#14532D]'
                            }`}
                          >
                            {doc.isUserUploaded
                              ? isTe
                                ? 'నా ఫైల్'
                                : 'My Upload'
                              : isTe
                                ? 'ధృవీకరించిన సమాచారం'
                                : 'Verified Global'}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500">
                          {isTe ? KB_CATEGORY_TE[doc.category] || doc.category : doc.category} ·{' '}
                          {doc.sourceName}
                        </p>
                        <p className="text-[11px] font-mono-num text-gray-500">
                          {isTe
                            ? `భాగాలు: ${doc.embeddedCount}/${doc.chunkCount} · తనిఖీ తేదీ: ${doc.lastVerified}`
                            : `Chunks: ${doc.embeddedCount}/${doc.chunkCount} embedded · Verified: ${doc.lastVerified}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {doc.sourceUrl && (
                          <a
                            href={doc.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 text-[#14532D] hover:bg-[#F0FDF4] rounded"
                            aria-label={isTe ? 'మూలాన్ని చూడండి' : 'Open source'}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {doc.isUserUploaded && (
                          <button
                            type="button"
                            onClick={() => handleDeleteDoc(doc.id)}
                            className="p-1.5 text-gray-400 hover:text-red-600 rounded"
                            aria-label={isTe ? 'పత్రాన్ని తొలగించండి' : 'Delete uploaded document'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Conversation Threads Bar */}
          <div className="bg-white border border-[#E2E8E5] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="text-xs font-semibold text-gray-600 shrink-0">
                {isTe ? 'గత సంభాషణలు:' : 'Follow-up Threads:'}
              </span>
              <button
                type="button"
                onClick={handleNewThread}
                className="px-3 py-1.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-semibold text-[#14532D] inline-flex items-center gap-1.5 hover:bg-[#DCFCE7] shrink-0"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span>{isTe ? 'కొత్త చాట్' : 'New Thread'}</span>
              </button>
              {threads.slice(0, 4).map((t) => (
                <button
                  key={t.threadId}
                  type="button"
                  onClick={() => void loadThreadMessages(t.threadId)}
                  className={`px-3 py-1.5 rounded-lg border text-xs truncate max-w-[220px] transition-colors ${
                    t.threadId === threadId
                      ? 'bg-[#14532D] text-white border-[#14532D] font-medium'
                      : 'bg-[#F6F8F7] text-gray-700 border-[#E2E8E5] hover:border-[#14532D]'
                  }`}
                  title={t.preview}
                >
                  {t.preview}
                </button>
              ))}
            </div>
            {threadMessages.length > 0 && (
              <span className="text-[11px] font-mono-num text-gray-500 shrink-0">
                {isTe
                  ? `${threadMessages.length} సందేశాలు`
                  : `${threadMessages.length} msgs in thread`}
              </span>
            )}
          </div>

          {/* Active Thread Transcript (for follow-ups) */}
          {threadMessages.length > 0 && (
            <div className="bg-white border border-[#E2E8E5] rounded-xl p-5 space-y-3">
              <p className="text-xs font-semibold text-gray-600">
                {isTe
                  ? 'ఈ సంభాషణ వివరాలు (మీ తదుపరి ప్రశ్నలకు ఇవి ఉపయోగపడతాయి)'
                  : 'Conversation Context (follow-up questions reference this thread)'}
              </p>
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {threadMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-3 rounded-lg text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#F6F8F7] border border-[#E2E8E5] text-[#111827] ml-6'
                        : 'bg-[#F0FDF4] border border-[#BBF7D0] text-gray-800 mr-6'
                    }`}
                  >
                    <p className="font-semibold text-[11px] mb-1 text-[#14532D]">
                      {msg.role === 'user'
                        ? isTe
                          ? 'మీరు'
                          : 'You'
                        : isTe
                          ? 'HopeSync సలహాదారు'
                          : 'HopeSync Advisor'}{' '}
                      · {msg.language === 'te' ? 'తెలుగు' : 'English'}
                    </p>
                    <p className="whitespace-pre-line">{msg.content}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Question Form */}
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {isTe ? 'మీరు దేని గురించి తెలుసుకోవాలనుకుంటున్నారు?' : 'Focus Area'}
                </label>
                <select
                  value={focusArea}
                  onChange={(e) => setFocusArea(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                >
                  {FOCUS_AREAS.map((area) => (
                    <option key={area.value} value={area.value}>
                      {isTe ? area.te : area.value}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {isTe ? 'మీ ప్రశ్న (తెలుగు లేదా ఇంగ్లీష్)' : 'Your Question or Follow-up (English / తెలుగు)'}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder={
                      isTe
                        ? 'ధరలు, లోన్లు, కస్టమర్లు లేదా వ్యాపారం పెంచుకోవడం గురించి అడగండి...'
                        : 'Ask in English or Telugu about pricing, schemes, customers, or growth...'
                    }
                    className="flex-1 px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  />
                  <button
                    type="submit"
                    disabled={running || question.trim().length < 3}
                    className="px-5 py-2.5 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                  >
                    {running ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>
                      {running
                        ? isTe
                          ? 'పరిశీలిస్తోంది...'
                          : 'Analyzing...'
                        : isTe
                          ? 'సలహా అడగండి'
                          : 'Ask Advisor'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs text-gray-500">
                {isTe ? 'ఉదాహరణ ప్రశ్నలు:' : 'Quick questions:'}
              </span>
              {QUICK_PROMPTS.map((q, idx) => {
                const label = isTe ? q.te : q.en;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={running}
                    onClick={() => {
                      setQuestion(label);
                      runAdvisor(label);
                    }}
                    className="text-xs px-3 py-1.5 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5] hover:bg-[#F0FDF4] hover:border-[#BBF7D0] disabled:opacity-50 text-gray-700 text-left transition-colors"
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </form>

          {running && (
            <div className="bg-white border border-[#E2E8E5] rounded-xl p-4 flex items-center gap-3 text-sm text-gray-700">
              <Loader2 className="w-4 h-4 text-[#14532D] animate-spin shrink-0" />
              <span>
                {isTe
                  ? 'మీ వ్యాపార వివరాలు మరియు సమాచారం ఆధారంగా సులభమైన తెలుగులో సలహా రూపొందుతోంది...'
                  : 'Preparing tailored advisory recommendations...'}
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-2.5 text-sm text-red-800">
              <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Recommendation Cards + Sources + Official Schemes */}
          {result && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-5">
                <div className="pb-4 border-b border-[#E2E8E5] flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#14532D]">
                      {isTe ? 'AI వ్యాపార సలహా' : 'AI-Generated Advisory Suggestion'}
                      {dataContext?.detectedLanguage === 'te' ? ' · తెలుగు' : ' · English'}
                      {dataContext?.businessName ? ` · ${dataContext.businessName}` : ''}
                    </p>
                    <h2 className="font-display text-xl font-bold text-[#111827] mt-1">
                      {result.headline}
                    </h2>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!speaking ? (
                      <button
                        type="button"
                        onClick={() => void handlePlayAdvice()}
                        className="px-3 py-1.5 rounded-lg border border-[#14532D] bg-[#F0FDF4] hover:bg-[#DCFCE7] text-[#14532D] text-xs font-semibold inline-flex items-center gap-1.5"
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
                        className="px-3 py-1.5 rounded-lg border border-red-300 bg-red-50 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Square className="w-3 h-3" />
                        <span>{isTe ? 'ఆపండి' : 'Stop'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {speechNotice && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    {speechNotice}
                  </div>
                )}

                <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">
                  {result.directAnswer}
                </p>

                {dataContext && (
                  <div className="p-4 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5] space-y-2 text-xs text-gray-700">
                    <p className="font-semibold text-[#111827] inline-flex items-center gap-1.5">
                      <Info className="w-3.5 h-3.5 text-[#14532D]" />
                      <span>
                        {isTe
                          ? 'ఈ సలహా కోసం వాడిన మీ వివరాలు'
                          : 'Verified Data Used for This Response'}
                      </span>
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <span className="text-gray-500">
                          {isTe ? 'వ్యాపార ప్రొఫైల్:' : 'Business Profile:'}
                        </span>{' '}
                        <span className="font-medium text-[#111827]">
                          {dataContext.hasProfile
                            ? `${dataContext.businessName} (${dataContext.businessCategory})`
                            : isTe
                              ? 'ఇంకా సేవ్ చేయలేదు'
                              : 'Unavailable (not saved yet)'}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-500">
                          {isTe ? 'ఆదాయ-వ్యయ లెక్కలు:' : 'Financial Ledger:'}
                        </span>{' '}
                        <span className="font-medium text-[#111827] font-mono-num">
                          {dataContext.hasFinancialRecords
                            ? isTe
                              ? `ఆదాయం ${formatINR(dataContext.totalIncome ?? 0)} · ఖర్చులు ${formatINR(dataContext.totalExpenses ?? 0)} · ${dataContext.isProfit ? 'లాభం' : 'నష్టం'} ${formatINR(Math.abs(dataContext.netProfitOrLoss ?? 0))} (${dataContext.recordCount} నమోదులు)`
                              : `Income ${formatINR(dataContext.totalIncome ?? 0)} · Expenses ${formatINR(dataContext.totalExpenses ?? 0)} · Net ${dataContext.isProfit ? 'Profit' : 'Loss'} ${formatINR(Math.abs(dataContext.netProfitOrLoss ?? 0))} (${dataContext.recordCount} entries)`
                            : isTe
                              ? 'ఇంకా లెక్కలు నమోదు చేయలేదు'
                              : 'Unavailable — no records logged (not treated as ₹0)'}
                        </span>
                      </div>
                    </div>
                    {typeof dataContext.ragChunksRetrieved === 'number' && (
                      <p className="text-[#14532D] font-medium">
                        {isTe
                          ? `సమాచార ఆధారాలు: ${dataContext.ragChunksRetrieved} ధృవీకరించిన పత్ర భాగాలు తీసుకున్నాము.`
                          : `RAG Retrieval: ${dataContext.ragChunksRetrieved} verified knowledge base excerpt(s) matched via pgvector.`}
                      </p>
                    )}
                    {dataContext.missingProfileFields.length > 0 && (
                      <p className="text-amber-800">
                        {isTe
                          ? `ఇవ్వాల్సిన వివరాలు: ${dataContext.missingProfileFields.join(', ')}.`
                          : `Missing details noted: ${dataContext.missingProfileFields.join(', ')}.`}
                      </p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <h3 className="text-sm font-semibold text-[#111827] mb-2.5">
                      {isTe ? 'ఈ వారం చేయాల్సిన పనులు' : 'Practical Steps This Week'}
                    </h3>
                    <ul className="space-y-2">
                      {result.actionableSteps.map((step, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-sm text-gray-700">
                          <CheckCircle2 className="w-4 h-4 text-[#166534] mt-0.5 shrink-0" />
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[#111827] mb-2.5">
                      {isTe
                        ? 'స్థానిక కస్టమర్లను పెంచుకునే మార్గాలు'
                        : 'Hyper-Local Customer Attraction Ideas'}
                    </h3>
                    <ul className="space-y-2">
                      {result.customerAttractionIdeas.map((idea, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-sm text-gray-700">
                          <CheckCircle2 className="w-4 h-4 text-[#14532D] mt-0.5 shrink-0" />
                          <span>{idea}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {result.dataAvailabilityNotes && result.dataAvailabilityNotes.length > 0 && (
                  <div className="p-3.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-gray-800 space-y-1">
                    <p className="font-semibold text-[#14532D]">
                      {isTe ? 'గమనించాల్సిన సమాచారం:' : 'Data Availability Notes:'}
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {result.dataAvailabilityNotes.map((note, idx) => (
                        <li key={idx}>{note}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
                  <ShieldAlert className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                  <span>{result.financialCaution}</span>
                </div>

                <GuidanceFeedbackCard
                  language={language}
                  moduleType="advisor"
                  guidanceSummary={result.headline || result.directAnswer.slice(0, 180)}
                />
              </div>

              {/* Knowledge Base Source Citations */}
              {ragSources.length > 0 && (
                <div className="bg-white border border-[#BBF7D0] rounded-xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#14532D] inline-flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>
                          {isTe
                            ? 'ధృవీకరించిన సమాచార ఆధారాలు (AI సలహా కంటే వేరుగా)'
                            : 'Verified Knowledge Base Citations (Separate from AI Text)'}
                        </span>
                      </p>
                      <h3 className="text-base font-semibold text-[#111827] mt-0.5">
                        {isTe
                          ? `ఉపయోగించిన పత్ర ఆధారాలు (${ragSources.length})`
                          : `Retrieved Knowledge Sources (${ragSources.length})`}
                      </h3>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {ragSources.map((src) => (
                      <div
                        key={src.chunkId}
                        className="p-4 rounded-lg border border-[#E2E8E5] bg-[#F6F8F7] flex flex-col justify-between gap-2"
                      >
                        <div className="space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-[#111827]">{src.title}</p>
                            <span className="text-[10px] font-mono-num font-semibold text-[#14532D] bg-[#DCFCE7] px-2 py-0.5 rounded shrink-0">
                              {Math.round(src.similarity * 100)}%
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-500">
                            {localizeSourceCategory(src.category, language)} · {src.sourceName}
                          </p>
                          <p className="text-xs text-gray-700 leading-relaxed line-clamp-3">
                            {src.excerpt}
                          </p>
                        </div>
                        <div className="pt-2 border-t border-[#E2E8E5] flex items-center justify-between text-[11px]">
                          <span className="text-gray-500 font-mono-num">
                            {isTe ? `తనిఖీ తేదీ: ${src.lastVerified}` : `Verified: ${src.lastVerified}`}
                          </span>
                          {src.sourceUrl && (
                            <a
                              href={src.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#14532D] font-semibold hover:underline inline-flex items-center gap-1"
                            >
                              <span>{isTe ? 'మూలం' : 'Source'}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Verified Official Scheme Reference Block */}
              {verifiedSchemes.length > 0 && (
                <div className="bg-white border border-[#BBF7D0] rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <p className="text-xs font-semibold text-[#166534] inline-flex items-center gap-1.5">
                        <Landmark className="w-3.5 h-3.5" />
                        <span>
                          {isTe ? 'ధృవీకరించిన ప్రభుత్వ జాబితా' : 'Verified Reference Catalog'}
                        </span>
                      </p>
                      <h3 className="text-base font-semibold text-[#111827] mt-0.5">
                        {isTe
                          ? 'మీకు ఉపయోగపడే ప్రభుత్వ పథకాలు'
                          : 'Relevant Official Government Schemes'}
                      </h3>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {verifiedSchemes.map((s) => (
                      <div
                        key={s.code}
                        className="p-4 rounded-lg border border-[#E2E8E5] bg-[#F6F8F7] flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <p className="text-xs font-semibold text-[#111827]">
                            {isTe || dataContext?.detectedLanguage === 'te'
                              ? s.nameTe || s.name
                              : s.name}
                          </p>
                          <p className="text-[11px] text-gray-600">{s.authority}</p>
                          <p className="text-xs font-medium text-[#166534]">{s.maxSupportAmount}</p>
                        </div>
                        <div className="pt-2 border-t border-[#E2E8E5] flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-gray-500 font-mono-num">
                            {isTe ? `తనిఖీ: ${s.lastVerified}` : `Verified: ${s.lastVerified}`}
                          </span>
                          <a
                            href={s.officialUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#14532D] hover:underline inline-flex items-center gap-1 font-semibold shrink-0"
                          >
                            <span>{isTe ? 'అధికారిక సైట్' : 'Official Site'}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* Saved Advisory History */}
          {history.length > 0 && (
            <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#111827]">
                  {isTe
                    ? `మీ పాత సలహాల జాబితా (${history.length})`
                    : `Your Private Advisory History (${history.length})`}
                </h3>
                <span className="text-xs text-gray-500">
                  {isTe
                    ? 'మీ అసలు ప్రశ్నలు & పూర్తి సమాధానాలు ఇక్కడ ఉంటాయి'
                    : 'Original questions preserved verbatim'}
                </span>
              </div>
              <div className="divide-y divide-[#E2E8E5]">
                {history.slice(0, 12).map((item) => {
                  const expanded = expandedHistoryId === item.id;
                  const parsed = expanded ? parseHistoryPayload(item) : null;
                  return (
                    <div key={item.id} className="py-3">
                      <button
                        type="button"
                        onClick={() => setExpandedHistoryId(expanded ? null : item.id)}
                        className="w-full text-left flex items-start justify-between gap-4 hover:bg-[#F6F8F7] p-2 -mx-2 rounded-lg transition-colors"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs text-gray-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-semibold text-gray-700">
                              {localizeModuleType(item.moduleType, language)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-[#14532D]">
                              {item.language === 'te' ? 'తెలుగు' : 'English'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {item.businessNameSnapshot ||
                                (isTe ? 'సాధారణ మోడ్' : 'General Mode')}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-num">
                              {formatDateLocalized(item.createdAt, language, true)}
                            </span>
                          </p>
                          <p className="text-sm font-medium text-[#111827]">{item.summary}</p>
                          <p className="text-xs text-gray-600">
                            {isTe ? 'ప్రశ్న: ' : 'Q: '}
                            {item.prompt}
                          </p>
                        </div>
                        {expanded ? (
                          <ChevronUp className="w-4 h-4 text-gray-400 shrink-0 mt-1" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-gray-400 shrink-0 mt-1" />
                        )}
                      </button>

                      {expanded && parsed && (
                        <div className="mt-3 p-4 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5] space-y-3 text-xs text-gray-700">
                          {parsed.directAnswer && (
                            <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-line">
                              {parsed.directAnswer}
                            </p>
                          )}
                          {Array.isArray(parsed.actionableSteps) &&
                            parsed.actionableSteps.length > 0 && (
                              <div>
                                <p className="font-semibold text-[#111827] mb-1">
                                  {isTe ? 'AI సూచించిన దశలు:' : 'AI Suggested Steps:'}
                                </p>
                                <ul className="list-disc pl-4 space-y-1">
                                  {parsed.actionableSteps.map((step, i) => (
                                    <li key={i}>{step}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          {Array.isArray(parsed.customerAttractionIdeas) &&
                            parsed.customerAttractionIdeas.length > 0 && (
                              <div>
                                <p className="font-semibold text-[#111827] mb-1">
                                  {isTe
                                    ? 'కస్టమర్లను పెంచుకునే మార్గాలు:'
                                    : 'Customer Attraction Ideas:'}
                                </p>
                                <ul className="list-disc pl-4 space-y-1">
                                  {parsed.customerAttractionIdeas.map((idea, i) => (
                                    <li key={i}>{idea}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          {Array.isArray(parsed.ragSources) && parsed.ragSources.length > 0 && (
                            <div className="pt-2 border-t border-[#E2E8E5]">
                              <p className="font-semibold text-[#14532D] mb-1">
                                {isTe ? 'ఉపయోగించిన ఆధారాలు:' : 'Cited Knowledge Base Sources:'}
                              </p>
                              <ul className="space-y-1">
                                {parsed.ragSources.map((r) => (
                                  <li key={r.chunkId} className="flex flex-wrap items-center gap-2">
                                    <span className="font-medium text-[#111827]">{r.title}</span>
                                    <span className="text-gray-500">
                                      ({r.sourceName}, {Math.round(r.similarity * 100)}%)
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {Array.isArray(parsed.verifiedSchemes) &&
                            parsed.verifiedSchemes.length > 0 && (
                              <div className="pt-2 border-t border-[#E2E8E5]">
                                <p className="font-semibold text-[#166534] mb-1">
                                  {isTe ? 'ప్రభుత్వ పథకాల ఆధారాలు:' : 'Verified Scheme Sources:'}
                                </p>
                                <ul className="space-y-1">
                                  {parsed.verifiedSchemes.map((s) => (
                                    <li key={s.code} className="flex flex-wrap items-center gap-2">
                                      <span className="font-medium text-[#111827]">
                                        {isTe ? s.nameTe || s.name : s.name}
                                      </span>
                                      <span className="font-mono-num text-gray-500">
                                        {isTe ? `తనిఖీ ${s.lastVerified}` : `Verified ${s.lastVerified}`}
                                      </span>
                                      <a
                                        href={s.officialUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[#14532D] hover:underline inline-flex items-center gap-0.5"
                                      >
                                        <span>{isTe ? 'లింక్' : 'Link'}</span>
                                        <ExternalLink className="w-3 h-3" />
                                      </a>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          {parsed.financialCaution && (
                            <p className="text-gray-500 italic">{parsed.financialCaution}</p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

