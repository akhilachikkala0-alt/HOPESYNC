import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookmarkCheck,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Landmark,
  Layers,
  MessageSquareText,
  Mic,
  Trash2,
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
import { GuidanceFeedbackDashboardSection } from '../components/GuidanceFeedbackDashboardSection.tsx';
import { ImageWithFallback } from '../components/ImageWithFallback.tsx';
import {
  formatDateLocalized,
  formatINR,
  localizeCategory,
  localizeDistrict,
  localizeFinancialCategory,
  localizeModuleType,
  localizePlanStatus,
  UI_TEXT,
} from '../lib/i18n.ts';
import type {
  AiHistoryItem,
  AppPage,
  AppUser,
  BusinessProfile,
  BusinessStage,
  FinancialSummary,
  ImprovementPlanItem,
  LanguageCode,
  SavedBusinessPlan,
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

const AP_DISTRICTS = [
  'Guntur',
  'Krishna',
  'NTR',
  'East Godavari',
  'West Godavari',
  'Visakhapatnam',
  'Chittoor',
  'Tirupati',
  'Kurnool',
  'Anantapur',
  'Prakasam',
  'SPSR Nellore',
  'Srikakulam',
  'Vizianagaram',
  'YSR Kadapa',
];

const STAGE_LABEL: Record<BusinessStage, string> = {
  start: 'Stage 1 · Start a Business',
  running: 'Stage 2 · Running a Business',
  loss: 'Stage 3 · Business Facing Losses',
};

const STAGE_ROUTE: Record<BusinessStage, AppPage> = {
  start: 'start',
  running: 'running',
  loss: 'loss',
};

interface ParsedSavedPlan {
  ideaAnalysis?: string;
  opportunityHighlights?: string[];
  investmentPlan?: Array<{ item: string; estimatedShareNote: string; estimatedInr: number }>;
  requiredResources?: string[];
  potentialRisks?: string[];
  launchSteps?: string[];
  disclaimer?: string;
}

interface DashboardPageProps {
  language: LanguageCode;
  user: AppUser | null;
  profile: BusinessProfile | null;
  summary: FinancialSummary;
  plans: ImprovementPlanItem[];
  savedPlans: SavedBusinessPlan[];
  aiHistory: AiHistoryItem[];
  onNavigate: (page: AppPage) => void;
  onLoadDemo: () => Promise<void>;
  onDeleteSavedPlan: (id: number) => Promise<void>;
  loadingAction: boolean;
}

export function DashboardPage({
  language,
  user,
  profile,
  summary,
  plans,
  savedPlans,
  aiHistory,
  onNavigate,
  onLoadDemo,
  onDeleteSavedPlan,
  loadingAction,
}: DashboardPageProps) {
  const t = UI_TEXT[language];
  const [expandedPlanId, setExpandedPlanId] = useState<number | null>(null);
  const completedPlans = plans.filter((p) => p.status === 'completed').length;
  const planProgressPct = plans.length > 0 ? Math.round((completedPlans / plans.length) * 100) : 0;
  const displayName =
    profile?.entrepreneurName ||
    user?.displayName ||
    (user?.email ? user.email.split('@')[0] : language === 'te' ? 'పారిశ్రామికవేత్త' : 'Entrepreneur');
  const activeStage = profile?.businessStage ?? null;

  return (
    <div className="space-y-6">
      {/* Welcome & Stage Header Banner */}
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-xl overflow-hidden border border-[#E2E8E5] shrink-0 hidden sm:block">
            <ImageWithFallback
              src="/src/assets/images/avatar_advisor_portrait_1797608789555.jpg"
              alt="Rural business mentor"
              className="w-full h-full object-cover"
            />
          </div>
          <div>
            <p className="text-xs font-medium text-[#14532D]">
              {language === 'te' ? `స్వాగతం, ${displayName}` : `Welcome back, ${displayName}`}
            </p>
            <h1 className="font-display text-2xl font-bold text-[#111827] mt-0.5">
              {profile?.businessName ||
                (language === 'te' ? 'HopeSync వ్యాపార డ్యాష్‌బోర్డ్' : 'HopeSync Business Dashboard')}
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-gray-500">
              {activeStage ? (
                <button
                  type="button"
                  onClick={() => onNavigate(STAGE_ROUTE[activeStage])}
                  className="inline-flex items-center gap-1 font-semibold text-[#14532D] bg-[#F0FDF4] border border-[#BBF7D0] px-2.5 py-0.5 rounded hover:bg-[#DCFCE7]"
                >
                  <span>
                    {language === 'te'
                      ? activeStage === 'start'
                        ? 'దశ 1: వ్యాపారం ప్రారంభించండి'
                        : activeStage === 'running'
                          ? 'దశ 2: నడుస్తున్న వ్యాపారం'
                          : 'దశ 3: నష్ట నివారణ సహాయకుడు'
                      : STAGE_LABEL[activeStage]}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('stage-select')}
                  className="inline-flex items-center gap-1 font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded hover:bg-amber-100"
                >
                  <span>
                    {language === 'te' ? 'మీ వ్యాపార దశను ఎంచుకోండి' : 'Select Your Business Stage'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('stage-select')}
                className="text-xs font-semibold text-[#14532D] hover:underline inline-flex items-center gap-1"
              >
                <Layers className="w-3 h-3" />
                <span>{language === 'te' ? 'దశ మార్చండి' : 'Switch Stage'}</span>
              </button>
              <span aria-hidden="true">·</span>
              <span>{t.profitFormula}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {!profile && (
            <button
              type="button"
              disabled={loadingAction}
              onClick={onLoadDemo}
              className="px-4 py-2 rounded-lg border border-[#E2E8E5] bg-white hover:bg-[#F6F8F7] text-gray-800 text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Database className="w-4 h-4 text-[#14532D]" />
              <span>
                {loadingAction
                  ? language === 'te'
                    ? 'డెమో లోడ్ అవుతోంది...'
                    : 'Loading Demo...'
                  : t.loadDemo}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('simulator')}
            className="px-4 py-2 rounded-lg border border-[#E2E8E5] bg-white hover:bg-[#F0FDF4] text-[#14532D] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Calculator className="w-4 h-4" />
            <span>{language === 'te' ? 'అంచనా & వాట్-ఇఫ్' : 'Predictor & What-If'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('financials')}
            className="px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Wallet className="w-4 h-4" />
            <span>{language === 'te' ? 'ఆర్థిక విశ్లేషణ' : 'Financial Analysis'}</span>
          </button>
        </div>
      </div>

      {/* Empty Setup Prompt when user hasn't created a profile yet */}
      {!profile && (
        <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#111827]">
              {language === 'te'
                ? 'మీ వ్యాపార ప్రొఫైల్ & దశను సెట్ చేయండి'
                : 'Set up your Business Profile and choose your stage'}
            </h2>
            <p className="text-sm text-gray-700 mt-1 max-w-2xl">
              {language === 'te'
                ? 'మీ గ్రామం, జిల్లా, వ్యాపార రకం మరియు లక్ష్యాలను నమోదు చేస్తే HopeSync మీకు అనుగుణంగా సలహాలు, పథకాలు మరియు ఆర్థిక ప్రణాళికలను అందిస్తుంది.'
                : 'Enter your village, district, category, and business goals so HopeSync tailors advisory, scheme matching, and financial planning to your enterprise.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('stage-select')}
              className="px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-sm font-semibold whitespace-nowrap shrink-0"
            >
              {language === 'te' ? 'వ్యాపార దశను ఎంచుకోండి' : 'Choose Business Stage'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="px-4 py-2 rounded-lg border border-[#14532D] bg-white hover:bg-[#F0FDF4] text-[#14532D] text-sm font-semibold whitespace-nowrap shrink-0"
            >
              {language === 'te' ? 'ప్రొఫైల్ సృష్టించండి' : 'Create Profile'}
            </button>
          </div>
        </div>
      )}

      {/* 4-Column Financial KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <p className="text-xs font-medium text-gray-500">{t.totalIncome}</p>
          <p className="font-mono-num text-2xl font-bold text-[#111827] mt-2">
            {summary.recordCount > 0 ? formatINR(summary.totalIncome) : '—'}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {language === 'te'
              ? `${summary.recordCount} మొత్తం లెడ్జర్ నమోదులు`
              : `${summary.recordCount} total ledger entries`}
          </p>
        </div>

        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <p className="text-xs font-medium text-gray-500">{t.totalExpenses}</p>
          <p className="font-mono-num text-2xl font-bold text-[#111827] mt-2">
            {summary.recordCount > 0 ? formatINR(summary.totalExpenses) : '—'}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {language === 'te' ? 'ప్రధాన ఖర్చు: ' : 'Top cost: '}
            {summary.expenseBreakdown[0]?.category
              ? localizeFinancialCategory(summary.expenseBreakdown[0].category, language)
              : language === 'te'
                ? 'నమోదు కాలేదు'
                : 'None recorded'}
          </p>
        </div>

        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-gray-500">
              {summary.recordCount > 0
                ? summary.isProfit
                  ? t.netProfit
                  : t.netLoss
                : language === 'te'
                  ? 'నికర లాభం / నష్టం'
                  : 'Net Profit / Loss'}
            </p>
            {summary.recordCount > 0 &&
              (summary.isProfit ? (
                <TrendingUp className="w-4 h-4 text-[#166534]" />
              ) : (
                <TrendingDown className="w-4 h-4 text-red-600" />
              ))}
          </div>
          <p
            className={`font-mono-num text-2xl font-bold mt-2 ${
              summary.recordCount === 0
                ? 'text-gray-400'
                : summary.isProfit
                  ? 'text-[#166534]'
                  : 'text-red-600'
            }`}
          >
            {summary.recordCount > 0
              ? `${summary.isProfit ? '+' : '-'}${formatINR(Math.abs(summary.netProfitOrLoss))}`
              : '—'}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {language === 'te' ? 'మార్జిన్: ' : 'Margin: '}
            <span className="font-mono-num">
              {summary.recordCount > 0
                ? summary.profitMarginPct === null
                  ? language === 'te'
                    ? 'లెక్కించలేం'
                    : 'N/A'
                  : `${summary.profitMarginDecimal ?? summary.profitMarginPct}%`
                : language === 'te'
                  ? 'లెక్కించలేం'
                  : 'N/A'}
            </span>
          </p>
        </div>

        <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
          <p className="text-xs font-medium text-gray-500">{t.totalSavings}</p>
          <p className="font-mono-num text-2xl font-bold text-[#14532D] mt-2">
            {summary.recordCount > 0 ? formatINR(summary.totalSavings) : '—'}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {language === 'te' ? 'సేవ్ చేసిన ప్రణాళికలు: ' : 'Saved Plans: '}
            <span className="font-mono-num font-semibold">{savedPlans.length}</span>
          </p>
        </div>
      </div>

      {/* Main Chart + 30-Day Improvement Plan Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-[#E2E8E5] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#111827]">
                {language === 'te'
                  ? 'నెలవారీ ఆదాయం, ఖర్చులు & లాభం'
                  : 'Monthly Revenue, Expenses & Net Profit'}
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                {language === 'te'
                  ? 'మీ PostgreSQL లెడ్జర్ నమోదుల నుండి నేరుగా లెక్కించబడింది'
                  : 'Calculated directly from your PostgreSQL ledger entries'}
              </p>
            </div>
          </div>

          {summary.monthlySeries.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center border border-dashed border-gray-300 rounded-lg p-6">
              <p className="text-sm font-medium text-gray-700">
                {language === 'te'
                  ? 'ఇంకా ఆర్థిక నమోదులు ఏవీ లేవు'
                  : 'No financial records logged yet'}
              </p>
              <p className="text-xs text-gray-500 mt-1 max-w-sm">
                {language === 'te'
                  ? 'నెలవారీ లాభం మరియు నష్టాలను చూడటానికి ఆర్థిక విశ్లేషణలో రోజువారీ అమ్మకాలు మరియు ఖర్చులను నమోదు చేయండి.'
                  : 'Add daily sales and expenses in Financial Analysis to visualize monthly profit and loss trends.'}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('financials')}
                className="mt-4 px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-xs font-semibold"
              >
                {language === 'te' ? 'మొదటి నమోదు చేయండి' : 'Log First Entry'}
              </button>
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={summary.monthlySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E5" />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#4B5563' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#4B5563' }} />
                  <Tooltip
                    formatter={(value: unknown) => formatINR(Number(value ?? 0))}
                    contentStyle={{
                      borderRadius: '8px',
                      borderColor: '#E2E8E5',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="income"
                    name={language === 'te' ? 'ఆదాయం (₹)' : 'Income (₹)'}
                    fill="#14532D"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="expenses"
                    name={language === 'te' ? 'ఖర్చులు (₹)' : 'Expenses (₹)'}
                    fill="#9CA3AF"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="netProfit"
                    name={language === 'te' ? 'నికర లాభం (₹)' : 'Net Profit (₹)'}
                    fill="#16A34A"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* 30-Day Improvement Plan Progress */}
        <div className="lg:col-span-4 bg-white border border-[#E2E8E5] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#111827]">
                {language === 'te' ? '30-రోజుల మెరుగుదల ప్రణాళిక' : '30-Day Action Plan'}
              </h2>
              <span className="font-mono-num text-xs font-semibold text-[#14532D]">
                {planProgressPct}%
              </span>
            </div>
            <div className="w-full h-2 bg-[#F6F8F7] border border-[#E2E8E5] rounded-full overflow-hidden mt-3">
              <div
                className="h-full bg-[#166534] transition-all"
                style={{ width: `${planProgressPct}%` }}
              />
            </div>

            <div className="mt-4 space-y-3">
              {plans.length === 0 ? (
                <p className="text-xs text-gray-500 leading-relaxed py-4">
                  {language === 'te'
                    ? '30-రోజుల కార్యాచరణ చెక్‌లిస్ట్ పొందడానికి నష్ట నివారణ సహాయకుడిని ఉపయోగించండి.'
                    : 'Run the Loss Recovery Assistant to generate a tailored 30-day action checklist.'}
                </p>
              ) : (
                plans.slice(0, 3).map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-lg border border-[#E2E8E5] bg-[#F6F8F7]"
                  >
                    <div className="flex items-center justify-between text-xs text-gray-500">
                      <span>{item.dayRange}</span>
                      <span className="capitalize font-medium text-[#14532D]">
                        {localizePlanStatus(item.status, language)}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#111827] mt-1">{item.title}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('loss')}
            className="mt-5 w-full py-2.5 px-4 rounded-lg border border-[#E2E8E5] hover:bg-[#F0FDF4] text-xs font-semibold text-[#14532D] inline-flex items-center justify-center gap-2"
          >
            <span>
              {language === 'te' ? 'నష్ట నివారణ సహాయకుడు తెరవండి' : 'Open Recovery Assistant'}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Saved Business Plans & Recent AI Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#111827] inline-flex items-center gap-2">
              <BookmarkCheck className="w-4 h-4 text-[#14532D]" />
              <span>
                {language === 'te'
                  ? `సేవ్ చేసిన వ్యాపార ప్రణాళికలు (${savedPlans.length})`
                  : `Saved Business Plans (${savedPlans.length})`}
              </span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('start')}
              className="text-xs font-semibold text-[#14532D] hover:underline"
            >
              {language === 'te' ? '+ కొత్త ప్రణాళిక' : '+ New Plan'}
            </button>
          </div>

          {savedPlans.length === 0 ? (
            <p className="text-xs text-gray-500 py-6 text-center">
              {language === 'te'
                ? 'ఇంకా సేవ్ చేసిన ప్రణాళికలు లేవు. దశ 1 లో కొత్త ప్రణాళికను రూపొందించి సేవ్ చేయండి.'
                : 'No saved business plans yet. Generate a launch plan in Stage 1 to save it here.'}
            </p>
          ) : (
            <div className="divide-y divide-[#E2E8E5]">
              {savedPlans.map((sp) => {
                const isOpen = expandedPlanId === sp.id;
                let parsed: ParsedSavedPlan | null = null;
                if (isOpen) {
                  try {
                    parsed = JSON.parse(sp.contentJson) as ParsedSavedPlan;
                  } catch {
                    parsed = null;
                  }
                }
                return (
                  <div key={sp.id} className="py-3 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setExpandedPlanId(isOpen ? null : sp.id)}
                        className="text-left min-w-0 flex-1"
                      >
                        <p className="text-sm font-semibold text-[#111827]">{sp.title}</p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {localizeCategory(sp.businessType, language)} · {sp.location} ·{' '}
                          {language === 'te' ? 'బడ్జెట్ ' : 'Budget '}
                          <span className="font-mono-num">{formatINR(sp.investmentInr)}</span>
                        </p>
                        <p className="text-xs text-gray-600 mt-1 line-clamp-2">{sp.summary}</p>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setExpandedPlanId(isOpen ? null : sp.id)}
                          className="p-1.5 text-gray-400 hover:text-[#14532D]"
                          aria-label={language === 'te' ? 'ప్రణాళిక వివరాలు చూడండి' : 'Toggle plan details'}
                        >
                          {isOpen ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSavedPlan(sp.id)}
                          className="p-1.5 text-gray-400 hover:text-red-600"
                          aria-label={language === 'te' ? 'సేవ్ చేసిన ప్రణాళిక తొలగించండి' : 'Delete saved plan'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {isOpen && parsed && (
                      <div className="p-4 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5] space-y-3 text-xs text-gray-700">
                        {parsed.ideaAnalysis && (
                          <p className="leading-relaxed">{parsed.ideaAnalysis}</p>
                        )}
                        {Array.isArray(parsed.investmentPlan) &&
                          parsed.investmentPlan.length > 0 && (
                            <div>
                              <p className="font-semibold text-[#111827] mb-1">
                                {language === 'te' ? 'పెట్టుబడి విభజన:' : 'Investment Breakdown:'}
                              </p>
                              <ul className="space-y-1">
                                {parsed.investmentPlan.map((row, idx) => (
                                  <li key={idx} className="flex justify-between gap-2">
                                    <span>{row.item}</span>
                                    <span className="font-mono-num font-semibold text-[#14532D]">
                                      {formatINR(row.estimatedInr)}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        {Array.isArray(parsed.launchSteps) && parsed.launchSteps.length > 0 && (
                          <div>
                            <p className="font-semibold text-[#111827] mb-1">
                              {language === 'te' ? 'ప్రారంభ దశలు:' : 'Launch Steps:'}
                            </p>
                            <ol className="list-decimal pl-4 space-y-0.5">
                              {parsed.launchSteps.map((s, idx) => (
                                <li key={idx}>{s}</li>
                              ))}
                            </ol>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#111827]">
              {language === 'te'
                ? `ఇటీవలి AI సూచనలు (${aiHistory.length})`
                : `Recent AI Recommendations (${aiHistory.length})`}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('advisor')}
              className="text-xs font-semibold text-[#14532D] hover:underline"
            >
              {language === 'te' ? 'పూర్తి చరిత్ర చూడండి →' : 'View Full History →'}
            </button>
          </div>
          {aiHistory.length === 0 ? (
            <p className="text-xs text-gray-500 py-6 text-center">
              {language === 'te'
                ? 'వ్యక్తిగత సూచనలను సేవ్ చేయడానికి AI సలహాదారుని ప్రశ్న అడగండి.'
                : 'Ask a question in the AI Advisor to save personalized recommendations here.'}
            </p>
          ) : (
            <div className="divide-y divide-[#E2E8E5]">
              {aiHistory.slice(0, 5).map((item) => (
                <div key={item.id} className="py-3 space-y-0.5">
                  <p className="text-[11px] text-gray-500">
                    <span className="font-semibold text-[#14532D]">
                      {localizeModuleType(item.moduleType, language)}
                    </span>{' '}
                    · {item.language === 'te' ? 'తెలుగు' : 'English'} ·{' '}
                    <span className="font-mono-num">
                      {formatDateLocalized(item.createdAt, language)}
                    </span>
                  </p>
                  <p className="text-sm font-medium text-[#111827]">{item.summary}</p>
                  <p className="text-xs text-gray-600 truncate">
                    {language === 'te' ? 'ప్రశ్న: ' : 'Q: '}
                    {item.prompt}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Private Entrepreneur Guidance Feedback & Progress */}
      <GuidanceFeedbackDashboardSection
        language={language}
        isAuthenticated={Boolean(user && user.id > 0)}
      />

      {/* Dedicated Dashboard Access: Financial Analysis & Predictor & What-If */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('financials')}
          className="bg-white border border-[#E2E8E5] hover:border-[#14532D] rounded-xl p-5 text-left transition-colors flex items-start justify-between gap-4"
        >
          <div className="min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] flex items-center justify-center mb-3">
              <Wallet className="w-5 h-5 text-[#14532D]" />
            </div>
            <h3 className="text-sm font-semibold text-[#111827]">
              {language === 'te' ? 'ఆర్థిక విశ్లేషణ' : 'Financial Analysis'}
            </h3>
            <p className="text-xs text-gray-600 mt-1">
              {language === 'te'
                ? 'రోజువారీ ఆదాయం, ఖర్చులు, నికర లాభం లేదా నష్టం మరియు నెలవారీ అంచనాను నమోదు చేసి చూడండి.'
                : 'Log daily income and expenses, review accurate profit or loss calculations, and track monthly forecasts.'}
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-[#14532D] shrink-0 mt-1" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('simulator')}
          className="bg-white border border-[#E2E8E5] hover:border-[#14532D] rounded-xl p-5 text-left transition-colors flex items-start justify-between gap-4"
        >
          <div className="min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] flex items-center justify-center mb-3">
              <Calculator className="w-5 h-5 text-[#14532D]" />
            </div>
            <h3 className="text-sm font-semibold text-[#111827]">
              {language === 'te' ? 'అంచనా & వాట్-ఇఫ్' : 'Predictor & What-If'}
            </h3>
            <p className="text-xs text-gray-600 mt-1">
              {language === 'te'
                ? 'ధరలు, అమ్మకాలు లేదా ఖర్చులు మారితే మీ లాభం ఎలా మారుతుందో ముందుగానే పరీక్షించి చూడండి.'
                : 'Test how changes in sales, pricing, fixed expenses, or new products impact your profit and cash flow.'}
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-[#14532D] shrink-0 mt-1" />
        </button>
      </div>

      {/* Quick Actions Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('advisor')}
          className="bg-white border border-[#E2E8E5] hover:border-[#14532D] rounded-xl p-5 text-left transition-colors"
        >
          <MessageSquareText className="w-5 h-5 text-[#14532D] mb-2.5" />
          <h3 className="text-sm font-semibold text-[#111827]">
            {language === 'te' ? 'AI వ్యాపార సలహాదారుని అడగండి' : 'Ask AI Business Advisor'}
          </h3>
          <p className="text-xs text-gray-600 mt-1">
            {language === 'te'
              ? 'నాలెడ్జ్ బేస్ ఆధారంగా కస్టమర్ ఆకర్షణ, మార్కెటింగ్ మరియు ధర నిర్ణయ సూచనలు పొందండి.'
              : 'Get customer attraction, marketing, and pricing guidance cited from our knowledge base.'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('voice')}
          className="bg-white border border-[#E2E8E5] hover:border-[#14532D] rounded-xl p-5 text-left transition-colors"
        >
          <Mic className="w-5 h-5 text-[#166534] mb-2.5" />
          <h3 className="text-sm font-semibold text-[#111827]">
            {language === 'te' ? 'తెలుగు & English వాయిస్ డెస్క్' : 'Telugu & English Voice Desk'}
          </h3>
          <p className="text-xs text-gray-600 mt-1">
            {language === 'te'
              ? 'మీ ప్రశ్నను మాట్లాడి, సమాధానాన్ని వినండి.'
              : 'Speak your question, verify the recognized transcript, and listen to spoken guidance.'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('schemes')}
          className="bg-white border border-[#E2E8E5] hover:border-[#14532D] rounded-xl p-5 text-left transition-colors"
        >
          <Landmark className="w-5 h-5 text-[#14532D] mb-2.5" />
          <h3 className="text-sm font-semibold text-[#111827]">
            {language === 'te'
              ? 'ప్రభుత్వ పథకాలు & రుణాలు చూడండి'
              : 'Explore Govt Schemes & Loans'}
          </h3>
          <p className="text-xs text-gray-600 mt-1">
            {language === 'te'
              ? 'MUDRA, PMEGP, PM విశ్వకర్మ, CGTMSE మరియు రాష్ట్ర పథకాలను పోల్చండి.'
              : 'Filter and compare MUDRA, PMEGP, PM Vishwakarma, CGTMSE, and state incentives.'}
          </p>
        </button>
      </div>
    </div>
  );
}

interface BusinessProfilePageProps {
  language: LanguageCode;
  profile: BusinessProfile | null;
  onSaveProfile: (payload: {
    entrepreneurName: string;
    village: string;
    district: string;
    state: string;
    businessName: string;
    category: string;
    businessStage?: BusinessStage | null;
    experienceYears: number;
    startingBudget: number;
    employeeCount: number;
    monthlyTargetRevenue: number;
    monthlySavingsGoal: number;
    goals: string;
  }) => Promise<void>;
  onLoadDemo: () => Promise<void>;
}

export function BusinessProfilePage({
  language,
  profile,
  onSaveProfile,
  onLoadDemo,
}: BusinessProfilePageProps) {
  const [entrepreneurName, setEntrepreneurName] = useState(profile?.entrepreneurName ?? '');
  const [village, setVillage] = useState(profile?.village ?? '');
  const [district, setDistrict] = useState(profile?.district ?? 'Guntur');
  const [state, setState] = useState(profile?.state ?? 'Andhra Pradesh');
  const [businessName, setBusinessName] = useState(profile?.businessName ?? '');
  const [category, setCategory] = useState(profile?.category ?? BUSINESS_CATEGORIES[0]);
  const [businessStage, setBusinessStage] = useState<BusinessStage>(
    profile?.businessStage ?? 'running',
  );
  const [experienceYears, setExperienceYears] = useState(String(profile?.experienceYears ?? 1));
  const [startingBudget, setStartingBudget] = useState(String(profile?.startingBudget ?? 25000));
  const [employeeCount, setEmployeeCount] = useState(String(profile?.employeeCount ?? 1));
  const [monthlyTargetRevenue, setMonthlyTargetRevenue] = useState(
    String(profile?.monthlyTargetRevenue ?? 30000),
  );
  const [monthlySavingsGoal, setMonthlySavingsGoal] = useState(
    String(profile?.monthlySavingsGoal ?? 5000),
  );
  const [goals, setGoals] = useState(profile?.goals ?? '');
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setEntrepreneurName(profile.entrepreneurName);
      setVillage(profile.village);
      setDistrict(profile.district);
      setState(profile.state);
      setBusinessName(profile.businessName);
      setCategory(profile.category);
      if (profile.businessStage) setBusinessStage(profile.businessStage);
      setExperienceYears(String(profile.experienceYears));
      setStartingBudget(String(profile.startingBudget));
      setEmployeeCount(String(profile.employeeCount));
      setMonthlyTargetRevenue(String(profile.monthlyTargetRevenue));
      setMonthlySavingsGoal(String(profile.monthlySavingsGoal));
      setGoals(profile.goals);
    }
  }, [profile]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await onSaveProfile({
        entrepreneurName,
        village,
        district,
        state,
        businessName,
        category,
        businessStage,
        experienceYears: Number(experienceYears) || 0,
        startingBudget: Number(startingBudget) || 0,
        employeeCount: Number(employeeCount) || 1,
        monthlyTargetRevenue: Number(monthlyTargetRevenue) || 0,
        monthlySavingsGoal: Number(monthlySavingsGoal) || 0,
        goals,
      });
      setStatusMessage(
        language === 'te'
          ? 'మీ వ్యాపార వివరాలు సేవ్ చేయబడ్డాయి. ఇకపై సలహాలు వీటి ఆధారంగా వస్తాయి.'
          : 'Business profile saved to PostgreSQL and connected to HopeSync advisory.',
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : language === 'te'
            ? 'ప్రొఫైల్ సేవ్ కాలేదు.'
            : 'Failed to save profile.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#111827]">
            {language === 'te' ? 'స్మార్ట్ వ్యాపార ప్రొఫైల్' : 'Business Profile'}
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            {language === 'te'
              ? 'సలహాలు, పథకాల ఎంపిక మరియు ఆర్థిక ప్రణాళికను వ్యక్తిగతీకరించడానికి HopeSync ఈ వివరాలను ఉపయోగిస్తుంది.'
              : 'HopeSync uses these details to personalize advisory guidance, scheme matching, and financial planning.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onLoadDemo}
          className="px-4 py-2 rounded-lg border border-[#E2E8E5] hover:bg-[#F6F8F7] text-xs font-semibold text-gray-800 whitespace-nowrap shrink-0"
        >
          {language === 'te' ? 'డెమో ప్రొఫైల్ లోడ్ చేయండి' : 'Load Demo Profile'}
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-5"
      >
        {statusMessage && (
          <div className="p-3.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[#14532D] text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}
        {errorMessage && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
            {errorMessage}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {language === 'te' ? 'పారిశ్రామికవేత్త పేరు *' : 'Entrepreneur Name *'}
            </label>
            <input
              type="text"
              required
              value={entrepreneurName}
              onChange={(e) => setEntrepreneurName(e.target.value)}
              placeholder={language === 'te' ? 'ఉదా: పద్మ కుమారి' : 'e.g., Padma Kumari'}
              className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {language === 'te' ? 'వ్యాపారం పేరు *' : 'Business Name *'}
            </label>
            <input
              type="text"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder={
                language === 'te'
                  ? 'ఉదా: శ్రీ సాయి కిరాణా & జనరల్ స్టోర్'
                  : 'e.g., Sri Sai Kirana & General Store'
              }
              className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {language === 'te' ? 'ప్రస్తుత వ్యాపార దశ *' : 'Current Business Stage *'}
            </label>
            <select
              value={businessStage}
              onChange={(e) => setBusinessStage(e.target.value as BusinessStage)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            >
              <option value="start">
                {language === 'te'
                  ? 'దశ 1: కొత్త వ్యాపార ప్రణాళిక / ప్రారంభం'
                  : 'Stage 1: Planning / Starting a Business'}
              </option>
              <option value="running">
                {language === 'te'
                  ? 'దశ 2: ఇప్పటికే నడుస్తున్న వ్యాపారం'
                  : 'Stage 2: Already Running a Business'}
              </option>
              <option value="loss">
                {language === 'te'
                  ? 'దశ 3: నష్టాలు / పునరుద్ధరణ అవసరం'
                  : 'Stage 3: Facing Losses / Needs Recovery'}
              </option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {language === 'te' ? 'వ్యాపార వర్గం *' : 'Business Category *'}
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            >
              {BUSINESS_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {localizeCategory(cat, language)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {language === 'te' ? 'గ్రామం / పట్టణం *' : 'Village / Town *'}
            </label>
            <input
              type="text"
              required
              value={village}
              onChange={(e) => setVillage(e.target.value)}
              placeholder={language === 'te' ? 'ఉదా: తెనాలి / మంగళగిరి' : 'e.g., Tenali / Mangalagiri'}
              className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {language === 'te' ? 'జిల్లా *' : 'District *'}
            </label>
            <select
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            >
              {AP_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {localizeDistrict(d, language)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {language === 'te' ? 'రాష్ట్రం' : 'State'}
            </label>
            <input
              type="text"
              value={state}
              onChange={(e) => setState(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {language === 'te' ? 'వ్యాపార అనుభవం (సంవత్సరాలు)' : 'Business Experience (Years)'}
            </label>
            <input
              type="number"
              min={0}
              max={60}
              value={experienceYears}
              onChange={(e) => setExperienceYears(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {language === 'te' ? 'ప్రారంభ పెట్టుబడి (₹)' : 'Starting Budget (₹)'}
            </label>
            <input
              type="number"
              min={0}
              value={startingBudget}
              onChange={(e) => setStartingBudget(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {language === 'te'
                ? 'ఉద్యోగుల సంఖ్య (యజమానితో కలిపి)'
                : 'Number of Employees (including owner)'}
            </label>
            <input
              type="number"
              min={1}
              max={500}
              value={employeeCount}
              onChange={(e) => setEmployeeCount(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {language === 'te' ? 'నెలవారీ ఆదాయ లక్ష్యం (₹)' : 'Monthly Revenue Target (₹)'}
            </label>
            <input
              type="number"
              min={0}
              value={monthlyTargetRevenue}
              onChange={(e) => setMonthlyTargetRevenue(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {language === 'te' ? 'నెలవారీ పొదుపు లక్ష్యం (₹)' : 'Monthly Savings Goal (₹)'}
            </label>
            <input
              type="number"
              min={0}
              value={monthlySavingsGoal}
              onChange={(e) => setMonthlySavingsGoal(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            {language === 'te'
              ? 'వ్యాపార లక్ష్యాలు & ప్రస్తుత సవాళ్లు *'
              : 'Business Goals & Current Challenges *'}
          </label>
          <textarea
            required
            rows={3}
            value={goals}
            onChange={(e) => setGoals(e.target.value)}
            placeholder={
              language === 'te'
                ? 'వచ్చే 6 నెలల్లో మీరు ఏమి సాధించాలనుకుంటున్నారో వివరించండి (ఉదా: స్టాక్ పెంపు, MUDRA రుణం).'
                : 'Describe what you want to achieve in the next 6 months (e.g., reduce credit sales, expand stock, apply for MUDRA loan).'
            }
            className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
          />
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 text-white text-sm font-semibold transition-colors"
          >
            {saving
              ? language === 'te'
                ? 'సేవ్ అవుతోంది...'
                : 'Saving Profile...'
              : UI_TEXT[language].saveProfile}
          </button>
        </div>
      </form>
    </div>
  );
}
