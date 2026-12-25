import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  Calculator,
  CheckCircle2,
  Compass,
  ExternalLink,
  Landmark,
  LifeBuoy,
  Loader2,
  MessageSquareText,
  Mic,
  Rocket,
  Save,
  ShieldAlert,
  Store,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { GuidanceFeedbackCard } from '../components/GuidanceFeedbackCard.tsx';
import { ImageWithFallback } from '../components/ImageWithFallback.tsx';
import {
  StartBusinessMicButton,
  StartBusinessVoiceSessionPanel,
} from '../components/StartBusinessVoiceInput.tsx';
import { authFetch } from '../lib/firebase.ts';
import {
  formatINR,
  localizeCategory,
  localizeFinancialCategory,
  localizeHealthRating,
  localizeSourceCategory,
} from '../lib/i18n.ts';
import type {
  RecoveryVoiceField,
  StartBusinessVoiceField,
  VoiceInputField,
} from '../lib/voiceFieldParser.ts';
import { FinancialManagementPage } from './FinancialAndLossPages.tsx';
import { SimulatorPage } from './SimulatorPage.tsx';
import type {
  AppPage,
  BusinessProfile,
  BusinessStage,
  FinancialRecord,
  FinancialSummary,
  ImprovementPlanItem,
  LanguageCode,
  RagSourceChunk,
  VerifiedSchemeSummary,
} from '../types/app.ts';

const BUSINESS_CATEGORIES = [
  'Tailoring & Apparel',
  'Grocery & Kirana',
  'Agri-Allied & Dairy',
  'Handicrafts & Handloom',
  'Small Manufacturing',
  'Food Processing & Bakery',
  'Local Services',
];

const CATEGORY_LABELS_TE: Record<string, string> = {
  'Tailoring & Apparel': 'టైలరింగ్ & వస్త్రాలు',
  'Grocery & Kirana': 'కిరాణా & జనరల్ స్టోర్',
  'Agri-Allied & Dairy': 'వ్యవసాయ అనుబంధ & పాడి పరిశ్రమ',
  'Handicrafts & Handloom': 'హస్తకళలు & చేనేత',
  'Small Manufacturing': 'చిన్న తరహా తయారీ',
  'Food Processing & Bakery': 'ఆహార ప్రాసెసింగ్ & బేకరీ',
  'Local Services': 'స్థానిక సేవలు',
};

function RagSourcesPanel({
  sources,
  language = 'en',
}: {
  sources: RagSourceChunk[];
  language?: LanguageCode;
}) {
  if (!sources || sources.length === 0) return null;
  const isTe = language === 'te';
  return (
    <div className="bg-white border border-[#BBF7D0] rounded-xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-[#14532D] inline-flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" />
            <span>
              {isTe
                ? 'ధృవీకరించబడిన నాలెడ్జ్ బేస్ ఆధారాలు'
                : 'Verified Knowledge Base Sources'}
            </span>
          </p>
          <h3 className="text-base font-semibold text-[#111827] mt-0.5">
            {isTe
              ? 'సమాధానం కోసం ఉపయోగించిన మూల పత్రాలు'
              : 'Retrieved Reference Documents Used for Grounding'}
          </h3>
        </div>
        <span className="text-xs text-gray-500">
          {isTe ? 'నమ్మకమైన ఆధారాల మ్యాచ్' : 'Semantic cosine match'}
        </span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sources.map((src) => (
          <div
            key={src.chunkId}
            className="p-4 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5] space-y-2 flex flex-col justify-between"
          >
            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-[#111827]">{src.title}</p>
                <span className="text-[11px] font-mono-num font-semibold text-[#14532D] bg-[#DCFCE7] px-2 py-0.5 rounded shrink-0">
                  {Math.round(src.similarity * 100)}% {isTe ? 'మ్యాచ్' : 'match'}
                </span>
              </div>
              <p className="text-[11px] text-gray-500">
                {localizeSourceCategory(src.category, language)} · {src.sourceName}
              </p>
              <p className="text-xs text-gray-700 leading-relaxed line-clamp-4">{src.excerpt}</p>
            </div>
            <div className="pt-2 border-t border-[#E2E8E5] flex items-center justify-between gap-2 text-[11px]">
              <span className="text-gray-500 font-mono-num">
                {isTe ? 'ధృవీకరణ:' : 'Verified:'} {src.lastVerified}
              </span>
              {src.sourceUrl ? (
                <a
                  href={src.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#14532D] font-semibold hover:underline inline-flex items-center gap-1"
                >
                  <span>{isTe ? 'మూలం' : 'Source'}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              ) : (
                <span className="text-gray-500">
                  {isTe ? 'వినియోగదారు పత్రం' : 'User document'}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* =========================================================================
 * Stage Selection Page ("Where Are You in Your Business Journey?")
 * ========================================================================= */
interface StageSelectPageProps {
  language: LanguageCode;
  currentStage: BusinessStage | null;
  onSelectStage: (stage: BusinessStage) => Promise<void>;
}

const STAGE_CARDS: Array<{
  stage: BusinessStage;
  tag: string;
  tagTe: string;
  title: string;
  titleTe: string;
  description: string;
  descriptionTe: string;
  image: string;
  cta: string;
  ctaTe: string;
  icon: typeof Rocket;
  features: string[];
  featuresTe: string[];
}> = [
  {
    stage: 'start',
    tag: 'Stage 1',
    tagTe: 'దశ 1',
    title: 'Start a Business',
    titleTe: 'వ్యాపారం ప్రారంభించండి',
    description:
      'Turn your local skills and available budget into a practical, well-structured business launch plan.',
    descriptionTe:
      'మీ స్థానిక నైపుణ్యాలు మరియు అందుబాటులో ఉన్న బడ్జెట్‌తో ఆచరణాత్మక వ్యాపార ప్రారంభ ప్రణాళికను రూపొందించండి.',
    image: '/src/assets/images/stage_start_planning_1798146071331.jpg',
    cta: 'Open Stage 1 Workspace',
    ctaTe: 'దశ 1 వర్క్‌స్పేస్ తెరవండి',
    icon: Rocket,
    features: [
      'Business idea analysis tailored to your village/district',
      'Local opportunity finder & demand framing',
      'Initial investment planning breakdown',
      'Structured business plan generator (save to account)',
      'Required tools, suppliers & skills checklist',
      'Key risk analysis before spending money',
      'Verified government scheme matching',
    ],
    featuresTe: [
      'మీ గ్రామం/జిల్లాకు అనుగుణంగా వ్యాపార ఆలోచన విశ్లేషణ',
      'స్థానిక అవకాశాలు & డిమాండ్ అంచనా',
      'ప్రారంభ పెట్టుబడి ప్రణాళిక విభజన',
      'బిజినెస్ ప్లాన్ జనరేటర్ (ఖాతాలో సేవ్ చేయండి)',
      'అవసరమైన పరికరాలు, సరఫరాదారులు & నైపుణ్యాలు',
      'పెట్టుబడికి ముందు ప్రధాన రిస్క్ విశ్లేషణ',
      'ధృవీకరించబడిన ప్రభుత్వ పథకాల మ్యాచింగ్',
    ],
  },
  {
    stage: 'running',
    tag: 'Stage 2',
    tagTe: 'దశ 2',
    title: 'Running a Business',
    titleTe: 'నడుస్తున్న వ్యాపారం',
    description:
      'Track daily income and expenses, understand profit margins, attract repeat customers, and plan steady growth.',
    descriptionTe:
      'రోజువారీ ఆదాయం మరియు ఖర్చులను ట్రాక్ చేయండి, లాభాల మార్జిన్లను అర్థం చేసుకోండి మరియు స్థిరమైన వృద్ధిని ప్రణాళిక చేయండి.',
    image: '/src/assets/images/hero_rural_enterprise_1797608784820.jpg',
    cta: 'Open Stage 2 Workspace',
    ctaTe: 'దశ 2 వర్క్‌స్పేస్ తెరవండి',
    icon: Store,
    features: [
      'Live business performance overview from your ledger',
      'Income, expense & savings tracking',
      'Monthly profit and margin analysis',
      'Hyper-local market & customer insights',
      'Practical low-cost growth suggestions',
      'Financial ledger & profit/loss tracking',
      'Grounded business improvement recommendations',
    ],
    featuresTe: [
      'మీ లెడ్జర్ నుండి ప్రత్యక్ష వ్యాపార పనితీరు సమీక్ష',
      'ఆదాయం, ఖర్చు & పొదుపు ట్రాకింగ్',
      'నెలవారీ లాభం మరియు మార్జిన్ విశ్లేషణ',
      'స్థానిక మార్కెట్ & కస్టమర్ అవగాహన',
      'తక్కువ ఖర్చుతో కూడిన వృద్ధి సూచనలు',
      'ఆర్థిక లెడ్జర్ & లాభ-నష్టాల ట్రాకింగ్',
      'ఆధారాలతో కూడిన మెరుగుదల సూచనలు',
    ],
  },
  {
    stage: 'loss',
    tag: 'Stage 3',
    tagTe: 'దశ 3',
    title: 'Business Facing Losses',
    titleTe: 'నష్టాలు ఎదుర్కొంటున్న వ్యాపారం',
    description:
      'Diagnose cost leaks and falling sales calmly, and build a clear step-by-step recovery checklist.',
    descriptionTe:
      'ఖర్చుల లీకేజీ మరియు తగ్గుతున్న అమ్మకాలను గుర్తించి, స్పష్టమైన దశలవారీ పునరుద్ధరణ చెక్‌లిస్ట్‌ను రూపొందించండి.',
    image: '/src/assets/images/stage_recovery_desk_1798146072130.jpg',
    cta: 'Open Stage 3 Workspace',
    ctaTe: 'దశ 3 వర్క్‌స్పేస్ తెరవండి',
    icon: LifeBuoy,
    features: [
      'Dedicated recovery assessment form',
      'Honest problem & cash-flow identification',
      'Expense breakdown & waste analysis',
      'Realistic risk assessment',
      'Cost management & supplier review plan',
      'Customer retention & alternative revenue ideas',
      '30-day step-by-step recovery checklist',
    ],
    featuresTe: [
      'ప్రత్యేక పునరుద్ధరణ అంచనా ఫారమ్',
      'సమస్యలు & నగదు ప్రవాహ గుర్తింపు',
      'ఖర్చుల విభజన & వృథా విశ్లేషణ',
      'వాస్తవిక రిస్క్ అంచనా',
      'ఖర్చుల నియంత్రణ & సరఫరాదారుల సమీక్ష',
      'కస్టమర్ నిలుపుదల & ప్రత్యామ్నాయ ఆదాయ ఆలోచనలు',
      '30-రోజుల దశలవారీ పునరుద్ధరణ చెక్‌లిస్ట్',
    ],
  },
];

export function StageSelectPage({ language, currentStage, onSelectStage }: StageSelectPageProps) {
  const [savingStage, setSavingStage] = useState<BusinessStage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isTe = language === 'te';

  const handleChoose = async (stage: BusinessStage) => {
    setSavingStage(stage);
    setError(null);
    try {
      await onSelectStage(stage);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'మీ వ్యాపార దశను సేవ్ చేయలేకపోయాము.'
            : 'Could not save your selected stage.',
      );
    } finally {
      setSavingStage(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 sm:p-8">
        <p className="text-xs font-semibold text-[#14532D] uppercase tracking-wide">
          {isTe ? 'వ్యక్తిగత వ్యాపార మార్గదర్శనం' : 'Personalized Workspace Setup'}
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111827] mt-1">
          {isTe
            ? 'మీరు మీ వ్యాపార ప్రయాణంలో ఏ దశలో ఉన్నారు?'
            : 'Where Are You in Your Business Journey?'}
        </h1>
        <p className="text-sm text-gray-600 mt-2 max-w-2xl">
          {isTe
            ? 'మీ ప్రస్తుత పరిస్థితికి సరిపోయే దశను ఎంచుకోండి. HopeSync మీ ఎంపికను సేవ్ చేసి మీ సలహా వర్క్‌స్పేస్ మరియు చెక్‌లిస్టులను అనుగుణంగా మారుస్తుంది. ఎప్పుడైనా దశను మార్చుకోవచ్చు.'
            : 'Choose the stage that best describes your current situation. HopeSync saves your choice and adapts your advisory workspace, checklists, and planning tools. You can switch stages anytime.'}
        </p>
        {error && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {STAGE_CARDS.map((card) => {
          const Icon = card.icon;
          const isActive = currentStage === card.stage;
          const isBusy = savingStage === card.stage;
          const feats = isTe ? card.featuresTe : card.features;

          return (
            <div
              key={card.stage}
              className={`bg-white rounded-xl border flex flex-col overflow-hidden transition-colors ${
                isActive ? 'border-[#14532D] ring-1 ring-[#14532D]' : 'border-[#E2E8E5]'
              }`}
            >
              <div className="aspect-[16/10] bg-gray-100 overflow-hidden relative">
                <ImageWithFallback
                  src={card.image}
                  alt={isTe ? card.titleTe : card.title}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="p-6 flex-1 flex flex-col">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D]">
                    <Icon className="w-4 h-4" />
                    <span>{isTe ? card.tagTe : card.tag}</span>
                  </span>
                  {isActive && (
                    <span className="text-[11px] font-semibold text-[#14532D] bg-[#DCFCE7] px-2 py-0.5 rounded">
                      {isTe ? 'ప్రస్తుత దశ' : 'Current Stage'}
                    </span>
                  )}
                </div>

                <h2 className="font-display text-xl font-bold text-[#111827] mt-2">
                  {isTe ? card.titleTe : card.title}
                </h2>
                <p className="text-sm text-gray-600 mt-1.5 leading-relaxed">
                  {isTe ? card.descriptionTe : card.description}
                </p>

                <ul className="mt-5 space-y-2 flex-1">
                  {feats.map((feat, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs text-gray-700">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#166534] mt-0.5 shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  disabled={savingStage !== null}
                  onClick={() => handleChoose(card.stage)}
                  className={`mt-6 w-full py-2.5 px-4 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 ${
                    isActive
                      ? 'bg-[#F0FDF4] text-[#14532D] border border-[#14532D] hover:bg-[#DCFCE7]'
                      : 'bg-[#14532D] text-white hover:bg-[#0F3F22]'
                  }`}
                >
                  {isBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>{isTe ? card.ctaTe : card.cta}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* =========================================================================
 * Stage 1: Start a Business Workspace
 * ========================================================================= */
interface StartPlanResult {
  planTitle: string;
  ideaAnalysis: string;
  opportunityHighlights: string[];
  investmentPlan: Array<{ item: string; estimatedShareNote: string; estimatedInr: number }>;
  requiredResources: string[];
  potentialRisks: string[];
  launchSteps: string[];
  executiveSummary: string;
  disclaimer: string;
}

interface StartBusinessPageProps {
  language: LanguageCode;
  profile: BusinessProfile | null;
  onNavigate: (page: AppPage) => void;
  onStartupSaved: () => Promise<void>;
  onPlanSaved: () => Promise<void>;
  isAuthenticated: boolean;
}

export function StartBusinessPage({
  language,
  profile,
  onNavigate,
  onStartupSaved,
  onPlanSaved,
  isAuthenticated,
}: StartBusinessPageProps) {
  const [businessName, setBusinessName] = useState(profile?.businessName ?? '');
  const [businessIdea, setBusinessIdea] = useState('');
  const [businessType, setBusinessType] = useState(profile?.category ?? BUSINESS_CATEGORIES[0]);
  const [location, setLocation] = useState(
    profile ? [profile.village, profile.district].filter(Boolean).join(', ') : '',
  );
  const [investmentBudget, setInvestmentBudget] = useState(
    profile && profile.startingBudget > 0 ? String(profile.startingBudget) : '',
  );
  const [expectedMonthlyRevenue, setExpectedMonthlyRevenue] = useState(
    profile && profile.monthlyTargetRevenue > 0 ? String(profile.monthlyTargetRevenue) : '',
  );
  const [skillsOrExperience, setSkillsOrExperience] = useState('');
  const [savingStartup, setSavingStartup] = useState(false);
  const [startupSavedMsg, setStartupSavedMsg] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isTe = language === 'te';
  const hydratedProfileKeyRef = useRef<string | null>(null);

  // Optional Voice Input state (scoped strictly to Start a Business)
  const [voiceLanguage, setVoiceLanguage] = useState<LanguageCode>(language);
  const [activeVoiceField, setActiveVoiceField] = useState<StartBusinessVoiceField | null>(null);
  const [voiceNonce, setVoiceNonce] = useState(0);
  const [voiceFilledFields, setVoiceFilledFields] = useState<StartBusinessVoiceField[]>([]);
  const [voiceConfirmedBeforeSave, setVoiceConfirmedBeforeSave] = useState(false);

  useEffect(() => {
    setVoiceLanguage(language);
  }, [language]);

  const voiceFieldLabels: Record<StartBusinessVoiceField, string> = {
    businessName: isTe ? 'వ్యాపార పేరు' : 'Business Name',
    businessType: isTe ? 'వ్యాపార వర్గం' : 'Business Category',
    location: isTe ? 'గ్రామం / మండలం / జిల్లా' : 'Business Location',
    investmentBudget: isTe ? 'ప్రారంభ పెట్టుబడి (₹)' : 'Investment Amount (₹)',
    expectedMonthlyRevenue: isTe ? 'అంచనా నెలవారీ ఆదాయం (₹)' : 'Expected Monthly Revenue (₹)',
    skillsOrExperience: isTe ? 'నైపుణ్యాలు / అనుభవం' : 'Skills / Prior Experience',
    businessIdea: isTe ? 'వ్యాపార వివరణ / ఆలోచన' : 'Business Description',
  };

  const openVoiceForField = (field: StartBusinessVoiceField) => {
    setError(null);
    setActiveVoiceField(field);
    setVoiceNonce((n) => n + 1);
  };

  const handleConfirmVoiceField = (field: VoiceInputField, value: string) => {
    if (field === 'businessName') setBusinessName(value);
    else if (field === 'businessType') setBusinessType(value);
    else if (field === 'location') setLocation(value);
    else if (field === 'investmentBudget') setInvestmentBudget(value);
    else if (field === 'expectedMonthlyRevenue') setExpectedMonthlyRevenue(value);
    else if (field === 'skillsOrExperience') setSkillsOrExperience(value);
    else if (field === 'businessIdea') setBusinessIdea(value);

    setVoiceFilledFields((prev) =>
      prev.includes(field as StartBusinessVoiceField)
        ? prev
        : [...prev, field as StartBusinessVoiceField],
    );
    setVoiceConfirmedBeforeSave(false);
    setActiveVoiceField(null);
    setError(null);
  };

  useEffect(() => {
    if (!profile) return;
    const key = `${profile.id ?? ''}:${profile.updatedAt ?? ''}`;
    if (hydratedProfileKeyRef.current === key) return;
    hydratedProfileKeyRef.current = key;
    if (profile.businessName) setBusinessName(profile.businessName);
    if (profile.category) setBusinessType(profile.category);
    const loc = [profile.village, profile.district].filter(Boolean).join(', ');
    if (loc) setLocation(loc);
    setInvestmentBudget(profile.startingBudget > 0 ? String(profile.startingBudget) : '');
    setExpectedMonthlyRevenue(
      profile.monthlyTargetRevenue > 0 ? String(profile.monthlyTargetRevenue) : '',
    );
  }, [profile]);
  const [result, setResult] = useState<{
    plan: StartPlanResult;
    matchedSchemes: VerifiedSchemeSummary[];
    ragSources: RagSourceChunk[];
    generatedLanguage: LanguageCode;
  } | null>(null);
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [savingPlan, setSavingPlan] = useState(false);
  const [planSavedMsg, setPlanSavedMsg] = useState<string | null>(null);
  const inFlightRef = useRef(false);
  const translateInFlightRef = useRef(false);
  const localizedCacheRef = useRef<
    Partial<
      Record<
        LanguageCode,
        {
          plan: StartPlanResult;
          matchedSchemes: VerifiedSchemeSummary[];
          ragSources: RagSourceChunk[];
          generatedLanguage: LanguageCode;
        }
      >
    >
  >({});

  const translateCurrentBundle = async (targetLang: LanguageCode) => {
    if (!result) return;
    const cached = localizedCacheRef.current[targetLang];
    if (cached) {
      setTranslateError(null);
      setResult(cached);
      return;
    }
    if (!isAuthenticated || translateInFlightRef.current || inFlightRef.current) return;
    translateInFlightRef.current = true;
    setTranslating(true);
    setTranslateError(null);
    try {
      const res = await authFetch('/api/stage/start/translate', {
        method: 'POST',
        body: JSON.stringify({
          plan: result.plan,
          matchedSchemes: result.matchedSchemes,
          ragSources: result.ragSources,
          targetLanguage: targetLang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error ||
            (targetLang === 'te'
              ? 'ప్రణాళిక మరియు సమాచార ఆధారాలను తెలుగులోకి అనువదించలేకపోయాము.'
              : 'Could not translate the plan into English.'),
        );
      }
      const translatedBundle = {
        plan: data.plan as StartPlanResult,
        matchedSchemes: (data.matchedSchemes ?? result.matchedSchemes) as VerifiedSchemeSummary[],
        ragSources: (data.ragSources ?? result.ragSources) as RagSourceChunk[],
        generatedLanguage: (data.language === 'te' ? 'te' : 'en') as LanguageCode,
      };
      localizedCacheRef.current[translatedBundle.generatedLanguage] = translatedBundle;
      setResult(translatedBundle);
    } catch (err) {
      setTranslateError(
        err instanceof Error
          ? err.message
          : targetLang === 'te'
            ? 'అనువాదం విఫలమైంది. దయచేసి మళ్లీ ప్రయత్నించండి.'
            : 'Translation failed. Please try again.',
      );
    } finally {
      translateInFlightRef.current = false;
      setTranslating(false);
    }
  };

  useEffect(() => {
    if (!result) return;
    if (result.generatedLanguage === language) {
      setTranslateError(null);
      return;
    }
    const cached = localizedCacheRef.current[language];
    if (cached) {
      setTranslateError(null);
      setResult(cached);
      return;
    }
    if (isAuthenticated && !running && !translateInFlightRef.current) {
      void translateCurrentBundle(language);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, result?.generatedLanguage]);

  const handleSaveStartupDetails = async () => {
    if (!isAuthenticated) {
      onNavigate('login');
      return;
    }
    if (savingStartup) return;
    setError(null);
    setStartupSavedMsg(null);
    if (!businessName.trim()) {
      setError(
        isTe
          ? 'దయచేసి మీ వ్యాపార పేరును నమోదు చేయండి.'
          : 'Please enter your business name.',
      );
      return;
    }
    if (!location.trim()) {
      setError(
        isTe
          ? 'దయచేసి గ్రామం లేదా జిల్లా పేరును నమోదు చేయండి.'
          : 'Please enter your village or district.',
      );
      return;
    }
    const parsedInvestment = investmentBudget.trim() === '' ? 0 : Number(investmentBudget);
    const parsedExpectedRev =
      expectedMonthlyRevenue.trim() === '' ? 0 : Number(expectedMonthlyRevenue);
    if (!Number.isFinite(parsedInvestment) || parsedInvestment < 0) {
      setError(
        isTe
          ? 'పెట్టుబడి మొత్తం 0 లేదా అంతకంటే ఎక్కువ ఉండాలి.'
          : 'Investment amount must be 0 or greater.',
      );
      return;
    }
    if (!Number.isFinite(parsedExpectedRev) || parsedExpectedRev < 0) {
      setError(
        isTe
          ? 'అంచనా నెలవారీ ఆదాయం 0 లేదా అంతకంటే ఎక్కువ ఉండాలి.'
          : 'Expected monthly revenue must be 0 or greater.',
      );
      return;
    }
    if (voiceFilledFields.length > 0 && !voiceConfirmedBeforeSave) {
      setError(
        isTe
          ? 'సేవ్ చేసే ముందు దయచేసి వాయిస్ ద్వారా నమోదైన వివరాలను సరిచూసి నిర్ధారించండి.'
          : 'Please review and confirm the voice-entered text before saving.',
      );
      return;
    }
    setSavingStartup(true);
    try {
      const res = await authFetch('/api/stage/start/profile', {
        method: 'PUT',
        body: JSON.stringify({
          businessName: businessName.trim(),
          businessType,
          location: location.trim(),
          investmentBudgetInr: parsedInvestment,
          expectedMonthlyRevenueInr: parsedExpectedRev,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error ||
            (isTe
              ? 'ప్రారంభ వ్యాపార వివరాలను సేవ్ చేయలేకపోయాము.'
              : 'Could not save startup details.'),
        );
      }
      setStartupSavedMsg(
        isTe
          ? 'ప్రారంభ వ్యాపార వివరాలు సేవ్ అయ్యాయి (ప్రణాళిక డేటా మాత్రమే — వాస్తవ ఆదాయం/ఖర్చులలో కలపబడలేదు).'
          : 'Startup details saved as planning data only — not recorded as actual income or expenses.',
      );
      setVoiceFilledFields([]);
      setVoiceConfirmedBeforeSave(false);
      await onStartupSaved();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'ప్రారంభ వ్యాపార వివరాలను సేవ్ చేయలేకపోయాము.'
            : 'Could not save startup details.',
      );
    } finally {
      setSavingStartup(false);
    }
  };

  const runAnalysis = async (targetLang: LanguageCode) => {
    if (!isAuthenticated) {
      onNavigate('login');
      return;
    }
    if (voiceFilledFields.length > 0 && !voiceConfirmedBeforeSave) {
      setError(
        isTe
          ? 'ప్రణాళికను సేవ్ చేసి రూపొందించే ముందు దయచేసి వాయిస్ ద్వారా నమోదైన వివరాలను నిర్ధారించండి.'
          : 'Please review and confirm the voice-entered text before saving and generating your launch plan.',
      );
      return;
    }
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setRunning(true);
    setError(null);
    setTranslateError(null);
    setPlanSavedMsg(null);
    setStartupSavedMsg(null);
    try {
      const res = await authFetch('/api/stage/start/analyze', {
        method: 'POST',
        body: JSON.stringify({
          businessName: businessName.trim(),
          businessIdea,
          businessType,
          location,
          investmentBudgetInr: Number(investmentBudget) || 0,
          expectedMonthlyRevenueInr: Number(expectedMonthlyRevenue) || 0,
          skillsOrExperience,
          language: targetLang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error ||
            (targetLang === 'te'
              ? 'వ్యాపార ప్రణాళికను రూపొందించలేకపోయాము.'
              : 'Could not generate business plan.'),
        );
      }
      const nextBundle = {
        plan: data.plan as StartPlanResult,
        matchedSchemes: (data.matchedSchemes ?? []) as VerifiedSchemeSummary[],
        ragSources: (data.ragSources ?? []) as RagSourceChunk[],
        generatedLanguage: (data.language === 'te' ? 'te' : 'en') as LanguageCode,
      };
      localizedCacheRef.current = { [nextBundle.generatedLanguage]: nextBundle };
      setResult(nextBundle);
      await onStartupSaved();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : targetLang === 'te'
            ? 'వ్యాపార ఆలోచనను విశ్లేషించలేకపోయాము.'
            : 'Failed to analyze business idea.',
      );
    } finally {
      inFlightRef.current = false;
      setRunning(false);
    }
  };

  const handleAnalyze = async (e: FormEvent) => {
    e.preventDefault();
    await runAnalysis(language);
  };

  const handleSavePlan = async () => {
    if (!result || savingPlan) return;
    setSavingPlan(true);
    setError(null);
    try {
      const res = await authFetch('/api/plans', {
        method: 'POST',
        body: JSON.stringify({
          stage: 'start',
          title: result.plan.planTitle,
          businessType,
          location,
          investmentInr: Number(investmentBudget) || 0,
          summary: result.plan.executiveSummary,
          contentJson: JSON.stringify({
            ...result.plan,
            matchedSchemes: result.matchedSchemes,
            ragSources: result.ragSources,
          }),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save plan.');
      setPlanSavedMsg(
        isTe
          ? 'వ్యాపార ప్రణాళిక మీ డ్యాష్‌బోర్డ్‌లో సేవ్ చేయబడింది.'
          : 'Business plan saved to your Dashboard.',
      );
      await onPlanSaved();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'వ్యాపార ప్రణాళికను సేవ్ చేయలేకపోయాము.'
            : 'Could not save business plan.',
      );
    } finally {
      setSavingPlan(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#14532D] inline-flex items-center gap-1.5">
            <Rocket className="w-3.5 h-3.5" />
            <span>{isTe ? 'దశ 1 · వ్యాపారం ప్రారంభించండి' : 'Stage 1 · Start a Business'}</span>
          </p>
          <h1 className="font-display text-2xl font-bold text-[#111827] mt-1">
            {isTe ? 'కొత్త వ్యాపార ప్రణాళిక & విశ్లేషణ' : 'Business Idea & Launch Planner'}
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            {isTe
              ? 'మీ వ్యాపార ఆలోచనను విశ్లేషించండి, ప్రారంభ పెట్టుబడి బడ్జెట్‌ను ప్రణాళిక చేయండి, రిస్క్‌లను గుర్తించండి మరియు ధృవీకరించిన ప్రభుత్వ పథకాలను పొందండి.'
              : 'Analyze your business idea, organize your startup investment budget, identify risks, and match official schemes grounded in the HopeSync knowledge base.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('schemes')}
          className="px-4 py-2 rounded-lg border border-[#E2E8E5] hover:bg-[#F0FDF4] text-xs font-semibold text-[#14532D] inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Landmark className="w-4 h-4" />
          <span>{isTe ? 'ప్రభుత్వ పథకాలను చూడండి' : 'Browse Scheme Finder'}</span>
        </button>
      </div>

      <form
        onSubmit={handleAnalyze}
        className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#111827]">
              {isTe ? 'మీరు ప్రారంభించాలనుకునే వ్యాపారాన్ని వివరించండి' : 'Describe Your Planned Business'}
            </h2>
            <p className="text-xs text-gray-500 mt-0.5 inline-flex items-center gap-1.5">
              <Mic className="w-3.5 h-3.5 text-[#14532D] shrink-0" />
              <span>
                {isTe
                  ? 'ప్రతి బాక్స్ పక్కన ఉన్న మైక్ నొక్కి ఇంగ్లీష్ లేదా తెలుగులో మాట్లాడవచ్చు (ఐచ్ఛికం — టైప్ కూడా చేయవచ్చు).'
                  : 'Optional: tap the microphone beside any field to speak in English or Telugu, or type normally.'}
              </span>
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] p-1 text-[11px] font-semibold shrink-0">
            <span className="px-1.5 text-[#14532D]">
              {isTe ? 'వాయిస్ భాష:' : 'Voice:'}
            </span>
            <button
              type="button"
              onClick={() => setVoiceLanguage('en')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                voiceLanguage === 'en'
                  ? 'bg-[#14532D] text-white'
                  : 'text-gray-700 hover:bg-white'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setVoiceLanguage('te')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                voiceLanguage === 'te'
                  ? 'bg-[#14532D] text-white'
                  : 'text-gray-700 hover:bg-white'
              }`}
            >
              తెలుగు
            </button>
          </div>
        </div>

        {activeVoiceField && (
          <StartBusinessVoiceSessionPanel
            activeField={activeVoiceField}
            fieldLabel={voiceFieldLabels[activeVoiceField]}
            uiLanguage={language}
            voiceLanguage={voiceLanguage}
            onChangeVoiceLanguage={setVoiceLanguage}
            isAuthenticated={isAuthenticated}
            categoryLabelsTe={CATEGORY_LABELS_TE}
            onConfirmValue={handleConfirmVoiceField}
            onClose={() => setActiveVoiceField(null)}
            autoStartNonce={voiceNonce}
          />
        )}

        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        {startupSavedMsg && (
          <div className="p-3.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-sm text-[#14532D] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{startupSavedMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {isTe ? 'వ్యాపార పేరు *' : 'Business Name *'}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder={isTe ? 'ఉదా: లక్ష్మీ టైలరింగ్ షాప్' : 'e.g., Lakshmi Tailoring Shop'}
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
              <StartBusinessMicButton
                active={activeVoiceField === 'businessName'}
                language={language}
                fieldLabel={voiceFieldLabels.businessName}
                onClick={() => openVoiceForField('businessName')}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {isTe ? 'వ్యాపార వర్గం *' : 'Business Category *'}
            </label>
            <div className="flex items-center gap-2">
              <select
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              >
                {BUSINESS_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {isTe ? CATEGORY_LABELS_TE[cat] ?? cat : cat}
                  </option>
                ))}
              </select>
              <StartBusinessMicButton
                active={activeVoiceField === 'businessType'}
                language={language}
                fieldLabel={voiceFieldLabels.businessType}
                onClick={() => openVoiceForField('businessType')}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {isTe ? 'గ్రామం / మండలం / జిల్లా *' : 'Village / Mandal / District *'}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder={isTe ? 'ఉదా: మంగళగిరి, గుంటూరు' : 'e.g., Mangalagiri, Guntur'}
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
              <StartBusinessMicButton
                active={activeVoiceField === 'location'}
                language={language}
                fieldLabel={voiceFieldLabels.location}
                onClick={() => openVoiceForField('location')}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {isTe ? 'ప్రారంభ పెట్టుబడి బడ్జెట్ (₹)' : 'Startup Investment Budget (₹)'}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                value={investmentBudget}
                onChange={(e) => setInvestmentBudget(e.target.value)}
                placeholder="0"
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
              <StartBusinessMicButton
                active={activeVoiceField === 'investmentBudget'}
                language={language}
                fieldLabel={voiceFieldLabels.investmentBudget}
                onClick={() => openVoiceForField('investmentBudget')}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {isTe ? 'అంచనా నెలవారీ ఆదాయం (₹)' : 'Expected Monthly Revenue (₹)'}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                value={expectedMonthlyRevenue}
                onChange={(e) => setExpectedMonthlyRevenue(e.target.value)}
                placeholder="0"
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
              <StartBusinessMicButton
                active={activeVoiceField === 'expectedMonthlyRevenue'}
                language={language}
                fieldLabel={voiceFieldLabels.expectedMonthlyRevenue}
                onClick={() => openVoiceForField('expectedMonthlyRevenue')}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {isTe ? 'నైపుణ్యాలు / మునుపటి అనుభవం' : 'Skills / Prior Experience'}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={skillsOrExperience}
                onChange={(e) => setSkillsOrExperience(e.target.value)}
                placeholder={isTe ? 'ఉదా: 2 ఏళ్ల టైలరింగ్ అనుభవం' : 'e.g., 2 yrs home tailoring'}
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
              <StartBusinessMicButton
                active={activeVoiceField === 'skillsOrExperience'}
                language={language}
                fieldLabel={voiceFieldLabels.skillsOrExperience}
                onClick={() => openVoiceForField('skillsOrExperience')}
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            {isTe ? 'మీ వ్యాపార ఆలోచన (తెలుగు లేదా ఇంగ్లీష్) *' : 'Your Business Idea (English or Telugu) *'}
          </label>
          <div className="flex items-start gap-2">
            <textarea
              required
              rows={3}
              value={businessIdea}
              onChange={(e) => setBusinessIdea(e.target.value)}
              placeholder={
                isTe
                  ? 'ఉదా: గ్రామం బస్టాండ్ దగ్గర 3 సమీప గ్రామాల కోసం చిన్న లేడీస్ టైలరింగ్ మరియు స్కూల్ యూనిఫాం కుట్టు షాప్ ప్రారంభించాలనుకుంటున్నాను...'
                  : 'e.g., I want to open a small ladies tailoring and school uniform stitching shop near the village bus stand serving 3 nearby villages...'
              }
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
            <StartBusinessMicButton
              active={activeVoiceField === 'businessIdea'}
              language={language}
              fieldLabel={voiceFieldLabels.businessIdea}
              onClick={() => openVoiceForField('businessIdea')}
            />
          </div>
        </div>

        {voiceFilledFields.length > 0 && (
          <label className="flex items-start gap-2.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] px-3.5 py-2.5 text-xs text-[#14532D] cursor-pointer">
            <input
              type="checkbox"
              checked={voiceConfirmedBeforeSave}
              onChange={(e) => {
                setVoiceConfirmedBeforeSave(e.target.checked);
                if (e.target.checked) setError(null);
              }}
              className="mt-0.5 h-4 w-4 rounded border-[#14532D] text-[#14532D] focus:ring-[#14532D]"
            />
            <span>
              {isTe
                ? `నేను వాయిస్ ద్వారా నమోదు చేసిన వివరాలను (${voiceFilledFields.map((f) => voiceFieldLabels[f]).join(', ')}) సరిచూశాను మరియు సేవ్ చేయడానికి నిర్ధారిస్తున్నాను.`
                : `I have reviewed and confirm the voice-entered text for: ${voiceFilledFields.map((f) => voiceFieldLabels[f]).join(', ')}.`}
            </span>
          </label>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-gray-500 max-w-xl">
            {isTe
              ? 'ఈ ప్రారంభ పెట్టుబడి & అంచనా ఆదాయం ప్రణాళిక కోసం మాత్రమే సేవ్ చేయబడతాయి — వీటిని వాస్తవ ఆదాయం లేదా ఖర్చులుగా లెక్కించము.'
              : 'Startup investment and expected revenue are saved as planning data only — never treated as actual income or expenses.'}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={savingStartup}
              onClick={() => void handleSaveStartupDetails()}
              className="px-4 py-2.5 rounded-lg bg-[#F0FDF4] hover:bg-[#DCFCE7] border border-[#BBF7D0] disabled:opacity-50 text-[#14532D] text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
            >
              {savingStartup ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>
                {savingStartup
                  ? isTe
                    ? 'సేవ్ అవుతోంది...'
                    : 'Saving...'
                  : isTe
                    ? 'ప్రారంభ వివరాలు సేవ్ చేయండి'
                    : 'Save Startup Details'}
              </span>
            </button>
            <button
              type="submit"
              disabled={running || businessIdea.trim().length < 5}
              className="px-5 py-2.5 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
            >
              {running && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {running
                  ? isTe
                    ? 'వ్యాపార ప్రణాళిక రూపొందుతోంది...'
                    : 'Generating Business Plan...'
                  : isTe
                    ? 'ప్రారంభ ప్రణాళికను రూపొందించండి'
                    : 'Generate Launch Plan'}
              </span>
            </button>
          </div>
        </div>
      </form>

      {result && (
        <div className="space-y-6">
          {(translating || result.generatedLanguage !== language) && (
            <div className="p-3.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] flex flex-wrap items-center justify-between gap-3 text-xs text-[#14532D]">
              <span className="inline-flex items-center gap-2">
                {translating && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                <span>
                  {translating
                    ? isTe
                      ? 'ప్రణాళిక, ప్రభుత్వ పథకాలు మరియు సమాచార ఆధారాలను తెలుగులోకి అనువదిస్తున్నాము...'
                      : 'Translating launch plan, schemes, and reference sources into English...'
                    : translateError
                      ? translateError
                      : isTe
                        ? 'ఈ ప్రణాళిక ఇంగ్లీషులో రూపొందించబడింది. తెలుగులో చూడటానికి అనువదించండి.'
                        : 'This plan was generated in Telugu. Translate to view it in English.'}
                </span>
              </span>
              {!translating && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={running || translating}
                    onClick={() => void translateCurrentBundle(language)}
                    className="px-3 py-1.5 rounded-md bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 text-white font-semibold whitespace-nowrap"
                  >
                    {isTe ? 'తెలుగులోకి అనువదించండి' : 'Translate to English'}
                  </button>
                  <button
                    type="button"
                    disabled={running || translating}
                    onClick={() => void runAnalysis(language)}
                    className="px-3 py-1.5 rounded-md border border-[#14532D] text-[#14532D] hover:bg-[#DCFCE7] disabled:opacity-50 font-semibold whitespace-nowrap"
                  >
                    {isTe ? 'మళ్ళీ రూపొందించండి' : 'Regenerate'}
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[#E2E8E5]">
              <div>
                <p className="text-xs font-semibold text-[#14532D]">
                  {isTe ? 'రూపొందించిన దశ 1 ప్రణాళిక' : 'Generated Stage 1 Plan'}
                </p>
                <h2 className="font-display text-xl font-bold text-[#111827] mt-1">
                  {result.plan.planTitle}
                </h2>
                <p className="text-sm text-gray-600 mt-1.5 leading-relaxed">
                  {result.plan.executiveSummary}
                </p>
              </div>
              <div className="shrink-0 flex flex-col items-end gap-2">
                <button
                  type="button"
                  disabled={savingPlan || Boolean(planSavedMsg)}
                  onClick={handleSavePlan}
                  className="px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-70 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                >
                  {planSavedMsg ? (
                    <>
                      <BookmarkCheck className="w-4 h-4" />
                      <span>{isTe ? 'డ్యాష్‌బోర్డ్‌లో సేవ్ చేయబడింది' : 'Saved to Dashboard'}</span>
                    </>
                  ) : savingPlan ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{isTe ? 'సేవ్ అవుతోంది...' : 'Saving...'}</span>
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="w-4 h-4" />
                      <span>{isTe ? 'వ్యాపార ప్రణాళిక సేవ్ చేయండి' : 'Save Business Plan'}</span>
                    </>
                  )}
                </button>
                {planSavedMsg && (
                  <button
                    type="button"
                    onClick={() => onNavigate('dashboard')}
                    className="text-xs text-[#14532D] font-medium hover:underline"
                  >
                    {isTe ? 'సేవ్ చేసిన ప్రణాళికలు చూడండి →' : 'View Saved Plans →'}
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="p-4 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5]">
                <h3 className="text-sm font-semibold text-[#111827] mb-2">
                  {isTe ? 'ఆలోచన విశ్లేషణ' : 'Idea Analysis'}
                </h3>
                <p className="text-sm text-gray-700 leading-relaxed">{result.plan.ideaAnalysis}</p>
              </div>
              <div className="p-4 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0]">
                <h3 className="text-sm font-semibold text-[#14532D] mb-2">
                  {isTe ? 'స్థానిక అవకాశాల ముఖ్యాంశాలు' : 'Local Opportunity Highlights'}
                </h3>
                <ul className="space-y-1.5 text-sm text-gray-800 list-disc pl-4">
                  {result.plan.opportunityHighlights.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Initial Investment Plan Table */}
            <div>
              <h3 className="text-sm font-semibold text-[#111827] mb-2.5">
                {isTe ? 'ప్రారంభ పెట్టుబడి ప్రణాళిక అంచనా (మొత్తం బడ్జెట్: ' : 'Initial Investment Planning Estimate (Total Budget: '}
                <span className="font-mono-num">{formatINR(Number(investmentBudget) || 0)}</span>)
              </h3>
              <div className="overflow-x-auto border border-[#E2E8E5] rounded-lg">
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="bg-[#F6F8F7] border-b border-[#E2E8E5] text-xs text-gray-600">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">
                        {isTe ? 'బడ్జెట్ అంశం' : 'Budget Item'}
                      </th>
                      <th className="py-2.5 px-4 font-semibold">
                        {isTe ? 'ప్రణాళిక ఆధారం' : 'Planning Basis'}
                      </th>
                      <th className="py-2.5 px-4 text-right font-semibold">
                        {isTe ? 'అంచనా మొత్తం' : 'Estimated Amount'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8E5]">
                    {result.plan.investmentPlan.map((row, i) => (
                      <tr key={i} className="hover:bg-[#F6F8F7]/60">
                        <td className="py-2.5 px-4 font-medium text-[#111827]">{row.item}</td>
                        <td className="py-2.5 px-4 text-xs text-gray-600">
                          {row.estimatedShareNote}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-num font-semibold text-[#14532D] whitespace-nowrap">
                          {formatINR(row.estimatedInr)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <h3 className="text-sm font-semibold text-[#111827] mb-2">
                  {isTe ? 'అవసరమైన వనరులు' : 'Required Resources'}
                </h3>
                <ul className="space-y-1.5 text-xs text-gray-700 list-disc pl-4">
                  {result.plan.requiredResources.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#111827] mb-2">
                  {isTe ? 'సంభావ్య రిస్క్‌లు' : 'Potential Risks'}
                </h3>
                <ul className="space-y-1.5 text-xs text-gray-700 list-disc pl-4">
                  {result.plan.potentialRisks.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#111827] mb-2">
                  {isTe ? 'ప్రారంభ దశలు' : 'Launch Steps'}
                </h3>
                <ol className="space-y-1.5 text-xs text-gray-700 list-decimal pl-4">
                  {result.plan.launchSteps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
              <span>{result.plan.disclaimer}</span>
            </div>

            <GuidanceFeedbackCard
              language={language}
              moduleType="start_plan"
              guidanceSummary={result.plan.planTitle}
            />
          </div>

          {result.matchedSchemes.length > 0 && (
            <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-[#111827] inline-flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-[#14532D]" />
                  <span>
                    {isTe
                      ? 'సంబంధిత ధృవీకరించబడిన ప్రభుత్వ పథకాలు'
                      : 'Relevant Verified Government Schemes'}
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('schemes')}
                  className="text-xs font-semibold text-[#14532D] hover:underline"
                >
                  {isTe ? 'అన్ని పథకాలను పోల్చండి →' : 'Compare All Schemes →'}
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {result.matchedSchemes.map((s) => (
                  <div
                    key={s.code}
                    className="p-4 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5] space-y-2"
                  >
                    <p className="text-sm font-semibold text-[#111827]">
                      {isTe && !/[\u0C00-\u0C7F]/.test(s.name) ? s.nameTe || s.name : s.name}
                    </p>
                    <p className="text-xs text-gray-600">{s.authority}</p>
                    <p className="text-xs font-semibold text-[#166534]">{s.maxSupportAmount}</p>
                    <div className="pt-2 border-t border-[#E2E8E5] flex items-center justify-between text-[11px]">
                      <span className="text-gray-500 font-mono-num">
                        {isTe ? 'ధృవీకరణ' : 'Verified'} {s.lastVerified}
                      </span>
                      <a
                        href={s.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#14532D] font-semibold hover:underline inline-flex items-center gap-1"
                      >
                        <span>{isTe ? 'పోర్టల్' : 'Portal'}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <RagSourcesPanel sources={result.ragSources} language={language} />
        </div>
      )}
    </div>
  );
}

/* =========================================================================
 * Stage 2: Running a Business Dashboard
 * ========================================================================= */
interface RunningBusinessPageProps {
  language: LanguageCode;
  profile: BusinessProfile | null;
  records: FinancialRecord[];
  summary: FinancialSummary;
  expectedWorkingDays: number;
  plans: ImprovementPlanItem[];
  isAuthenticated: boolean;
  onAddRecord: (data: {
    recordType: 'income' | 'expense' | 'savings';
    category: string;
    amount: string;
    description: string;
    recordDate: string;
    workingDays?: number;
    month?: string | null;
  }) => Promise<void>;
  onUpdateRecord: (
    id: number,
    data: {
      recordType: 'income' | 'expense' | 'savings';
      category: string;
      amount: string;
      description: string;
      recordDate: string;
      workingDays?: number;
      month?: string | null;
    },
  ) => Promise<void>;
  onDeleteRecord: (id: number, workingDays?: number, month?: string | null) => Promise<void>;
  onChangeWorkingDays: (workingDays: number, month?: string | null) => Promise<void>;
  onChangePredictionMonth: (month: string | null, workingDays: number) => Promise<void>;
  onAskAiAboutFinances: (prompt: string) => void;
  onNavigate: (page: AppPage) => void;
}

export function RunningBusinessPage({
  language,
  profile,
  records,
  summary,
  expectedWorkingDays,
  plans,
  isAuthenticated,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  onChangeWorkingDays,
  onChangePredictionMonth,
  onAskAiAboutFinances,
  onNavigate,
}: RunningBusinessPageProps) {
  const isTe = language === 'te';
  const hasRecords = summary.recordCount > 0;
  const completedCount = plans.filter((p) => p.status === 'completed').length;

  const buildFinanceAdvisorPrompt = () => {
    if (isTe) {
      if (hasRecords) {
        return `నా వ్యాపార ఆదాయం ${formatINR(summary.totalIncome)}, ఖర్చులు ${formatINR(summary.totalExpenses)}, నికర ${summary.isProfit ? 'లాభం' : 'నష్టం'} ${formatINR(Math.abs(summary.netProfitOrLoss))} (${summary.recordCount} లెక్కలు). నా వ్యాపార ఆర్థిక రికార్డుల ఆధారంగా ఖర్చులు తగ్గించుకుని లాభం పెంచుకోవడానికి సులభమైన సలహాలు ఇవ్వండి.`;
      }
      return 'నా వద్ద ఇంకా రోజువారీ ఆదాయం మరియు ఖర్చుల నమోదులు లేవు. ముందుగా నేను ఏ విధంగా రోజువారీ లెక్కలు నమోదు చేయాలో చెప్పండి మరియు వాస్తవ లెక్కలు లేకుండా లాభం గురించి అంచనాలు వేయవద్దు.';
    }
    if (hasRecords) {
      return `Based on my business financial records (${summary.recordCount} entries: total income ${formatINR(summary.totalIncome)}, total expenses ${formatINR(summary.totalExpenses)}, net ${summary.isProfit ? 'profit' : 'loss'} ${formatINR(Math.abs(summary.netProfitOrLoss))}), analyze my business performance and suggest practical ways to reduce expenses and grow profit.`;
    }
    return 'I have not logged any daily income or expense records yet. Please remind me to enter daily income and expenses first before analyzing profit, and guide me on simple daily bookkeeping for my business.';
  };

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const [health, setHealth] = useState<{
    hasFinancialData: boolean;
    score: number | null;
    rating: string;
    pillars: Array<{
      key: string;
      label: string;
      labelTe: string;
      score: number;
      max: number;
      note: string;
      noteTe: string;
    }>;
    recommendations: string[];
    recommendationsTe: string[];
  } | null>(null);

  useEffect(() => {
    let active = true;
    authFetch('/api/tools/health-score')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.health) setHealth(data.health);
      })
      .catch(() => {
        // Non-blocking overview card
      });
    return () => {
      active = false;
    };
  }, [summary.recordCount, summary.totalIncome, summary.totalExpenses, profile?.updatedAt]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#14532D] inline-flex items-center gap-1.5">
            <Store className="w-3.5 h-3.5" />
            <span>{isTe ? 'దశ 2 · నడుస్తున్న వ్యాపారం' : 'Stage 2 · Running a Business'}</span>
          </p>
          <h1 className="font-display text-2xl font-bold text-[#111827] mt-1">
            {profile?.businessName ||
              (isTe ? 'నడుస్తున్న వ్యాపార పర్యవేక్షణ' : 'Business Operations & Growth Overview')}
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            {isTe
              ? 'మీ లెడ్జర్ నుండి నిజమైన ఆదాయం, ఖర్చులు, నికర లాభం మరియు వ్యాపార ఆరోగ్య స్కోరును పరిశీలించండి.'
              : 'Monitor real revenue, expenses, net profit, and your Business Health Score from your ledger.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('advisor')}
            className="px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <MessageSquareText className="w-4 h-4" />
            <span>{isTe ? 'AI సలహాదారు' : 'Ask AI Advisor'}</span>
          </button>
        </div>
      </div>

      {/* Stage 1 Startup Business Profile Summary (Planning Only — NOT Actual Income/Expenses) */}
      <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-[#14532D]">
              {isTe
                ? 'దశ 1 వ్యాపార ప్రొఫైల్ & ప్రారంభ ప్రణాళిక (ప్రణాళిక మాత్రమే)'
                : 'Startup Details (From Stage 1 — Planning Only)'}
            </p>
            <p className="text-xs text-[#166534] mt-0.5">
              {isTe
                ? 'ప్రారంభ పెట్టుబడి & అంచనా ఆదాయం వాస్తవ ఆదాయం లేదా ఖర్చులుగా లెక్కించబడవు.'
                : 'Startup investment and expected revenue are planning data — never counted as actual income or expenses.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('start')}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-[#DCFCE7] border border-[#BBF7D0] text-xs font-semibold text-[#14532D] whitespace-nowrap"
          >
            {isTe ? 'దశ 1 వివరాలు మార్చండి' : 'Edit Stage 1 Details'}
          </button>
        </div>
        {profile ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="bg-white border border-[#D1FAE5] rounded-lg p-3">
              <span className="text-[11px] text-gray-500 block">
                {isTe ? 'వ్యాపార పేరు' : 'Business Name'}
              </span>
              <span className="text-sm font-semibold text-[#111827] truncate block">
                {profile.businessName || '—'}
              </span>
            </div>
            <div className="bg-white border border-[#D1FAE5] rounded-lg p-3">
              <span className="text-[11px] text-gray-500 block">
                {isTe ? 'వ్యాపార వర్గం' : 'Category'}
              </span>
              <span className="text-sm font-semibold text-[#111827] truncate block">
                {profile.category ? localizeCategory(profile.category, language) : '—'}
              </span>
            </div>
            <div className="bg-white border border-[#D1FAE5] rounded-lg p-3">
              <span className="text-[11px] text-gray-500 block">
                {isTe ? 'ప్రాంతం' : 'Location'}
              </span>
              <span className="text-sm font-semibold text-[#111827] truncate block">
                {[profile.village, profile.district].filter(Boolean).join(', ') || '—'}
              </span>
            </div>
            <div className="bg-white border border-[#D1FAE5] rounded-lg p-3">
              <span className="text-[11px] text-gray-500 block">
                {isTe ? 'ప్రారంభ పెట్టుబడి (ప్రణాళిక)' : 'Startup Investment (Plan)'}
              </span>
              <span className="font-mono-num text-sm font-bold text-[#14532D] block">
                {formatINR(profile.startingBudget || 0)}
              </span>
            </div>
            <div className="bg-white border border-[#D1FAE5] rounded-lg p-3">
              <span className="text-[11px] text-gray-500 block">
                {isTe ? 'అంచనా నెలవారీ ఆదాయం (ప్రణాళిక)' : 'Expected Revenue (Plan)'}
              </span>
              <span className="font-mono-num text-sm font-bold text-[#14532D] block">
                {formatINR(profile.monthlyTargetRevenue || 0)}
              </span>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#166534]">
            {isTe
              ? 'ఇంకా వ్యాపార వివరాలు సేవ్ చేయలేదు. దశ 1 – వ్యాపారం ప్రారంభించండి పేజీలో మీ వ్యాపార పేరు, పెట్టుబడి & అంచనా ఆదాయం నమోదు చేయండి.'
              : 'No business profile saved yet. Complete Stage 1 – Start a Business to automatically load your business details here.'}
          </p>
        )}
      </div>

      {health && (
        <div className="bg-white border border-[#BBF7D0] rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#14532D]">
                {isTe ? 'వ్యాపార ఆరోగ్య స్కోరు' : 'Business Health Score'}
              </p>
              <h2 className="font-display text-xl font-bold text-[#111827] mt-0.5">
                {health.hasFinancialData && health.score !== null
                  ? `${health.score} / 100`
                  : isTe
                    ? 'ఇంకా ఆర్థిక డేటా లేదు'
                    : 'Waiting for Financial Records'}
              </h2>
            </div>
            {health.hasFinancialData && health.score !== null && (
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  health.score >= 80
                    ? 'bg-[#DCFCE7] text-[#14532D]'
                    : health.score >= 60
                      ? 'bg-emerald-50 text-emerald-800'
                      : health.score >= 40
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-red-100 text-red-800'
                }`}
              >
                {localizeHealthRating(health.rating, language)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {health.pillars.map((p) => (
              <div key={p.key} className="p-3 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5]">
                <p className="text-[11px] font-semibold text-gray-600">
                  {isTe ? p.labelTe : p.label}
                </p>
                <p className="font-mono-num text-lg font-bold text-[#111827] mt-0.5">
                  {p.score}/{p.max}
                </p>
                <p className="text-[11px] text-gray-500 mt-0.5">{isTe ? p.noteTe : p.note}</p>
              </div>
            ))}
          </div>

          <ul className="list-disc pl-5 text-xs text-gray-700 space-y-1">
            {(isTe ? health.recommendationsTe : health.recommendations).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Two Separate Sections Quick Bar + Ask AI Button (below Business Health Score) */}
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => scrollToSection('running-financial-analysis')}
            className="px-4 py-2 rounded-lg bg-[#F0FDF4] hover:bg-[#DCFCE7] border border-[#BBF7D0] text-[#14532D] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
          >
            <Wallet className="w-4 h-4" />
            <span>{isTe ? 'ఆర్థిక విశ్లేషణ' : 'Financial Analysis'}</span>
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('running-predictor-what-if')}
            className="px-4 py-2 rounded-lg bg-[#F0FDF4] hover:bg-[#DCFCE7] border border-[#BBF7D0] text-[#14532D] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
          >
            <Calculator className="w-4 h-4" />
            <span>{isTe ? 'అంచనా & వాట్-ఇఫ్' : 'Predictor & What-If'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onAskAiAboutFinances(buildFinanceAdvisorPrompt())}
          className="px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors shrink-0"
        >
          <MessageSquareText className="w-4 h-4" />
          <span>{isTe ? 'AI ని అడగండి' : 'Ask AI'}</span>
        </button>
      </div>

      {/* Section 1: Financial Analysis */}
      <section
        id="running-financial-analysis"
        className="bg-[#F6F8F7] border border-[#BBF7D0] rounded-xl p-4 sm:p-5 space-y-4 scroll-mt-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D1FAE5]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#14532D] text-white flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#14532D]">
                {isTe ? 'ఆర్థిక విశ్లేషణ' : 'Financial Analysis'}
              </h2>
              <p className="text-xs text-gray-600">
                {isTe
                  ? 'రోజువారీ ఆదాయం, ఖర్చులు, నికర లాభం/నష్టం మరియు నెలవారీ అంచనా.'
                  : 'Track daily income, expenses, accurate profit or loss, and monthly forecasts.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onAskAiAboutFinances(buildFinanceAdvisorPrompt())}
            className="px-3.5 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            <span>{isTe ? 'AI ని అడగండి' : 'Ask AI'}</span>
          </button>
        </div>

        <FinancialManagementPage
          language={language}
          profile={profile}
          records={records}
          summary={summary}
          expectedWorkingDays={expectedWorkingDays}
          onAddRecord={onAddRecord}
          onUpdateRecord={onUpdateRecord}
          onDeleteRecord={onDeleteRecord}
          onChangeWorkingDays={onChangeWorkingDays}
          onChangePredictionMonth={onChangePredictionMonth}
        />
      </section>

      {/* Section 2: Predictor & What-If */}
      <section
        id="running-predictor-what-if"
        className="bg-[#F6F8F7] border border-[#BBF7D0] rounded-xl p-4 sm:p-5 space-y-4 scroll-mt-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D1FAE5]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#14532D] text-white flex items-center justify-center shrink-0">
              <Calculator className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#14532D]">
                {isTe ? 'అంచనా & వాట్-ఇఫ్' : 'Predictor & What-If'}
              </h2>
              <p className="text-xs text-gray-600">
                {isTe
                  ? 'ధరలు, అమ్మకాలు లేదా ఖర్చుల మార్పులతో భవిష్యత్ లాభాన్ని పరీక్షించండి.'
                  : 'Project future profitability and test changes in sales, pricing, or expenses.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onAskAiAboutFinances(buildFinanceAdvisorPrompt())}
            className="px-3.5 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            <span>{isTe ? 'AI ని అడగండి' : 'Ask AI'}</span>
          </button>
        </div>

        <SimulatorPage
          language={language}
          profile={profile}
          summary={summary}
          isAuthenticated={isAuthenticated}
          onNavigate={onNavigate}
        />
      </section>

      {/* KPI Strip (Actual Recorded Transactions Only — Starts at ₹0) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <p className="text-xs font-medium text-gray-500">
            {isTe ? 'నమోదైన ఆదాయం' : 'Recorded Income'}
          </p>
          <p className="font-mono-num text-2xl font-bold text-[#111827] mt-2">
            {formatINR(hasRecords ? summary.totalIncome : 0)}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {hasRecords
              ? isTe
                ? `${summary.recordCount} లెడ్జర్ నమోదులు`
                : `${summary.recordCount} ledger records`
              : isTe
                ? 'ఇంకా లావాదేవీలు లేవు — ఆర్థిక విశ్లేషణలో జోడించండి'
                : 'No transactions yet — add daily income above'}
          </p>
        </div>

        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <p className="text-xs font-medium text-gray-500">
            {isTe ? 'నమోదైన ఖర్చులు' : 'Recorded Expenses'}
          </p>
          <p className="font-mono-num text-2xl font-bold text-[#111827] mt-2">
            {formatINR(hasRecords ? summary.totalExpenses : 0)}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {hasRecords
              ? `${isTe ? 'ప్రధాన ఖర్చు: ' : 'Top cost: '}${
                  summary.expenseBreakdown[0]?.category
                    ? localizeFinancialCategory(summary.expenseBreakdown[0].category, language)
                    : isTe
                      ? 'నమోదు కాలేదు'
                      : 'None yet'
                }`
              : isTe
                ? 'ఇంకా ఖర్చులు నమోదు చేయలేదు'
                : 'No expenses logged yet'}
          </p>
        </div>

        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-gray-500">
              {hasRecords
                ? summary.netProfitOrLoss === 0
                  ? isTe
                    ? 'నికర ఫలితం'
                    : 'Net Profit / Loss'
                  : summary.isProfit
                    ? isTe
                      ? 'నికర లాభం'
                      : 'Net Profit'
                    : isTe
                      ? 'నికర నష్టం'
                      : 'Net Loss'
                : isTe
                  ? 'నికర లాభం'
                  : 'Net Profit'}
            </p>
            {hasRecords &&
              (summary.netProfitOrLoss > 0 ? (
                <TrendingUp className="w-4 h-4 text-[#166534]" />
              ) : summary.netProfitOrLoss < 0 ? (
                <TrendingDown className="w-4 h-4 text-red-600" />
              ) : null)}
          </div>
          <p
            className={`font-mono-num text-2xl font-bold mt-2 ${
              !hasRecords
                ? 'text-[#111827]'
                : summary.netProfitOrLoss > 0
                  ? 'text-[#166534]'
                  : summary.netProfitOrLoss < 0
                    ? 'text-red-600'
                    : 'text-[#111827]'
            }`}
          >
            {hasRecords
              ? `${summary.netProfitOrLoss > 0 ? '+' : summary.netProfitOrLoss < 0 ? '-' : ''}${formatINR(Math.abs(summary.netProfitOrLoss))}`
              : formatINR(0)}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {hasRecords
              ? isTe
                ? `లాభాల మార్జిన్: ${summary.profitMarginPct === null ? 'లెక్కించలేం (₹0 ఆదాయం)' : `${summary.profitMarginPct}%`}`
                : `Profit Margin: ${summary.profitMarginPct === null ? 'N/A (₹0 revenue)' : `${summary.profitMarginPct}%`}`
              : isTe
                ? 'వాస్తవ లెక్కలు నమోదు చేసిన తర్వాత లాభం లెక్కించబడుతుంది'
                : 'Add daily income & expenses to calculate profit'}
          </p>
        </div>

        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <p className="text-xs font-medium text-gray-500">
            {isTe ? 'కార్య ప్రణాళిక పురోగతి' : 'Action Plan Progress'}
          </p>
          <p className="font-mono-num text-2xl font-bold text-[#14532D] mt-2">
            {plans.length > 0 ? `${completedCount}/${plans.length}` : '0/0'}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {isTe ? 'పూర్తయిన 30-రోజుల వృద్ధి పనులు' : 'Completed 30-day growth tasks'}
          </p>
        </div>
      </div>

      {/* Chart + Action Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-[#E2E8E5] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#111827]">
                {isTe ? 'నెలవారీ పనితీరు గ్రాఫ్' : 'Monthly Performance Trend'}
              </h2>
              <p className="text-xs text-gray-500">
                {isTe
                  ? 'మీరు సేవ్ చేసిన లావాదేవీల నుండి నేరుగా లెక్కించబడింది'
                  : 'Calculated directly from your saved transactions'}
              </p>
            </div>
          </div>

          {summary.monthlySeries.length === 0 ? (
            <div className="h-60 border border-dashed border-gray-300 rounded-lg flex flex-col items-center justify-center p-6 text-center">
              <p className="text-sm font-medium text-gray-700">
                {isTe ? 'ఇంకా నెలవారీ డేటా నమోదు కాలేదు' : 'No monthly data recorded yet'}
              </p>
              <p className="text-xs text-gray-500 mt-1 max-w-sm">
                {isTe
                  ? 'మీ వ్యాపార డేటా నమోదు చేసిన తర్వాత నెలవారీ ధోరణులు ఇక్కడ కనిపిస్తాయి.'
                  : 'Monthly trends appear here once business records are available (missing records are never treated as ₹0).'}
              </p>
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={summary.monthlySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E5" />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#4B5563' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#4B5563' }} />
                  <Tooltip formatter={(val: unknown) => formatINR(Number(val ?? 0))} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="income"
                    name={isTe ? 'ఆదాయం (₹)' : 'Income (₹)'}
                    fill="#14532D"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="expenses"
                    name={isTe ? 'ఖర్చులు (₹)' : 'Expenses (₹)'}
                    fill="#9CA3AF"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="netProfit"
                    name={isTe ? 'నికర లాభం (₹)' : 'Net Profit (₹)'}
                    fill="#16A34A"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-3">
          <h2 className="text-base font-semibold text-[#111827]">
            {isTe ? 'దశ 2 సాధనాలు & తదుపరి చర్యలు' : 'Stage 2 Tools & Next Steps'}
          </h2>
          {[
            {
              page: 'market' as AppPage,
              icon: Compass,
              title: isTe ? 'స్థానిక మార్కెట్ & కస్టమర్ వివరాలు' : 'Local Market & Customer Insights',
              desc: isTe
                ? 'మీ గ్రామం లేదా మండలంలో డిమాండ్ మరియు పోటీదారులను తెలుసుకోండి.'
                : 'Check demand factors and competitors for your village or mandal.',
            },
            {
              page: 'advisor' as AppPage,
              icon: MessageSquareText,
              title: isTe ? 'AI వ్యాపార వృద్ధి సలహాదారు' : 'AI Business Growth Advisor',
              desc: isTe
                ? 'తెలుగు లేదా ఇంగ్లీషులో ఆధారాలతో కూడిన వ్యాపార సలహాలు అడగండి.'
                : 'Ask follow-up questions in English or Telugu with citations.',
            },
            {
              page: 'loss' as AppPage,
              icon: LifeBuoy,
              title: isTe ? 'నష్టాలు లేదా లాభం తగ్గుదల ఉందా?' : 'Facing Margin Drop or Losses?',
              desc: isTe
                ? 'ప్రత్యేక దశ 3 నష్ట నివారణ సహాయకుడిని తెరవండి.'
                : 'Switch to the dedicated Stage 3 recovery assessment form.',
            },
          ].map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.page}
                type="button"
                onClick={() => onNavigate(tool.page)}
                className="w-full p-3.5 rounded-lg border border-[#E2E8E5] hover:border-[#14532D] hover:bg-[#F0FDF4] text-left transition-colors flex items-start gap-3"
              >
                <Icon className="w-4 h-4 text-[#14532D] mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-[#111827]">{tool.title}</p>
                  <p className="text-xs text-gray-600 mt-0.5">{tool.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * Stage 3: Business Recovery Assistant (Dedicated 6-Field Form + 7-Part Plan)
 * ========================================================================= */
interface DedicatedRecoveryResult {
  problemIdentification: string;
  expenseAnalysis: string;
  riskAssessment: string[];
  costManagementPlan: string[];
  customerImprovementStrategy: string[];
  alternativeRevenueOpportunities: string[];
  stepByStepRecoveryPlan: Array<{
    dayRange: string;
    title: string;
    actionItem: string;
    expectedImpact: string;
  }>;
  disclaimer: string;
}

interface LossRecoveryStagePageProps {
  language: LanguageCode;
  profile: BusinessProfile | null;
  summary: FinancialSummary;
  onNavigate: (page: AppPage) => void;
  onRecoverySaved: () => Promise<void>;
  isAuthenticated: boolean;
}

export function LossRecoveryStagePage({
  language,
  profile,
  summary,
  onNavigate,
  onRecoverySaved,
  isAuthenticated,
}: LossRecoveryStagePageProps) {
  const [businessCategory, setBusinessCategory] = useState(
    profile?.category ?? BUSINESS_CATEGORIES[0],
  );
  const [monthlyRevenue, setMonthlyRevenue] = useState(
    summary.recordCount > 0 ? String(Math.round(summary.totalIncome)) : '',
  );
  const [monthlyExpenses, setMonthlyExpenses] = useState(
    summary.recordCount > 0 ? String(Math.round(summary.totalExpenses)) : '',
  );
  const [financialChallenges, setFinancialChallenges] = useState('');
  const [customerDemand, setCustomerDemand] = useState('');
  const [existingProblems, setExistingProblems] = useState('');
  const [saveToChecklist, setSaveToChecklist] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isTe = language === 'te';
  const [result, setResult] = useState<{
    recovery: DedicatedRecoveryResult;
    ragSources: RagSourceChunk[];
    calculated: { monthlyRevenue: number; monthlyExpenses: number; netProfitOrLoss: number; isLoss: boolean };
  } | null>(null);
  const inFlightRef = useRef(false);

  // Optional Voice Input state for Stage 3 Recovery Assistant
  const [voiceLanguage, setVoiceLanguage] = useState<LanguageCode>(language);
  const [activeVoiceField, setActiveVoiceField] = useState<RecoveryVoiceField | null>(null);
  const [voiceNonce, setVoiceNonce] = useState(0);
  const [voiceFilledFields, setVoiceFilledFields] = useState<RecoveryVoiceField[]>([]);
  const [voiceConfirmedBeforeSubmit, setVoiceConfirmedBeforeSubmit] = useState(false);

  useEffect(() => {
    setVoiceLanguage(language);
  }, [language]);

  const recoveryVoiceLabels: Record<RecoveryVoiceField, string> = {
    businessType: isTe ? 'వ్యాపార వర్గం' : 'Business Category',
    monthlyRevenue: isTe ? 'నెలవారీ ఆదాయం (₹)' : 'Monthly Revenue (₹)',
    monthlyExpenses: isTe ? 'నెలవారీ ఖర్చులు (₹)' : 'Monthly Expenses (₹)',
    financialChallenges: isTe ? 'ప్రధాన ఆర్థిక సమస్యలు' : 'Main Financial Challenges',
    customerDemand: isTe ? 'కస్టమర్ డిమాండ్ పరిస్థితి' : 'Customer Demand Condition',
    existingProblems: isTe ? 'ఇప్పటికే ఉన్న వ్యాపార సమస్యలు' : 'Existing Business Problems',
    recoveryNotes: isTe ? 'అదనపు వివరాలు' : 'Additional Notes',
  };

  const openRecoveryVoice = (field: RecoveryVoiceField) => {
    setError(null);
    setActiveVoiceField(field);
    setVoiceNonce((n) => n + 1);
  };

  const handleConfirmRecoveryVoice = (field: VoiceInputField, value: string) => {
    if (field === 'businessType') setBusinessCategory(value);
    else if (field === 'monthlyRevenue') setMonthlyRevenue(value);
    else if (field === 'monthlyExpenses') setMonthlyExpenses(value);
    else if (field === 'financialChallenges') setFinancialChallenges(value);
    else if (field === 'customerDemand') setCustomerDemand(value);
    else if (field === 'existingProblems') setExistingProblems(value);

    const recField = field as RecoveryVoiceField;
    setVoiceFilledFields((prev) => (prev.includes(recField) ? prev : [...prev, recField]));
    setVoiceConfirmedBeforeSubmit(false);
    setActiveVoiceField(null);
    setError(null);
  };

  const previewRev = Number(monthlyRevenue);
  const previewExp = Number(monthlyExpenses);
  const hasPreview =
    monthlyRevenue !== '' &&
    monthlyExpenses !== '' &&
    Number.isFinite(previewRev) &&
    Number.isFinite(previewExp);
  const previewNet = hasPreview ? previewRev - previewExp : 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onNavigate('login');
      return;
    }
    if (voiceFilledFields.length > 0 && !voiceConfirmedBeforeSubmit) {
      setError(
        isTe
          ? 'నివేదిక రూపొందించే ముందు దయచేసి వాయిస్ ద్వారా నమోదైన వివరాలను సరిచూసి నిర్ధారించండి.'
          : 'Please review and confirm the voice-entered details before generating your recovery report.',
      );
      return;
    }
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setRunning(true);
    setError(null);
    try {
      const res = await authFetch('/api/stage/loss/analyze', {
        method: 'POST',
        body: JSON.stringify({
          businessCategory,
          monthlyRevenue: Number(monthlyRevenue),
          monthlyExpenses: Number(monthlyExpenses),
          financialChallenges,
          customerDemand,
          existingProblems,
          language,
          saveToChecklist,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error ||
            (isTe
              ? 'పునరుద్ధరణ ప్రణాళిక రూపొందించలేకపోయాము.'
              : 'Could not generate recovery plan.'),
        );
      }
      setResult({
        recovery: data.recovery,
        ragSources: data.ragSources ?? [],
        calculated: data.calculated,
      });
      setVoiceFilledFields([]);
      setVoiceConfirmedBeforeSubmit(false);
      if (saveToChecklist) {
        await onRecoverySaved();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'నష్ట నివారణ విశ్లేషణ విఫలమైంది.'
            : 'Recovery analysis failed.',
      );
    } finally {
      inFlightRef.current = false;
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#14532D] inline-flex items-center gap-1.5">
            <LifeBuoy className="w-3.5 h-3.5" />
            <span>
              {isTe
                ? 'దశ 3 · నష్ట నివారణ సహాయకుడు'
                : 'Stage 3 · Dedicated Business Recovery Assistant'}
            </span>
          </p>
          <h1 className="font-display text-2xl font-bold text-[#111827] mt-1">
            {isTe ? 'వ్యాపార నష్ట పునరుద్ధరణ ప్రణాళిక' : 'Structured Loss Recovery Assessment'}
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            {isTe
              ? 'మీ నెలవారీ లెక్కలు మరియు సమస్యలను చెబితే, మా గ్రామీణ వ్యాపార గైడ్‌ల ఆధారంగా 7 భాగాల పునరుద్ధరణ ప్రణాళిక ఇస్తాము.'
              : 'Share your current monthly figures and challenges to receive a practical 7-part recovery report grounded in our rural business knowledge base.'}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#111827]">
              {isTe ? 'వ్యాపార పునరుద్ధరణ వివరాలు' : 'Business Recovery Details'}
            </h2>
            <p className="text-xs text-gray-500 mt-0.5 inline-flex items-center gap-1.5">
              <Mic className="w-3.5 h-3.5 text-[#14532D] shrink-0" />
              <span>
                {isTe
                  ? 'ప్రతి బాక్స్ పక్కన ఉన్న మైక్ నొక్కి ఇంగ్లీష్ లేదా తెలుగులో మాట్లాడవచ్చు (ఐచ్ఛికం — టైప్ కూడా చేయవచ్చు).'
                  : 'Optional: tap the microphone beside any field to speak in English or Telugu, or type normally.'}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] p-1 text-[11px] font-semibold shrink-0">
              <span className="px-1.5 text-[#14532D]">
                {isTe ? 'వాయిస్ భాష:' : 'Voice:'}
              </span>
              <button
                type="button"
                onClick={() => setVoiceLanguage('en')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  voiceLanguage === 'en'
                    ? 'bg-[#14532D] text-white'
                    : 'text-gray-700 hover:bg-white'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setVoiceLanguage('te')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  voiceLanguage === 'te'
                    ? 'bg-[#14532D] text-white'
                    : 'text-gray-700 hover:bg-white'
                }`}
              >
                తెలుగు
              </button>
            </div>
            {hasPreview && (
              <div
                className={`px-3 py-1.5 rounded-lg text-xs font-mono-num font-semibold border ${
                  previewNet >= 0
                    ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#14532D]'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {isTe
                  ? `లెక్కించిన నికర ${previewNet >= 0 ? 'లాభం' : 'నష్టం'}: నెలకు ${formatINR(Math.abs(previewNet))}`
                  : `Calculated Net ${previewNet >= 0 ? 'Profit' : 'Loss'}: ${formatINR(Math.abs(previewNet))}/month`}
              </div>
            )}
          </div>
        </div>

        {activeVoiceField && (
          <StartBusinessVoiceSessionPanel
            activeField={activeVoiceField}
            fieldLabel={recoveryVoiceLabels[activeVoiceField]}
            uiLanguage={language}
            voiceLanguage={voiceLanguage}
            onChangeVoiceLanguage={setVoiceLanguage}
            isAuthenticated={isAuthenticated}
            categoryLabelsTe={CATEGORY_LABELS_TE}
            onConfirmValue={handleConfirmRecoveryVoice}
            onClose={() => setActiveVoiceField(null)}
            autoStartNonce={voiceNonce}
          />
        )}

        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {isTe ? 'వ్యాపార వర్గం *' : 'Business Category *'}
            </label>
            <div className="flex items-center gap-2">
              <select
                value={businessCategory}
                onChange={(e) => setBusinessCategory(e.target.value)}
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              >
                {BUSINESS_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {localizeCategory(cat, language)}
                  </option>
                ))}
              </select>
              <StartBusinessMicButton
                active={activeVoiceField === 'businessType'}
                language={language}
                fieldLabel={recoveryVoiceLabels.businessType}
                onClick={() => openRecoveryVoice('businessType')}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {isTe ? 'నెలవారీ ఆదాయం (₹) *' : 'Monthly Revenue (₹) *'}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                required
                value={monthlyRevenue}
                onChange={(e) => setMonthlyRevenue(e.target.value)}
                placeholder={isTe ? 'ఉదా: 28000' : 'e.g., 28000'}
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
              <StartBusinessMicButton
                active={activeVoiceField === 'monthlyRevenue'}
                language={language}
                fieldLabel={recoveryVoiceLabels.monthlyRevenue}
                onClick={() => openRecoveryVoice('monthlyRevenue')}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {isTe ? 'నెలవారీ ఖర్చులు (₹) *' : 'Monthly Expenses (₹) *'}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                required
                value={monthlyExpenses}
                onChange={(e) => setMonthlyExpenses(e.target.value)}
                placeholder={isTe ? 'ఉదా: 35000' : 'e.g., 35000'}
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
              <StartBusinessMicButton
                active={activeVoiceField === 'monthlyExpenses'}
                language={language}
                fieldLabel={recoveryVoiceLabels.monthlyExpenses}
                onClick={() => openRecoveryVoice('monthlyExpenses')}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {isTe ? 'ప్రధాన ఆర్థిక సమస్యలు *' : 'Main Financial Challenges *'}
            </label>
            <div className="flex items-start gap-2">
              <textarea
                required
                rows={3}
                value={financialChallenges}
                onChange={(e) => setFinancialChallenges(e.target.value)}
                placeholder={
                  isTe
                    ? 'ఉదా: కస్టమర్ల అప్పులు రాకపోవడం, ఎక్కువ షాప్ అద్దె, రుణ వాయిదా ఒత్తిడి...'
                    : 'e.g., Unpaid customer credit, high shop rent, loan EMI pressure...'
                }
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
              <StartBusinessMicButton
                active={activeVoiceField === 'financialChallenges'}
                language={language}
                fieldLabel={recoveryVoiceLabels.financialChallenges}
                onClick={() => openRecoveryVoice('financialChallenges')}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {isTe ? 'కస్టమర్ డిమాండ్ పరిస్థితి *' : 'Customer Demand Condition *'}
            </label>
            <div className="flex items-start gap-2">
              <textarea
                required
                rows={3}
                value={customerDemand}
                onChange={(e) => setCustomerDemand(e.target.value)}
                placeholder={
                  isTe
                    ? 'ఉదా: పంట సీజన్ అయ్యాక కస్టమర్లు తగ్గారు, పక్క టౌన్ షాపుల పోటీ...'
                    : 'e.g., Fewer walk-in buyers since harvest ended, competition from town shop...'
                }
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
              <StartBusinessMicButton
                active={activeVoiceField === 'customerDemand'}
                language={language}
                fieldLabel={recoveryVoiceLabels.customerDemand}
                onClick={() => openRecoveryVoice('customerDemand')}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {isTe ? 'ఇప్పటికే ఉన్న వ్యాపార సమస్యలు *' : 'Existing Business Problems *'}
            </label>
            <div className="flex items-start gap-2">
              <textarea
                required
                rows={3}
                value={existingProblems}
                onChange={(e) => setExistingProblems(e.target.value)}
                placeholder={
                  isTe
                    ? 'ఉదా: సరుకు పాడవడం, డెలివరీ ఆలస్యం, షాప్ సమయాలు సరిగా లేకపోవడం...'
                    : 'e.g., Spoilage of stock, delayed delivery, irregular opening hours...'
                }
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
              <StartBusinessMicButton
                active={activeVoiceField === 'existingProblems'}
                language={language}
                fieldLabel={recoveryVoiceLabels.existingProblems}
                onClick={() => openRecoveryVoice('existingProblems')}
              />
            </div>
          </div>
        </div>

        {voiceFilledFields.length > 0 && (
          <label className="flex items-start gap-2.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] px-3.5 py-2.5 text-xs text-[#14532D] cursor-pointer">
            <input
              type="checkbox"
              checked={voiceConfirmedBeforeSubmit}
              onChange={(e) => {
                setVoiceConfirmedBeforeSubmit(e.target.checked);
                if (e.target.checked) setError(null);
              }}
              className="mt-0.5 h-4 w-4 rounded border-[#14532D] text-[#14532D] focus:ring-[#14532D]"
            />
            <span>
              {isTe
                ? `నేను వాయిస్ ద్వారా నమోదు చేసిన వివరాలను (${voiceFilledFields.map((f) => recoveryVoiceLabels[f]).join(', ')}) సరిచూశాను మరియు నివేదిక రూపొందించడానికి నిర్ధారిస్తున్నాను.`
                : `I have reviewed and confirm the voice-entered details for: ${voiceFilledFields.map((f) => recoveryVoiceLabels[f]).join(', ')}.`}
            </span>
          </label>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={saveToChecklist}
              onChange={(e) => setSaveToChecklist(e.target.checked)}
              className="rounded border-gray-300 text-[#14532D] focus:ring-[#14532D]"
            />
            <span>
              {isTe
                ? 'ఈ దశలను నా 30-రోజుల పునరుద్ధరణ చెక్‌లిస్ట్‌లో సేవ్ చేయండి'
                : 'Save generated steps to my 30-day Recovery Checklist'}
            </span>
          </label>
          <button
            type="submit"
            disabled={running}
            className="px-5 py-2.5 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
          >
            {running && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {running
                ? isTe
                  ? 'పునరుద్ధరణ ప్రణాళిక రూపొందుతోంది...'
                  : 'Analyzing Recovery Plan...'
                : isTe
                  ? 'పునరుద్ధరణ నివేదిక పొందండి'
                  : 'Generate Recovery Report'}
            </span>
          </button>
        </div>
      </form>

      {result && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-6">
            <div className="pb-4 border-b border-[#E2E8E5] flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#14532D]">
                  {isTe ? '7-భాగాల పునరుద్ధరణ నివేదిక' : '7-Part Recovery Report'}
                </p>
                <h2 className="font-display text-xl font-bold text-[#111827] mt-0.5">
                  {isTe
                    ? `${localizeCategory(businessCategory, language)} పునరుద్ధరణ విశ్లేషణ`
                    : `${businessCategory} Recovery Diagnosis`}
                </h2>
              </div>
              <div className="text-right font-mono-num text-xs text-gray-600">
                <p>
                  {isTe ? 'ఆదాయం: ' : 'Revenue: '}
                  {formatINR(result.calculated.monthlyRevenue)}
                </p>
                <p>
                  {isTe ? 'ఖర్చులు: ' : 'Expenses: '}
                  {formatINR(result.calculated.monthlyExpenses)}
                </p>
                <p className={result.calculated.isLoss ? 'font-bold text-red-700' : 'font-bold text-[#166534]'}>
                  {isTe
                    ? `నికర ${result.calculated.isLoss ? 'నష్టం' : 'లాభం'}: `
                    : `Net ${result.calculated.isLoss ? 'Loss' : 'Profit'}: `}
                  {formatINR(Math.abs(result.calculated.netProfitOrLoss))}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="p-4 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5]">
                <h3 className="text-sm font-semibold text-[#111827] mb-1.5">
                  {isTe ? '1. సమస్య గుర్తింపు' : '1. Problem Identification'}
                </h3>
                <p className="text-sm text-gray-700 leading-relaxed">
                  {result.recovery.problemIdentification}
                </p>
              </div>
              <div className="p-4 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5]">
                <h3 className="text-sm font-semibold text-[#111827] mb-1.5">
                  {isTe ? '2. ఖర్చుల విశ్లేషణ' : '2. Expense Analysis'}
                </h3>
                <p className="text-sm text-gray-700 leading-relaxed">
                  {result.recovery.expenseAnalysis}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              <div>
                <h3 className="text-sm font-semibold text-[#111827] mb-2">
                  {isTe ? '3. రిస్క్ అంచనా' : '3. Risk Assessment'}
                </h3>
                <ul className="space-y-1.5 text-xs text-gray-700 list-disc pl-4">
                  {result.recovery.riskAssessment.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#111827] mb-2">
                  {isTe ? '4. ఖర్చుల నియంత్రణ ప్రణాళిక' : '4. Cost Management Plan'}
                </h3>
                <ul className="space-y-1.5 text-xs text-gray-700 list-disc pl-4">
                  {result.recovery.costManagementPlan.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#111827] mb-2">
                  {isTe ? '5. కస్టమర్లను పెంచుకునే మార్గాలు' : '5. Customer Improvement'}
                </h3>
                <ul className="space-y-1.5 text-xs text-gray-700 list-disc pl-4">
                  {result.recovery.customerImprovementStrategy.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#111827] mb-2">
                  {isTe ? '6. ప్రత్యామ్నాయ ఆదాయ మార్గాలు' : '6. Alternative Revenue'}
                </h3>
                <ul className="space-y-1.5 text-xs text-gray-700 list-disc pl-4">
                  {result.recovery.alternativeRevenueOpportunities.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#111827] mb-3">
                {isTe ? '7. దశలవారీ పునరుద్ధరణ ప్రణాళిక' : '7. Step-by-Step Recovery Plan'}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {result.recovery.stepByStepRecoveryPlan.map((step, i) => (
                  <div
                    key={i}
                    className="p-4 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] space-y-1"
                  >
                    <p className="text-xs font-mono-num font-semibold text-[#14532D]">
                      {step.dayRange}
                    </p>
                    <p className="text-sm font-semibold text-[#111827]">{step.title}</p>
                    <p className="text-xs text-gray-700">{step.actionItem}</p>
                    <p className="text-[11px] text-[#166534] font-medium pt-1">
                      {isTe ? 'ఆశించిన ఫలితం: ' : 'Expected focus: '}
                      {step.expectedImpact}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
              <span>{result.recovery.disclaimer}</span>
            </div>

            <GuidanceFeedbackCard
              language={language}
              moduleType="loss_recovery"
              guidanceSummary={
                result.recovery.problemIdentification?.slice(0, 180) ||
                (isTe ? 'నష్ట నివారణ సూచన' : 'Loss recovery guidance')
              }
            />
          </div>

          <RagSourcesPanel sources={result.ragSources} language={language} />
        </div>
      )}
    </div>
  );
}
