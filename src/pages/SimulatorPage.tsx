import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Calculator,
  Info,
  Loader2,
  SlidersHorizontal,
  TrendingUp,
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
import { authFetch } from '../lib/firebase.ts';
import { formatINR, localizeRiskLevel } from '../lib/i18n.ts';
import type {
  AppPage,
  BusinessProfile,
  FinancialSummary,
  LanguageCode,
} from '../types/app.ts';

interface FutureResult {
  assumptions: {
    initialInvestment: number;
    expectedMonthlyRevenue: number;
    monthlyExpenses: number;
    estimatedFixedCosts: number;
    estimatedVariableCosts: number;
  };
  estimatedMonthlyProfit: number;
  profitMarginPct: number;
  annualizedNetProfit: number;
  breakEvenMonthlyRevenue: number | null;
  paybackMonths: number | null;
  riskLevel: 'low' | 'moderate' | 'high';
  riskIndicators: string[];
  riskIndicatorsTe: string[];
  scenarios: Array<{
    key: string;
    label: string;
    labelTe: string;
    monthlyRevenue: number;
    monthlyExpenses: number;
    monthlyNetProfit: number;
    profitMarginPct: number;
    annualNetProfit: number;
    paybackMonths: number | null;
  }>;
  disclaimer: string;
  disclaimerTe: string;
}

interface WhatIfResult {
  before: {
    monthlyRevenue: number;
    fixedExpenses: number;
    variableExpenses: number;
    totalExpenses: number;
    netProfitOrLoss: number;
    profitMarginPct: number;
    breakEvenRevenue: number | null;
    cashRunwayMonths: number | null;
  };
  after: {
    monthlyRevenue: number;
    fixedExpenses: number;
    variableExpenses: number;
    totalExpenses: number;
    netProfitOrLoss: number;
    profitMarginPct: number;
    breakEvenRevenue: number | null;
    cashRunwayMonths: number | null;
  };
  delta: {
    revenueInr: number;
    expensesInr: number;
    profitInr: number;
    marginPts: number;
  };
  insights: string[];
  insightsTe: string[];
}

interface SimulatorPageProps {
  language: LanguageCode;
  profile: BusinessProfile | null;
  summary: FinancialSummary;
  isAuthenticated: boolean;
  onNavigate: (page: AppPage) => void;
}

export function SimulatorPage({
  language,
  profile,
  summary,
  isAuthenticated,
  onNavigate,
}: SimulatorPageProps) {
  const isTe = language === 'te';
  const [tab, setTab] = useState<'predictor' | 'whatif'>('predictor');

  const actualAvgRev =
    summary.recordCount > 0 && summary.monthlySeries.length > 0
      ? Math.round(summary.totalIncome / summary.monthlySeries.length)
      : 0;
  const actualAvgExp =
    summary.recordCount > 0 && summary.monthlySeries.length > 0
      ? Math.round(summary.totalExpenses / summary.monthlySeries.length)
      : 0;

  // Stage 1 planning data seeds Predictor & What-If (never treated as actual transactions)
  const stage1Investment =
    profile && profile.startingBudget > 0 ? profile.startingBudget : 0;
  const stage1ExpectedRev =
    profile && profile.monthlyTargetRevenue > 0
      ? profile.monthlyTargetRevenue
      : actualAvgRev;
  const stage1Location = profile
    ? [profile.village, profile.district].filter(Boolean).join(', ')
    : '';

  // Predictor state
  const [initialInvestment, setInitialInvestment] = useState(String(stage1Investment));
  const [expectedRevenue, setExpectedRevenue] = useState(String(stage1ExpectedRev));
  const [monthlyExpenses, setMonthlyExpenses] = useState(String(actualAvgExp));
  const [fixedSharePct, setFixedSharePct] = useState('40');
  const [category, setCategory] = useState(profile?.category ?? '');
  const [location, setLocation] = useState(stage1Location);
  const [demand, setDemand] = useState<'low' | 'medium' | 'high'>('medium');
  const [predLoading, setPredLoading] = useState(false);
  const [predError, setPredError] = useState<string | null>(null);
  const [predResult, setPredResult] = useState<FutureResult | null>(null);

  // What-If state
  const [wiRev, setWiRev] = useState(String(stage1ExpectedRev));
  const [wiFixed, setWiFixed] = useState(String(Math.round(actualAvgExp * 0.4)));
  const [wiVar, setWiVar] = useState(String(Math.round(actualAvgExp * 0.6)));
  const [wiCash, setWiCash] = useState(String(Math.max(0, summary.totalSavings || 0)));
  const [salesPct, setSalesPct] = useState('-20');
  const [rentDelta, setRentDelta] = useState('0');
  const [varPct, setVarPct] = useState('0');
  const [newProdRev, setNewProdRev] = useState('0');
  const [newProdCost, setNewProdCost] = useState('0');
  const [wiLoading, setWiLoading] = useState(false);
  const [wiError, setWiError] = useState<string | null>(null);
  const [wiResult, setWiResult] = useState<WhatIfResult | null>(null);

  // Keep planning inputs aligned when Stage 1 profile loads or updates
  useEffect(() => {
    const nextInv = profile && profile.startingBudget > 0 ? profile.startingBudget : 0;
    const nextRev =
      profile && profile.monthlyTargetRevenue > 0
        ? profile.monthlyTargetRevenue
        : actualAvgRev;
    const nextLoc = profile
      ? [profile.village, profile.district].filter(Boolean).join(', ')
      : '';
    setInitialInvestment(String(nextInv));
    setExpectedRevenue(String(nextRev));
    setWiRev(String(nextRev));
    if (profile?.category) setCategory(profile.category);
    if (nextLoc) setLocation(nextLoc);
  }, [
    profile?.startingBudget,
    profile?.monthlyTargetRevenue,
    profile?.category,
    profile?.village,
    profile?.district,
    profile?.updatedAt,
    actualAvgRev,
  ]);

  // Sync baseline expenses & cash reserve from actual ledger when transactions change
  useEffect(() => {
    setMonthlyExpenses(String(actualAvgExp));
    setWiFixed(String(Math.round(actualAvgExp * 0.4)));
    setWiVar(String(Math.round(actualAvgExp * 0.6)));
    setWiCash(String(Math.max(0, summary.totalSavings || 0)));
  }, [actualAvgExp, summary.totalSavings]);

  const runPredictor = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onNavigate('login');
      return;
    }
    setPredLoading(true);
    setPredError(null);
    try {
      const res = await authFetch('/api/tools/future-predictor', {
        method: 'POST',
        body: JSON.stringify({
          initialInvestment: Number(initialInvestment) || 0,
          expectedMonthlyRevenue: Number(expectedRevenue) || 0,
          monthlyExpenses: Number(monthlyExpenses) || 0,
          fixedCostSharePct: Number(fixedSharePct) || 40,
          businessCategory: category,
          location,
          customerDemand: demand,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error || (isTe ? 'అంచనా లెక్కించలేకపోయాము.' : 'Projection failed.'),
        );
      }
      setPredResult(data);
    } catch (err) {
      setPredError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'అంచనా లెక్కించలేకపోయాము.'
            : 'Unable to calculate projection.',
      );
    } finally {
      setPredLoading(false);
    }
  };

  const runWhatIf = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onNavigate('login');
      return;
    }
    setWiLoading(true);
    setWiError(null);
    try {
      const res = await authFetch('/api/tools/what-if', {
        method: 'POST',
        body: JSON.stringify({
          monthlyRevenue: Number(wiRev) || 0,
          fixedExpenses: Number(wiFixed) || 0,
          variableExpenses: Number(wiVar) || 0,
          availableCash: Number(wiCash) || 0,
          salesChangePct: Number(salesPct) || 0,
          rentOrFixedChangeInr: Number(rentDelta) || 0,
          variableExpenseChangePct: Number(varPct) || 0,
          newProductRevenueInr: Number(newProdRev) || 0,
          newProductCostInr: Number(newProdCost) || 0,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error || (isTe ? 'సిమ్యులేషన్ విఫలమైంది.' : 'Simulation failed.'),
        );
      }
      setWiResult(data);
    } catch (err) {
      setWiError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'సిమ్యులేషన్ రన్ చేయలేకపోయాము.'
            : 'Unable to run simulation.',
      );
    } finally {
      setWiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#14532D] inline-flex items-center gap-1.5">
            <Calculator className="w-3.5 h-3.5" />
            <span>
              {isTe
                ? 'ఖచ్చితమైన బ్యాకెండ్ గణనలు (AI అంచనా కాదు)'
                : 'Deterministic Backend Calculations'}
            </span>
          </p>
          <h1 className="font-display text-2xl font-bold text-[#111827] mt-1">
            {isTe
              ? 'భవిష్యత్ అంచనా & వాట్-ఇఫ్ సిమ్యులేటర్'
              : 'Business Future Predictor & What-If Simulator'}
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            {isTe
              ? 'పెట్టుబడి తిరిగి వచ్చే సమయం, బ్రేక్-ఈవెన్ పాయింట్ మరియు అమ్మకాలు/ఖర్చుల మార్పుల ప్రభావాన్ని పరీక్షించండి.'
              : 'Calculate estimated profit, margin, break-even point, and test Before vs. After scenarios before spending money.'}
          </p>
        </div>

        <div className="inline-flex p-1 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5] shrink-0">
          <button
            type="button"
            onClick={() => setTab('predictor')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 ${
              tab === 'predictor' ? 'bg-[#14532D] text-white' : 'text-gray-700 hover:bg-white'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>{isTe ? 'భవిష్యత్ అంచనా' : 'Future Predictor'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('whatif')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 ${
              tab === 'whatif' ? 'bg-[#14532D] text-white' : 'text-gray-700 hover:bg-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{isTe ? 'వాట్-ఇఫ్ సిమ్యులేటర్' : 'What-If Simulator'}</span>
          </button>
        </div>
      </div>

      {/* Explicit Planning vs Actual Separation Banner */}
      <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl px-4 py-3 flex flex-wrap items-start justify-between gap-3 text-xs text-[#14532D]">
        <div className="flex items-start gap-2 max-w-3xl">
          <Info className="w-4 h-4 mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">
              {isTe
                ? 'అంచనా / ప్రణాళికా సాధనం మాత్రమే — వాస్తవ లావాదేవీలుగా సేవ్ చేయబడదు'
                : 'Predicted / Planning Data Only — Never Saved as Actual Transactions'}
            </p>
            <p className="text-[#166534] mt-0.5">
              {isTe
                ? 'ప్రారంభ విలువలు మీ దశ 1 ప్రారంభ పెట్టుబడి మరియు అంచనా ఆదాయం నుండి తీసుకోబడ్డాయి. మీరు ఏ విలువనైనా మార్చి పరీక్షించుకోవచ్చు. వాస్తవ లాభం/నష్టం కోసం ఆర్థిక విశ్లేషణ విభాగాన్ని చూడండి.'
                : 'Initial values come from your Stage 1 startup investment and expected monthly revenue (plus actual ledger averages if recorded). Edit any number to test scenarios — simulated results remain separate from actual financial records.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 shrink-0 font-mono-num">
          <span className="px-2.5 py-1 rounded bg-white border border-[#BBF7D0]">
            {isTe ? 'వాస్తవ ఆదాయం: ' : 'Actual Income: '}
            {formatINR(summary.totalIncome)}
          </span>
          <span className="px-2.5 py-1 rounded bg-white border border-[#BBF7D0]">
            {isTe ? 'వాస్తవ ఖర్చులు: ' : 'Actual Expenses: '}
            {formatINR(summary.totalExpenses)}
          </span>
        </div>
      </div>

      {tab === 'predictor' && (
        <div className="space-y-6">
          <form
            onSubmit={runPredictor}
            className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {isTe ? 'ప్రారంభ పెట్టుబడి (₹)' : 'Initial Investment (₹)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={initialInvestment}
                  onChange={(e) => setInitialInvestment(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {isTe ? 'అంచనా నెలవారీ ఆదాయం (₹)' : 'Expected Monthly Revenue (₹)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={expectedRevenue}
                  onChange={(e) => setExpectedRevenue(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {isTe ? 'నెలవారీ ఖర్చులు (₹)' : 'Monthly Expenses (₹)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={monthlyExpenses}
                  onChange={(e) => setMonthlyExpenses(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {isTe ? 'స్థిర ఖర్చుల వాటా (%)' : 'Fixed Cost Share (%)'}
                </label>
                <input
                  type="number"
                  min={5}
                  max={95}
                  value={fixedSharePct}
                  onChange={(e) => setFixedSharePct(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {isTe ? 'వ్యాపార వర్గం' : 'Business Category'}
                </label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {isTe ? 'ప్రాంతం' : 'Location'}
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {isTe ? 'కస్టమర్ డిమాండ్' : 'Customer Demand'}
                </label>
                <select
                  value={demand}
                  onChange={(e) => setDemand(e.target.value as 'low' | 'medium' | 'high')}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm bg-white"
                >
                  <option value="low">{isTe ? 'తక్కువ' : 'Low'}</option>
                  <option value="medium">{isTe ? 'మధ్యస్థం' : 'Medium'}</option>
                  <option value="high">{isTe ? 'అధికం' : 'High'}</option>
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={predLoading}
                  className="w-full px-4 py-2.5 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  {predLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{isTe ? 'ఫలితాన్ని లెక్కించండి' : 'Calculate Projection'}</span>
                </button>
              </div>
            </div>
            {predError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {predError}
              </div>
            )}
          </form>

          {predResult && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
                  <p className="text-xs text-gray-500">
                    {isTe ? 'అంచనా నెలవారీ లాభం/నష్టం' : 'Est. Monthly Profit / Loss'}
                  </p>
                  <p
                    className={`font-mono-num text-2xl font-bold mt-1 ${
                      predResult.estimatedMonthlyProfit >= 0 ? 'text-[#14532D]' : 'text-red-700'
                    }`}
                  >
                    {formatINR(predResult.estimatedMonthlyProfit)}
                  </p>
                </div>
                <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
                  <p className="text-xs text-gray-500">
                    {isTe ? 'లాభాల మార్జిన్ (%)' : 'Profit Margin'}
                  </p>
                  <p className="font-mono-num text-2xl font-bold text-[#111827] mt-1">
                    {predResult.profitMarginPct}%
                  </p>
                </div>
                <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
                  <p className="text-xs text-gray-500">
                    {isTe ? 'బ్రేక్-ఈవెన్ నెలవారీ ఆదాయం' : 'Break-Even Monthly Revenue'}
                  </p>
                  <p className="font-mono-num text-2xl font-bold text-[#111827] mt-1">
                    {predResult.breakEvenMonthlyRevenue !== null
                      ? formatINR(predResult.breakEvenMonthlyRevenue)
                      : '—'}
                  </p>
                </div>
                <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
                  <p className="text-xs text-gray-500">
                    {isTe ? 'పెట్టుబడి తిరిగి వచ్చే కాలం' : 'Est. Payback Period'}
                  </p>
                  <p className="font-mono-num text-2xl font-bold text-[#111827] mt-1">
                    {predResult.paybackMonths !== null
                      ? `${predResult.paybackMonths} ${isTe ? 'నెలలు' : 'mo'}`
                      : '—'}
                  </p>
                </div>
              </div>

              <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-[#111827]">
                    {isTe ? 'దృష్టాంతాల పోలిక' : 'Scenario Comparison'}
                  </h2>
                  <span
                    className={`px-2.5 py-1 rounded text-xs font-semibold ${
                      predResult.riskLevel === 'high'
                        ? 'bg-red-100 text-red-800'
                        : predResult.riskLevel === 'moderate'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-[#DCFCE7] text-[#14532D]'
                    }`}
                  >
                    {isTe ? 'రిస్క్ స్థాయి:' : 'Risk Level:'}{' '}
                    {localizeRiskLevel(predResult.riskLevel, language)}
                  </span>
                </div>

                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={predResult.scenarios.map((s) => ({
                        name: isTe ? s.labelTe : s.label,
                        [isTe ? 'ఆదాయం' : 'Revenue']: s.monthlyRevenue,
                        [isTe ? 'ఖర్చులు' : 'Expenses']: s.monthlyExpenses,
                        [isTe ? 'లాభం' : 'Net Profit']: s.monthlyNetProfit,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E5" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey={isTe ? 'ఆదాయం' : 'Revenue'} fill="#166534" radius={[4, 4, 0, 0]} />
                      <Bar dataKey={isTe ? 'ఖర్చులు' : 'Expenses'} fill="#9CA3AF" radius={[4, 4, 0, 0]} />
                      <Bar dataKey={isTe ? 'లాభం' : 'Net Profit'} fill="#0EA5E9" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <ul className="list-disc pl-5 text-xs text-gray-700 space-y-1">
                  {(isTe ? predResult.riskIndicatorsTe : predResult.riskIndicators).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>

                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                  <span>{isTe ? predResult.disclaimerTe : predResult.disclaimer}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'whatif' && (
        <div className="space-y-6">
          <form
            onSubmit={runWhatIf}
            className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {isTe ? 'ప్రస్తుత నెలవారీ ఆదాయం (₹)' : 'Current Monthly Revenue (₹)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={wiRev}
                  onChange={(e) => setWiRev(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {isTe ? 'స్థిర ఖర్చులు (అద్దె, జీతాలు ₹)' : 'Fixed Expenses (₹)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={wiFixed}
                  onChange={(e) => setWiFixed(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {isTe ? 'మారే ఖర్చులు (సరుకు ₹)' : 'Variable Expenses (₹)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={wiVar}
                  onChange={(e) => setWiVar(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {isTe ? 'అందుబాటులో ఉన్న నగదు నిల్వ (₹)' : 'Available Cash Reserve (₹)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={wiCash}
                  onChange={(e) => setWiCash(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {isTe ? 'అమ్మకాల మార్పు (%)' : 'Sales Change (%)'}
                </label>
                <input
                  type="number"
                  value={salesPct}
                  onChange={(e) => setSalesPct(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {isTe ? 'అద్దె/స్థిర ఖర్చు మార్పు (₹)' : 'Rent / Fixed Change (₹)'}
                </label>
                <input
                  type="number"
                  value={rentDelta}
                  onChange={(e) => setRentDelta(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {isTe ? 'కొత్త ఉత్పత్తి ఆదాయం (₹)' : 'New Product Revenue (₹)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={newProdRev}
                  onChange={(e) => setNewProdRev(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  {isTe ? 'కొత్త ఉత్పత్తి ఖర్చు (₹)' : 'New Product Cost (₹)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={newProdCost}
                  onChange={(e) => setNewProdCost(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm font-mono-num"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSalesPct('-20');
                    setRentDelta('0');
                    setVarPct('0');
                  }}
                  className="px-2.5 py-1 rounded border border-[#E2E8E5] text-xs text-gray-700 hover:bg-[#F6F8F7]"
                >
                  {isTe ? 'అమ్మకాలు -20%' : 'Sales -20%'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSalesPct('0');
                    setRentDelta('2000');
                    setVarPct('0');
                  }}
                  className="px-2.5 py-1 rounded border border-[#E2E8E5] text-xs text-gray-700 hover:bg-[#F6F8F7]"
                >
                  {isTe ? 'అద్దె +₹2,000' : 'Rent +₹2,000'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSalesPct('15');
                    setVarPct('-5');
                  }}
                  className="px-2.5 py-1 rounded border border-[#E2E8E5] text-xs text-gray-700 hover:bg-[#F6F8F7]"
                >
                  {isTe ? 'డిమాండ్ +15%' : 'Demand +15%'}
                </button>
              </div>
              <button
                type="submit"
                disabled={wiLoading}
                className="px-5 py-2.5 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                {wiLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isTe ? 'సిమ్యులేట్ చేయండి' : 'Run Simulation'}</span>
              </button>
            </div>
            {wiError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {wiError}
              </div>
            )}
          </form>

          {wiResult && (
            <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-5">
              <h2 className="text-base font-semibold text-[#111827]">
                {isTe ? 'మార్పుకు ముందు vs తర్వాత' : 'Before vs. After Impact'}
              </h2>
              <div className="overflow-x-auto border border-[#E2E8E5] rounded-lg">
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="bg-[#F6F8F7] border-b border-[#E2E8E5] text-xs text-gray-600">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">{isTe ? 'కొలమానం' : 'Metric'}</th>
                      <th className="py-2.5 px-4 text-right font-semibold">{isTe ? 'ముందు' : 'Before'}</th>
                      <th className="py-2.5 px-4 text-right font-semibold">{isTe ? 'తర్వాత' : 'After'}</th>
                      <th className="py-2.5 px-4 text-right font-semibold">{isTe ? 'తేడా' : 'Change'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8E5]">
                    <tr>
                      <td className="py-2.5 px-4 font-medium">{isTe ? 'నెలవారీ ఆదాయం' : 'Monthly Revenue'}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{formatINR(wiResult.before.monthlyRevenue)}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{formatINR(wiResult.after.monthlyRevenue)}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-semibold">
                        {wiResult.delta.revenueInr >= 0 ? '+' : ''}
                        {formatINR(wiResult.delta.revenueInr)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-4 font-medium">{isTe ? 'మొత్తం ఖర్చులు' : 'Total Expenses'}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{formatINR(wiResult.before.totalExpenses)}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{formatINR(wiResult.after.totalExpenses)}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-semibold">
                        {wiResult.delta.expensesInr >= 0 ? '+' : ''}
                        {formatINR(wiResult.delta.expensesInr)}
                      </td>
                    </tr>
                    <tr className="bg-[#F6F8F7]/60">
                      <td className="py-2.5 px-4 font-semibold">{isTe ? 'నికర లాభం / నష్టం' : 'Net Profit / Loss'}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-semibold">{formatINR(wiResult.before.netProfitOrLoss)}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-semibold">{formatINR(wiResult.after.netProfitOrLoss)}</td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono-num font-bold ${
                          wiResult.delta.profitInr >= 0 ? 'text-[#14532D]' : 'text-red-700'
                        }`}
                      >
                        {wiResult.delta.profitInr >= 0 ? '+' : ''}
                        {formatINR(wiResult.delta.profitInr)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-4 font-medium">{isTe ? 'లాభాల మార్జిన్' : 'Profit Margin'}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{wiResult.before.profitMarginPct}%</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{wiResult.after.profitMarginPct}%</td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-semibold">
                        {wiResult.delta.marginPts >= 0 ? '+' : ''}
                        {wiResult.delta.marginPts} {isTe ? 'పాయింట్లు' : 'pts'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <ul className="list-disc pl-5 text-xs text-gray-700 space-y-1">
                {(isTe ? wiResult.insightsTe : wiResult.insights).map((ins, i) => (
                  <li key={i}>{ins}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
