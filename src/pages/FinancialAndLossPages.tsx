import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { GuidanceFeedbackCard } from '../components/GuidanceFeedbackCard.tsx';
import {
  StartBusinessMicButton,
  StartBusinessVoiceSessionPanel,
} from '../components/StartBusinessVoiceInput.tsx';
import { authFetch } from '../lib/firebase.ts';
import { formatINR, formatINRPrecise } from '../lib/i18n.ts';
import type {
  BusinessProfile,
  FinancialRecord,
  FinancialStatus,
  FinancialSummary,
  ImprovementPlanItem,
  LanguageCode,
  LossRecord,
} from '../types/app.ts';

const EXPENSE_COLORS = ['#14532D', '#15803D', '#22C55E', '#64748B', '#D97706', '#94A3B8'];

interface FinancialExplanationResult {
  summaryHeadline: string;
  plainExplanation: string;
  identifiedProblems: string[];
  improvementActions: string[];
  predictionExplanation: string;
  disclaimer: string;
}

interface FinancialManagementPageProps {
  language: LanguageCode;
  profile?: BusinessProfile | null;
  records: FinancialRecord[];
  summary: FinancialSummary;
  expectedWorkingDays: number;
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
}

export function FinancialManagementPage({
  language,
  profile,
  records,
  summary,
  expectedWorkingDays,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  onChangeWorkingDays,
  onChangePredictionMonth,
}: FinancialManagementPageProps) {
  const isTe = language === 'te';
  const [recordType, setRecordType] = useState<'income' | 'expense' | 'savings'>('income');
  const [category, setCategory] = useState('Product Sales');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [recordDate, setRecordDate] = useState(new Date().toISOString().slice(0, 10));
  const [filterType, setFilterType] = useState<'all' | 'income' | 'expense' | 'savings'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Edit record state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editType, setEditType] = useState<'income' | 'expense' | 'savings'>('income');
  const [editCategory, setEditCategory] = useState('Product Sales');
  const [editAmount, setEditAmount] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editDate, setEditDate] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Working-day monthly prediction controls
  const [workingDaysInput, setWorkingDaysInput] = useState(String(expectedWorkingDays));
  const [savingWorkingDays, setSavingWorkingDays] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState<string>(summary.prediction?.month ?? '');

  // Read-only Gemini explanation state
  const [explaining, setExplaining] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<FinancialExplanationResult | null>(null);

  const categorySuggestions: Record<'income' | 'expense' | 'savings', string[]> = {
    income: ['Product Sales', 'Custom Stitching', 'Service Fee', 'Wholesale Order', 'Other Income'],
    expense: ['Raw Material', 'Rent & Electricity', 'Wages', 'Transport & Misc', 'Packaging', 'Loan EMI'],
    savings: ['Emergency Reserve', 'SHG Savings', 'Equipment Reserve'],
  };

  const categoryLabelsTe: Record<string, string> = {
    'Product Sales': 'వస్తువుల అమ్మకాలు',
    'Custom Stitching': 'కుట్టు పని / ఆర్డర్లు',
    'Service Fee': 'సేవా ఆదాయం',
    'Wholesale Order': 'హోల్‌సేల్ ఆర్డర్',
    'Other Income': 'ఇతర ఆదాయం',
    'Raw Material': 'ముడి సరుకు',
    'Rent & Electricity': 'అద్దె & కరెంట్',
    Wages: 'కూలీ / జీతాలు',
    'Transport & Misc': 'రవాణా & ఇతర ఖర్చులు',
    Packaging: 'ప్యాకింగ్',
    'Loan EMI': 'లోన్ వాయిదా (EMI)',
    'Emergency Reserve': 'అత్యవసర పొదుపు',
    'SHG Savings': 'డ్వాక్రా / SHG పొదుపు',
    'Equipment Reserve': 'పరికరాల పొదుపు',
  };

  const typeLabel = (t: 'all' | 'income' | 'expense' | 'savings') => {
    if (!isTe) return t;
    if (t === 'all') return 'అన్నీ';
    if (t === 'income') return 'ఆదాయం';
    if (t === 'expense') return 'ఖర్చు';
    return 'పొదుపు';
  };

  const statusBadgeInfo = (st?: FinancialStatus | null) => {
    if (st === 'PROFIT') {
      return {
        label: isTe ? 'లాభం (PROFIT)' : 'PROFIT',
        cls: 'bg-emerald-100 text-emerald-900 border-emerald-200',
      };
    }
    if (st === 'LOSS') {
      return {
        label: isTe ? 'నష్టం (LOSS)' : 'LOSS',
        cls: 'bg-red-100 text-red-900 border-red-200',
      };
    }
    if (st === 'BREAK-EVEN') {
      return {
        label: isTe ? 'సమం (BREAK-EVEN)' : 'BREAK-EVEN',
        cls: 'bg-amber-100 text-amber-900 border-amber-200',
      };
    }
    return {
      label: isTe ? 'డేటా లేదు' : 'NO DATA',
      cls: 'bg-gray-100 text-gray-700 border-gray-200',
    };
  };

  const handleTypeSwitch = (nextType: 'income' | 'expense' | 'savings') => {
    setRecordType(nextType);
    setCategory(categorySuggestions[nextType][0]);
  };

  const effectiveMonth = selectedMonth || summary.prediction?.month || null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const trimmedAmt = amount.trim();
    const num = Number(trimmedAmt);
    if (!trimmedAmt || !Number.isFinite(num) || num <= 0) {
      setError(
        isTe
          ? 'దయచేసి ₹ లో 0 కంటే ఎక్కువ సరైన మొత్తాన్ని నమోదు చేయండి (రుణ సంఖ్యలు కుదరదు).'
          : 'Please enter a valid positive amount in ₹ (negative values are not allowed).',
      );
      return;
    }
    if (!/^\d+(\.\d{1,2})?$/.test(trimmedAmt)) {
      setError(
        isTe
          ? 'పైసలకు గరిష్టంగా 2 దశాంశ అంకెలు మాత్రమే ఇవ్వండి (ఉదా: 1250.50).'
          : 'Amount supports at most 2 decimal places (e.g., 1250.50).',
      );
      return;
    }
    setSubmitting(true);
    try {
      await onAddRecord({
        recordType,
        category,
        amount: trimmedAmt,
        description: description.trim(),
        recordDate,
        workingDays: expectedWorkingDays,
        month: effectiveMonth,
      });
      setAmount('');
      setDescription('');
      setSuccessMsg(
        isTe ? 'లెక్క సేవ్ చేసి మొత్తాలను మళ్ళీ లెక్కించాము.' : 'Transaction saved and totals recalculated.',
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'లెక్క సేవ్ కాలేదు.'
            : 'Failed to save entry.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (rec: FinancialRecord) => {
    setError(null);
    setSuccessMsg(null);
    setEditingId(rec.id);
    setEditType(rec.recordType);
    setEditCategory(rec.category);
    setEditAmount(rec.amountDecimal ?? String(rec.amount));
    setEditDescription(rec.description);
    setEditDate(rec.recordDate);
  };

  const saveEdit = async (id: number) => {
    setError(null);
    setSuccessMsg(null);
    const trimmed = editAmount.trim();
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed) || Number(trimmed) <= 0) {
      setError(
        isTe
          ? 'సరైన ధనాత్మక మొత్తాన్ని నమోదు చేయండి (గరిష్టంగా 2 దశాంశాలు).'
          : 'Enter a valid positive amount (up to 2 decimal places).',
      );
      return;
    }
    setSavingEdit(true);
    try {
      await onUpdateRecord(id, {
        recordType: editType,
        category: editCategory,
        amount: trimmed,
        description: editDescription.trim(),
        recordDate: editDate,
        workingDays: expectedWorkingDays,
        month: effectiveMonth,
      });
      setEditingId(null);
      setSuccessMsg(
        isTe ? 'లెక్క అప్‌డేట్ చేసి మొత్తాలను మళ్ళీ లెక్కించాము.' : 'Transaction updated and totals recalculated.',
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'అప్‌డేట్ కాలేదు.'
            : 'Failed to update entry.',
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveWorkingDays = async () => {
    setError(null);
    const num = Number(workingDaysInput);
    if (!Number.isInteger(num) || num < 1 || num > 31) {
      setError(
        isTe
          ? 'నెలలో పని చేసే రోజులు 1 నుండి 31 మధ్య ఉండాలి.'
          : 'Expected working days must be a whole number between 1 and 31.',
      );
      return;
    }
    setSavingWorkingDays(true);
    try {
      await onChangeWorkingDays(num, effectiveMonth);
      setSuccessMsg(
        isTe ? 'నెలవారీ పని రోజులు అప్‌డేట్ అయ్యాయి.' : 'Expected working days updated.',
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'పని రోజులు అప్‌డేట్ కాలేదు.'
            : 'Failed to update working days.',
      );
    } finally {
      setSavingWorkingDays(false);
    }
  };

  const handleExplainFinances = async () => {
    setExplainError(null);
    setExplaining(true);
    try {
      const res = await authFetch('/api/financials/explain', {
        method: 'POST',
        body: JSON.stringify({
          language,
          workingDays: expectedWorkingDays,
          month: effectiveMonth,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          body?.error ||
            (isTe
              ? 'ఆర్థిక వివరణ సిద్ధం చేయలేకపోయాము.'
              : 'Could not generate financial explanation.'),
        );
      }
      setExplanation(body.explanation as FinancialExplanationResult);
    } catch (err) {
      setExplainError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'వివరణలో సమస్య వచ్చింది.'
            : 'Failed to explain financial results.',
      );
    } finally {
      setExplaining(false);
    }
  };

  const filteredRecords = records.filter((r) => {
    if (filterType !== 'all' && r.recordType !== filterType) return false;
    if (
      searchQuery &&
      !r.description.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !r.category.toLowerCase().includes(searchQuery.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const computedStatus: FinancialStatus =
    summary.status ??
    (!summary.hasFinancialRecords && summary.recordCount === 0
      ? 'NO_DATA'
      : summary.netProfitOrLoss > 0
        ? 'PROFIT'
        : summary.netProfitOrLoss < 0
          ? 'LOSS'
          : 'BREAK-EVEN');
  const badge = statusBadgeInfo(computedStatus);
  const prediction = summary.prediction;
  const monthOptions = Array.from(
    new Set([
      ...summary.monthlySeries.map((m) => m.month),
      ...(prediction?.month ? [prediction.month] : []),
    ]),
  ).sort();

  const marginDisplay =
    summary.profitMarginPct === null || summary.profitMarginPct === undefined
      ? isTe
        ? 'లెక్కించలేం (₹0 ఆదాయం)'
        : 'N/A (₹0 revenue)'
      : `${summary.profitMarginDecimal ?? summary.profitMarginPct.toFixed(2)}%`;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className={`px-2.5 py-0.5 text-xs font-bold rounded border ${badge.cls}`}>
                {badge.label}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-[#14532D] font-medium">
                <ShieldCheck className="w-3.5 h-3.5" />
                {isTe
                  ? 'ఖచ్చితమైన బ్యాకెండ్ దశాంశ లెక్కలు (AI లెక్కించదు)'
                  : 'Exact Python Decimal backend calculations (not AI)'}
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold text-[#111827]">
              {isTe ? 'ఆర్థిక విశ్లేషణ & లెక్కల పుస్తకం' : 'Financial Analysis & Ledger'}
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              {isTe
                ? 'మీ రోజువారీ ఆదాయం, ఖర్చులు మరియు పొదుపు నమోదు చేయండి. అన్ని మొత్తాలు, మార్జిన్ మరియు నెలవారీ అంచనా ఖచ్చితంగా లెక్కించబడతాయి.'
                : 'Log daily sales, expenses, and savings in INR (₹). Net Profit = Total Revenue − Total Expenses, verified with exact decimal arithmetic.'}
            </p>
          </div>
          <div className="text-xs text-gray-500 bg-[#F6F8F7] border border-[#E2E8E5] rounded-lg px-3.5 py-2.5 shrink-0">
            <p className="font-semibold text-[#111827]">
              {isTe ? 'సూత్రం:' : 'Core Formula:'}
            </p>
            <p className="font-mono-num mt-0.5">
              {isTe ? 'నికర లాభం = ఆదాయం − ఖర్చులు' : 'Net Profit = Revenue − Expenses'}
            </p>
            <p className="mt-0.5">
              {isTe
                ? 'పొదుపు & ప్రారంభ పెట్టుబడి ఆదాయం/ఖర్చులలో కలపబడవు.'
                : 'Savings & startup investment are separate from income/expenses.'}
            </p>
          </div>
        </div>

        {profile && profile.startingBudget > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#14532D]">
            <span>
              {isTe
                ? 'దశ 1 ప్రారంభ పెట్టుబడి (ప్రణాళిక మాత్రమే — వాస్తవ ఆదాయం/ఖర్చులలో కలపబడదు):'
                : 'Stage 1 Startup Investment (Planning only — separate from business income & expenses):'}
            </span>
            <span className="font-mono-num font-bold">{formatINR(profile.startingBudget)}</span>
          </div>
        )}

        {summary.recordCount === 0 && (
          <div className="px-3.5 py-2.5 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5] text-xs text-gray-700">
            {isTe
              ? 'ఇంకా రోజువారీ ఆదాయం లేదా ఖర్చుల నమోదులు లేవు. ప్రస్తుత వాస్తవ లెక్కలు: ఆదాయం ₹0, ఖర్చులు ₹0, నికర లాభం ₹0. క్రింది ఫారమ్‌లో మీ రోజువారీ లావాదేవీలను నమోదు చేయండి.'
              : 'No daily transactions recorded yet. Actual totals start at Income ₹0, Expenses ₹0, and Net Profit ₹0. Add your daily income and expense entries below.'}
          </div>
        )}

        {/* Verified Actual Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-[#E2E8E5]">
          <div className="p-3 rounded-lg bg-[#F6F8F7]">
            <span className="text-[11px] text-gray-500 block">
              {isTe ? 'మొత్తం ఆదాయం (వాస్తవం)' : 'Total Revenue (Actual)'}
            </span>
            <span className="font-mono-num text-sm sm:text-base font-bold text-[#111827]">
              {formatINRPrecise(summary.totalIncomeDecimal ?? summary.totalIncome)}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-[#F6F8F7]">
            <span className="text-[11px] text-gray-500 block">
              {isTe ? 'మొత్తం ఖర్చులు (వాస్తవం)' : 'Total Expenses (Actual)'}
            </span>
            <span className="font-mono-num text-sm sm:text-base font-bold text-[#111827]">
              {formatINRPrecise(summary.totalExpensesDecimal ?? summary.totalExpenses)}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-[#F6F8F7]">
            <span className="text-[11px] text-gray-500 block">
              {isTe ? 'నికర ఫలితం' : 'Net Profit / Loss'}
            </span>
            <span
              className={`font-mono-num text-sm sm:text-base font-bold ${
                computedStatus === 'LOSS'
                  ? 'text-red-600'
                  : computedStatus === 'PROFIT'
                    ? 'text-[#166534]'
                    : 'text-[#111827]'
              }`}
            >
              {computedStatus === 'PROFIT' ? '+' : ''}
              {formatINRPrecise(summary.netProfitOrLossDecimal ?? summary.netProfitOrLoss)}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-[#F6F8F7]">
            <span className="text-[11px] text-gray-500 block">
              {isTe ? 'లాభాల మార్జిన్ (%)' : 'Profit Margin (%)'}
            </span>
            <span className="font-mono-num text-sm sm:text-base font-bold text-[#14532D]">
              {marginDisplay}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-[#F6F8F7]">
            <span className="text-[11px] text-gray-500 block">
              {isTe ? 'సగటు రోజువారీ ఆదాయం' : 'Avg Daily Revenue'}
            </span>
            <span className="font-mono-num text-sm sm:text-base font-bold text-[#111827]">
              {formatINRPrecise(summary.avgDailyRevenueDecimal ?? summary.avgDailyRevenue)}
            </span>
            <span className="text-[10px] text-gray-500 block">
              {isTe
                ? `${summary.recordedBusinessDays ?? 0} నమోదైన పని రోజులు`
                : `${summary.recordedBusinessDays ?? 0} recorded day(s)`}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-[#F6F8F7]">
            <span className="text-[11px] text-gray-500 block">
              {isTe ? 'సగటు రోజువారీ ఖర్చు' : 'Avg Daily Expenses'}
            </span>
            <span className="font-mono-num text-sm sm:text-base font-bold text-[#111827]">
              {formatINRPrecise(summary.avgDailyExpensesDecimal ?? summary.avgDailyExpenses)}
            </span>
            <span className="text-[10px] text-gray-500 block">
              {isTe
                ? `పొదుపు: ${formatINR(summary.totalSavings)}`
                : `Savings: ${formatINR(summary.totalSavings)}`}
            </span>
          </div>
        </div>
      </div>

      {/* Monthly Working-Day Prediction Panel (Clearly separated from Actuals) */}
      <div className="bg-white border border-[#14532D]/25 rounded-xl p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded bg-blue-50 text-blue-800 border border-blue-200">
                {isTe ? 'అంచనా (PREDICTION)' : 'PREDICTION'}
              </span>
              <h2 className="text-base font-bold text-[#111827]">
                {isTe
                  ? 'నెలవారీ పని రోజుల అంచనా'
                  : 'Monthly Forecast (Working-Day Based)'}
              </h2>
            </div>
            <p className="text-xs text-gray-600 mt-1">
              {isTe
                ? 'నమోదు చేయని రోజులను ₹0 ఆదాయంగా లెక్కించము. మీరు నమోదు చేసిన పని రోజుల ఖచ్చితమైన సగటును నెలలోని పని రోజులతో గుణించి అంచనా వేస్తాము.'
                : 'Unrecorded days are never treated as ₹0 income. Projections use your unrounded daily average multiplied by expected working days in the month.'}
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-2 shrink-0">
            {monthOptions.length > 0 && (
              <div>
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                  {isTe ? 'నెల' : 'Month'}
                </label>
                <select
                  value={effectiveMonth ?? ''}
                  onChange={(e) => {
                    const next = e.target.value || null;
                    setSelectedMonth(next ?? '');
                    void onChangePredictionMonth(next, expectedWorkingDays);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs bg-white font-mono-num"
                >
                  {monthOptions.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                {isTe ? 'నెలలో పని రోజులు' : 'Expected Working Days'}
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={workingDaysInput}
                  onChange={(e) => setWorkingDaysInput(e.target.value)}
                  className="w-20 px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs font-mono-num"
                />
                <button
                  type="button"
                  disabled={savingWorkingDays}
                  onClick={handleSaveWorkingDays}
                  className="px-3 py-1.5 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 text-white text-xs font-semibold"
                >
                  {savingWorkingDays
                    ? '...'
                    : isTe
                      ? 'వర్తింపజేయి'
                      : 'Apply'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {!prediction || !prediction.hasEnoughData ? (
          <div className="p-4 rounded-lg bg-[#F6F8F7] border border-dashed border-gray-300 text-sm text-gray-700">
            <p className="font-semibold text-[#111827]">
              {isTe
                ? 'అంచనా వేయడానికి ఇంకా తగినంత డేటా లేదు.'
                : 'Not enough data to predict yet.'}
            </p>
            <p className="text-xs text-gray-600 mt-1">
              {isTe
                ? `ఎంచుకున్న నెలలో కనీసం ${prediction?.minRequiredDays ?? 2} పని రోజుల ఆదాయం లేదా ఖర్చులు నమోదు చేయండి (ప్రస్తుతం: ${prediction?.recordedBusinessDays ?? 0} రోజు).`
                : `Record at least ${prediction?.minRequiredDays ?? 2} business days of income or expenses in the selected month to unlock predictions (currently: ${prediction?.recordedBusinessDays ?? 0} day(s)).`}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5]">
              <p className="text-[11px] font-semibold text-gray-500">
                {isTe ? 'రోజుల లెక్క' : 'Working Days Breakdown'} ({prediction.month})
              </p>
              <p className="text-sm font-bold text-[#111827] mt-1 font-mono-num">
                {prediction.recordedBusinessDays} / {prediction.expectedWorkingDays}{' '}
                <span className="font-normal text-xs text-gray-600">
                  {isTe ? 'నమోదయ్యాయి' : 'recorded'}
                </span>
              </p>
              <p className="text-xs text-gray-600 mt-1">
                {isTe
                  ? `మిగిలిన పని రోజులు: ${prediction.remainingWorkingDays} (మొత్తం నెల రోజులు: ${prediction.daysInMonth})`
                  : `Remaining working days: ${prediction.remainingWorkingDays} (calendar days: ${prediction.daysInMonth})`}
              </p>
            </div>
            <div className="p-4 rounded-lg bg-blue-50/60 border border-blue-200/80">
              <p className="text-[11px] font-semibold text-blue-900">
                {isTe ? 'అంచనా నెలవారీ ఆదాయం' : 'Predicted Monthly Revenue'}
              </p>
              <p className="font-mono-num text-lg font-bold text-blue-950 mt-1">
                {formatINRPrecise(prediction.predictedMonthlyRevenueDecimal ?? prediction.predictedMonthlyRevenue)}
              </p>
              <p className="text-[11px] text-blue-800 mt-0.5 font-mono-num">
                {isTe ? 'వాస్తవం:' : 'Actual so far:'}{' '}
                {formatINRPrecise(prediction.actualMonthRevenueDecimal ?? prediction.actualMonthRevenue)}
              </p>
            </div>
            <div className="p-4 rounded-lg bg-blue-50/60 border border-blue-200/80">
              <p className="text-[11px] font-semibold text-blue-900">
                {isTe ? 'అంచనా నెలవారీ ఖర్చులు' : 'Predicted Monthly Expenses'}
              </p>
              <p className="font-mono-num text-lg font-bold text-blue-950 mt-1">
                {formatINRPrecise(prediction.predictedMonthlyExpensesDecimal ?? prediction.predictedMonthlyExpenses)}
              </p>
              <p className="text-[11px] text-blue-800 mt-0.5 font-mono-num">
                {isTe ? 'వాస్తవం:' : 'Actual so far:'}{' '}
                {formatINRPrecise(prediction.actualMonthExpensesDecimal ?? prediction.actualMonthExpenses)}
              </p>
            </div>
            <div className="p-4 rounded-lg bg-blue-50/60 border border-blue-200/80">
              <p className="text-[11px] font-semibold text-blue-900">
                {isTe ? 'అంచనా నెలవారీ నికర ఫలితం' : 'Predicted Monthly Net Profit'}
              </p>
              <p
                className={`font-mono-num text-lg font-bold mt-1 ${
                  prediction.predictedStatus === 'LOSS' ? 'text-red-700' : 'text-[#14532D]'
                }`}
              >
                {formatINRPrecise(prediction.predictedMonthlyProfitDecimal ?? prediction.predictedMonthlyProfit)}
              </p>
              <p className="text-[11px] text-blue-800 mt-0.5">
                {statusBadgeInfo(prediction.predictedStatus).label}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Main Grid: Form + Charts + Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Entry Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-4 bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4 self-start"
        >
          <h2 className="text-base font-semibold text-[#111827]">
            {isTe ? 'రోజువారీ లెక్క నమోదు చేయండి' : 'Record Daily Transaction'}
          </h2>

          <div className="grid grid-cols-3 gap-1 p-1 bg-[#F6F8F7] rounded-lg border border-[#E2E8E5]">
            {(['income', 'expense', 'savings'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleTypeSwitch(t)}
                className={`py-1.5 text-xs font-semibold rounded-md capitalize transition-colors ${
                  recordType === t
                    ? 'bg-[#14532D] text-white'
                    : 'text-gray-600 hover:text-[#111827]'
                }`}
              >
                {typeLabel(t)}
              </button>
            ))}
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              {successMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              {isTe ? 'విభాగం' : 'Category'}
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            >
              {categorySuggestions[recordType].map((c) => (
                <option key={c} value={c}>
                  {isTe ? categoryLabelsTe[c] || c : c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              {isTe ? 'మొత్తం (₹) *' : 'Amount (₹) *'}
            </label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={isTe ? 'ఉదా: 1500 లేదా 1250.50' : 'e.g., 1500 or 1250.50'}
              className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              {isTe ? 'తేదీ *' : 'Date *'}
            </label>
            <input
              type="date"
              required
              value={recordDate}
              onChange={(e) => setRecordDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              {isTe ? 'వివరాలు *' : 'Description *'}
            </label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                isTe ? 'ఉదా: సాయంత్రం అమ్మకాలు లేదా ముడి సరుకు కొనుగోలు' : 'e.g., Evening retail sales or wholesale yarn'
              }
              className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>
              {submitting ? (isTe ? 'సేవ్ అవుతోంది...' : 'Saving...') : isTe ? 'లెక్క సేవ్ చేయండి' : 'Save Entry'}
            </span>
          </button>
        </form>

        {/* Charts + Ledger Table */}
        <div className="lg:col-span-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
              <h3 className="text-sm font-semibold text-[#111827] mb-3">
                {isTe ? 'నెలవారీ ఆదాయం & ఖర్చులు' : 'Monthly Comparison'}
              </h3>
              {summary.monthlySeries.length === 0 ? (
                <p className="text-xs text-gray-500 py-12 text-center">
                  {isTe ? 'ఇంకా నెలవారీ లెక్కలు లేవు.' : 'No monthly data yet.'}
                </p>
              ) : (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart data={summary.monthlySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E5" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(val: unknown) => formatINRPrecise(Number(val ?? 0))} />
                      <Bar
                        dataKey="income"
                        name={isTe ? 'ఆదాయం' : 'Income'}
                        fill="#14532D"
                        radius={[3, 3, 0, 0]}
                      />
                      <Bar
                        dataKey="expenses"
                        name={isTe ? 'ఖర్చులు' : 'Expenses'}
                        fill="#9CA3AF"
                        radius={[3, 3, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
              <h3 className="text-sm font-semibold text-[#111827] mb-3">
                {isTe ? 'ఖర్చుల వివరాలు' : 'Expense Breakdown'}
              </h3>
              {summary.expenseBreakdown.length === 0 ? (
                <p className="text-xs text-gray-500 py-12 text-center">
                  {isTe ? 'ఇంకా ఖర్చుల నమోదులు లేవు.' : 'No expense records yet.'}
                </p>
              ) : (
                <div className="h-52 flex items-center">
                  <ResponsiveContainer width="55%" height="100%" minWidth={0}>
                    <PieChart>
                      <Pie
                        data={summary.expenseBreakdown}
                        dataKey="amount"
                        nameKey="category"
                        cx="50%"
                        cy="50%"
                        innerRadius={36}
                        outerRadius={64}
                      >
                        {summary.expenseBreakdown.map((_, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={EXPENSE_COLORS[index % EXPENSE_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val: unknown) => formatINRPrecise(Number(val ?? 0))} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="w-[45%] space-y-1.5 text-xs">
                    {summary.expenseBreakdown.slice(0, 5).map((item, idx) => (
                      <div key={item.category} className="flex items-center justify-between gap-2">
                        <span className="truncate text-gray-700">
                          {isTe ? categoryLabelsTe[item.category] || item.category : item.category}
                        </span>
                        <span
                          className="font-mono-num font-semibold shrink-0"
                          style={{ color: EXPENSE_COLORS[idx % EXPENSE_COLORS.length] }}
                        >
                          {formatINRPrecise(item.amountDecimal ?? item.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Transaction Ledger with Edit & Delete */}
          <div className="bg-white border border-[#E2E8E5] rounded-xl p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-1 p-1 bg-[#F6F8F7] border border-[#E2E8E5] rounded-lg self-start">
                {(['all', 'income', 'expense', 'savings'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilterType(tab)}
                    className={`px-3 py-1 text-xs font-medium rounded capitalize ${
                      filterType === tab ? 'bg-white text-[#14532D] font-semibold shadow-sm' : 'text-gray-600'
                    }`}
                  >
                    {typeLabel(tab)}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isTe ? 'లెక్కలలో వెతకండి...' : 'Filter entries...'}
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-gray-300 text-xs w-full sm:w-52"
                />
              </div>
            </div>

            {filteredRecords.length === 0 ? (
              <div className="py-10 text-center text-xs text-gray-500">
                {isTe
                  ? 'సరిపోయే లెక్కలు లేవు. పక్కన ఉన్న ఫారమ్‌లో ఆదాయం, ఖర్చులు లేదా పొదుపు నమోదు చేయండి.'
                  : 'No matching transactions found. Use the form on the left to log income, expenses, or savings.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8E5] text-xs text-gray-500">
                      <th className="py-2.5 pr-3 font-medium">{isTe ? 'తేదీ' : 'Date'}</th>
                      <th className="py-2.5 pr-3 font-medium">{isTe ? 'రకం' : 'Type'}</th>
                      <th className="py-2.5 pr-3 font-medium">{isTe ? 'విభాగం' : 'Category'}</th>
                      <th className="py-2.5 pr-3 font-medium">{isTe ? 'వివరాలు' : 'Description'}</th>
                      <th className="py-2.5 text-right font-medium">{isTe ? 'మొత్తం' : 'Amount'}</th>
                      <th className="py-2.5 pl-3 text-right font-medium">{isTe ? 'చర్య' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8E5] text-sm">
                    {filteredRecords.map((rec) => {
                      const isEditing = editingId === rec.id;
                      if (isEditing) {
                        return (
                          <tr key={rec.id} className="bg-emerald-50/40">
                            <td className="py-2 pr-2">
                              <input
                                type="date"
                                value={editDate}
                                onChange={(e) => setEditDate(e.target.value)}
                                className="px-2 py-1 border border-gray-300 rounded text-xs font-mono-num"
                              />
                            </td>
                            <td className="py-2 pr-2">
                              <select
                                value={editType}
                                onChange={(e) => {
                                  const next = e.target.value as 'income' | 'expense' | 'savings';
                                  setEditType(next);
                                  setEditCategory(categorySuggestions[next][0]);
                                }}
                                className="px-2 py-1 border border-gray-300 rounded text-xs bg-white"
                              >
                                <option value="income">{typeLabel('income')}</option>
                                <option value="expense">{typeLabel('expense')}</option>
                                <option value="savings">{typeLabel('savings')}</option>
                              </select>
                            </td>
                            <td className="py-2 pr-2">
                              <select
                                value={editCategory}
                                onChange={(e) => setEditCategory(e.target.value)}
                                className="px-2 py-1 border border-gray-300 rounded text-xs bg-white"
                              >
                                {categorySuggestions[editType].map((c) => (
                                  <option key={c} value={c}>
                                    {isTe ? categoryLabelsTe[c] || c : c}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2 pr-2">
                              <input
                                type="text"
                                value={editDescription}
                                onChange={(e) => setEditDescription(e.target.value)}
                                className="w-full min-w-[140px] px-2 py-1 border border-gray-300 rounded text-xs"
                              />
                            </td>
                            <td className="py-2 text-right">
                              <input
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={editAmount}
                                onChange={(e) => setEditAmount(e.target.value)}
                                className="w-24 px-2 py-1 border border-gray-300 rounded text-xs font-mono-num text-right"
                              />
                            </td>
                            <td className="py-2 pl-2 text-right whitespace-nowrap">
                              <button
                                type="button"
                                disabled={savingEdit}
                                onClick={() => saveEdit(rec.id)}
                                className="p-1 text-emerald-700 hover:text-emerald-900 mr-1"
                                aria-label={isTe ? 'మార్పులు సేవ్ చేయండి' : 'Save changes'}
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="p-1 text-gray-500 hover:text-gray-700"
                                aria-label={isTe ? 'రద్దు చేయండి' : 'Cancel edit'}
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      }
                      return (
                        <tr key={rec.id} className="hover:bg-[#F6F8F7]">
                          <td className="py-2.5 pr-3 font-mono-num text-xs text-gray-600 whitespace-nowrap">
                            {rec.recordDate}
                          </td>
                          <td className="py-2.5 pr-3 text-xs font-medium capitalize">
                            <span
                              className={
                                rec.recordType === 'income'
                                  ? 'text-[#166534]'
                                  : rec.recordType === 'expense'
                                    ? 'text-red-600'
                                    : 'text-[#14532D]'
                              }
                            >
                              {typeLabel(rec.recordType)}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-xs text-gray-700">
                            {isTe ? categoryLabelsTe[rec.category] || rec.category : rec.category}
                          </td>
                          <td className="py-2.5 pr-3 text-xs text-gray-600 max-w-xs truncate">
                            {rec.description}
                          </td>
                          <td className="py-2.5 text-right font-mono-num text-xs font-semibold text-[#111827] whitespace-nowrap">
                            {rec.recordType === 'expense' ? '-' : '+'}
                            {formatINRPrecise(rec.amountDecimal ?? rec.amount)}
                          </td>
                          <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => startEdit(rec)}
                              className="p-1 text-gray-400 hover:text-[#14532D] mr-1"
                              aria-label={isTe ? 'లెక్క మార్చండి' : 'Edit record'}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteRecord(rec.id, expectedWorkingDays, effectiveMonth)}
                              className="p-1 text-gray-400 hover:text-red-600"
                              aria-label={isTe ? 'లెక్క తొలగించండి' : 'Delete record'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Read-only Gemini Explanation Section */}
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#111827] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#14532D]" />
              <span>
                {isTe
                  ? 'మీ లెక్కలపై AI సాధారణ వివరణ'
                  : 'AI Explanation of Your Verified Calculations'}
              </span>
            </h2>
            <p className="text-xs text-gray-600 mt-0.5">
              {isTe
                ? 'AI ఎటువంటి లెక్కలనూ మార్చదు — బ్యాకెండ్ లెక్కించిన ఖచ్చితమైన మొత్తాలను మాత్రమే సాధారణ తెలుగులో వివరిస్తుంది.'
                : 'Gemini never calculates or modifies totals — it only explains the verified Python Decimal results and suggests improvements.'}
            </p>
          </div>
          <button
            type="button"
            disabled={explaining || !summary.hasFinancialRecords}
            onClick={handleExplainFinances}
            className="px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 shrink-0"
          >
            {explaining && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {explaining
                ? isTe
                  ? 'వివరణ తయారవుతోంది...'
                  : 'Explaining...'
                : isTe
                  ? 'నా లెక్కలను వివరించండి'
                  : 'Explain My Finances'}
            </span>
          </button>
        </div>

        {explainError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {explainError}
          </div>
        )}

        {explanation && (
          <div className="space-y-4 pt-3 border-t border-[#E2E8E5]">
            <div>
              <h3 className="text-sm font-bold text-[#111827]">{explanation.summaryHeadline}</h3>
              <p className="text-sm text-gray-700 mt-1 leading-relaxed">{explanation.plainExplanation}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-lg bg-amber-50/60 border border-amber-200/80">
                <h4 className="text-xs font-semibold text-amber-950 mb-1.5">
                  {isTe ? 'గుర్తించిన సమస్యలు' : 'Possible Financial Problems'}
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-xs text-amber-900">
                  {explanation.identifiedProblems.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
              <div className="p-4 rounded-lg bg-emerald-50/60 border border-emerald-200/80">
                <h4 className="text-xs font-semibold text-emerald-950 mb-1.5">
                  {isTe ? 'మెరుగుదల సూచనలు' : 'Ways to Improve'}
                </h4>
                <ul className="list-disc pl-4 space-y-1 text-xs text-emerald-900">
                  {explanation.improvementActions.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-blue-50/60 border border-blue-200/80 text-xs text-blue-950">
              <span className="font-semibold">
                {isTe ? 'అంచనా వివరణ: ' : 'Prediction Explanation: '}
              </span>
              {explanation.predictionExplanation}
            </div>
            <p className="text-[11px] text-gray-500 italic">{explanation.disclaimer}</p>

            <GuidanceFeedbackCard
              language={language}
              moduleType="financial_explain"
              guidanceSummary={explanation.summaryHeadline}
            />
          </div>
        )}
      </div>
    </div>
  );
}

interface LossRecoveryPageProps {
  language: LanguageCode;
  summary: FinancialSummary;
  lossRecords: LossRecord[];
  plans: ImprovementPlanItem[];
  onRefreshRecovery: () => Promise<void>;
  onUpdatePlanStatus: (id: number, status: 'pending' | 'in_progress' | 'completed') => Promise<void>;
}

interface ParsedLossResult {
  statusAssessment: string;
  possibleLossDrivers: string[];
  expenseReductionSuggestions: string[];
  demandAndMarketingSuggestions: string[];
  pricingAndSupplierReview: string;
  disclaimer: string;
}

export function LossRecoveryPage({
  language,
  summary,
  lossRecords,
  plans,
  onRefreshRecovery,
  onUpdatePlanStatus,
}: LossRecoveryPageProps) {
  const isTe = language === 'te';
  const [userNotes, setUserNotes] = useState('');
  const [voiceLanguage, setVoiceLanguage] = useState<LanguageCode>(language);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceNonce, setVoiceNonce] = useState(0);
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<ParsedLossResult | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    setVoiceLanguage(language);
  }, [language]);

  const runRecoveryStream = async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setErrorMsg(null);
    setRunning(true);

    try {
      const response = await authFetch('/api/ai/loss-recovery/stream', {
        method: 'POST',
        body: JSON.stringify({ userNotes, language }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => null);
        throw new Error(
          errData?.error ||
            (isTe
              ? `నష్ట నివారణ విశ్లేషణ విఫలమైంది (HTTP ${response.status}).`
              : `Loss recovery request failed (HTTP ${response.status}).`),
        );
      }

      if (!response.body) {
        throw new Error(isTe ? 'సమాధానం అందడం ఆగిపోయింది.' : 'Streaming response unavailable.');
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
            setLatestResult(payload.data.analysis);
            await onRefreshRecovery();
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
            ? 'నష్ట నివారణ విశ్లేషణలో సమస్య వచ్చింది.'
            : 'Loss recovery analysis failed.',
      );
    } finally {
      inFlightRef.current = false;
      setRunning(false);
    }
  };

  const safeParseList = (raw: string | null | undefined): string[] => {
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String) : [String(parsed)];
    } catch {
      return raw.trim() ? [raw.trim()] : [];
    }
  };

  const statusLabel = (status: 'pending' | 'in_progress' | 'completed') => {
    if (!isTe) return status.replace('_', ' ');
    if (status === 'pending') return 'చేయాలి';
    if (status === 'in_progress') return 'జరుగుతోంది';
    return 'పూర్తయింది';
  };

  const latestSavedRecord = lossRecords[0];
  const displayAnalysis: ParsedLossResult | null =
    latestResult ??
    (latestSavedRecord
      ? {
          statusAssessment: isTe
            ? `${latestSavedRecord.periodLabel}: ఆదాయం ${formatINR(latestSavedRecord.totalIncome)} · ఖర్చులు ${formatINR(latestSavedRecord.totalExpenses)} (${latestSavedRecord.netProfitOrLoss >= 0 ? 'లాభం' : 'నష్టం'} ${formatINR(Math.abs(latestSavedRecord.netProfitOrLoss))})`
            : `${latestSavedRecord.periodLabel}: Income ${formatINR(latestSavedRecord.totalIncome)} vs Expenses ${formatINR(latestSavedRecord.totalExpenses)} (Net ${latestSavedRecord.netProfitOrLoss >= 0 ? 'Profit' : 'Loss'} ${formatINR(Math.abs(latestSavedRecord.netProfitOrLoss))})`,
          possibleLossDrivers: safeParseList(latestSavedRecord.identifiedDrivers),
          expenseReductionSuggestions: safeParseList(latestSavedRecord.expenseReductionIdeas),
          demandAndMarketingSuggestions: safeParseList(latestSavedRecord.demandBoostIdeas),
          pricingAndSupplierReview: latestSavedRecord.pricingSupplierReview,
          disclaimer: isTe
            ? 'AI సలహా లాభానికి హామీ ఇవ్వదు. మీ పురోగతి తెలుసుకోవడానికి ప్రతి వారం ఆదాయం, ఖర్చుల లెక్కలను నమోదు చేయండి.'
            : 'AI advisory cannot guarantee business recovery or profit. Track updated financial entries weekly to verify progress.',
        }
      : null);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#14532D] font-semibold">
            {isTe
              ? 'లెక్కల పరిశీలన · ఖర్చులు తగ్గించడం · 30 రోజుల ప్రణాళిక'
              : 'Financial Diagnosis · Expense Optimization · 30-Day Checklist'}
          </p>
          <h1 className="font-display text-2xl font-bold text-[#111827] mt-0.5">
            {isTe
              ? 'AI వ్యాపార నష్ట నివారణ సహాయకుడు'
              : 'AI Business Loss Recovery (Ledger-Based)'}
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            {isTe
              ? 'మీ లెక్కల ఆధారంగా అనవసర ఖర్చులను గుర్తించి, మళ్ళీ లాభాల్లోకి రావడానికి 30 రోజుల ప్రణాళికను చూపుతుంది.'
              : 'Evaluates your recorded ledger income and expenses, highlights cost leaks, and tracks your 30-day recovery checklist.'}
          </p>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="text-right">
            <span className="text-xs text-gray-500 block">
              {isTe ? 'ప్రస్తుత లెక్క స్థితి' : 'Current Ledger Position'}
            </span>
            <span
              className={`font-mono-num text-lg font-bold inline-flex items-center gap-1.5 ${
                summary.isProfit ? 'text-[#166534]' : 'text-red-600'
              }`}
            >
              {summary.isProfit ? (
                <TrendingUp className="w-4 h-4" />
              ) : (
                <TrendingDown className="w-4 h-4" />
              )}
              {summary.isProfit ? (isTe ? 'లాభం ' : 'Profit ') : isTe ? 'నష్టం ' : 'Loss '}
              {formatINR(Math.abs(summary.netProfitOrLoss))}
            </span>
          </div>
        </div>
      </div>

      {/* Trigger Panel */}
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="block text-xs font-semibold text-gray-700">
            {isTe
              ? 'మీ సమస్య గురించి చిన్న వివరణ (ఐచ్ఛికం: ఉదా. సీజన్ తగ్గడం, అరువు బాకీలు, సరుకు ధరలు పెరగడం)'
              : 'Optional Context for Loss / Margin Review (e.g., seasonal slowdown, unpaid customer credit, rising wholesale costs)'}
          </label>
          <div className="inline-flex items-center gap-1 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] p-0.5 text-[11px] font-semibold shrink-0">
            <button
              type="button"
              onClick={() => setVoiceLanguage('en')}
              className={`px-2 py-0.5 rounded transition-colors ${
                voiceLanguage === 'en' ? 'bg-[#14532D] text-white' : 'text-gray-700 hover:bg-white'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setVoiceLanguage('te')}
              className={`px-2 py-0.5 rounded transition-colors ${
                voiceLanguage === 'te' ? 'bg-[#14532D] text-white' : 'text-gray-700 hover:bg-white'
              }`}
            >
              తెలుగు
            </button>
          </div>
        </div>

        {voiceOpen && (
          <StartBusinessVoiceSessionPanel
            activeField="recoveryNotes"
            fieldLabel={isTe ? 'నష్ట నివారణ సమస్య వివరణ' : 'Loss Recovery Context'}
            uiLanguage={language}
            voiceLanguage={voiceLanguage}
            onChangeVoiceLanguage={setVoiceLanguage}
            isAuthenticated
            categoryLabelsTe={{}}
            onConfirmValue={(_field, value) => {
              setUserNotes(value);
              setVoiceOpen(false);
            }}
            onClose={() => setVoiceOpen(false)}
            autoStartNonce={voiceNonce}
          />
        )}

        <div className="flex items-start gap-2">
          <textarea
            rows={2}
            value={userNotes}
            onChange={(e) => setUserNotes(e.target.value)}
            placeholder={
              isTe
                ? 'ఇటీవల మీ అమ్మకాలు లేదా ఖర్చులలో ఏ మార్పులు వచ్చాయో రాయండి లేదా మైక్ నొక్కి చెప్పండి...'
                : 'Describe what changed in your sales or expenses recently, or tap the mic to speak...'
            }
            className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
          />
          <StartBusinessMicButton
            active={voiceOpen}
            language={language}
            fieldLabel={isTe ? 'నష్ట నివారణ సమస్య వివరణ' : 'Loss Recovery Context'}
            onClick={() => {
              setVoiceOpen(true);
              setVoiceNonce((n) => n + 1);
            }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-gray-500 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>
              {isTe
                ? 'గమనిక: AI సలహాలు మీకు సరైన దారి చూపిస్తాయి, కానీ లాభానికి హామీ ఇవ్వవు.'
                : 'Advisory Notice: AI cannot guarantee recovery or profit; recommendations structure cost and demand checks.'}
            </span>
          </p>
          <button
            type="button"
            disabled={running}
            onClick={runRecoveryStream}
            className="px-5 py-2.5 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            {running && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {running
                ? isTe
                  ? 'విశ్లేషణ జరుగుతోంది...'
                  : 'Running Recovery Diagnosis...'
                : isTe
                  ? 'నష్ట నివారణ విశ్లేషణ ప్రారంభించండి'
                  : 'Run Loss Recovery Diagnosis'}
            </span>
          </button>
        </div>
      </div>

      {running && (
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-4 flex items-center gap-3 text-sm text-gray-700">
          <Loader2 className="w-4 h-4 text-[#14532D] animate-spin shrink-0" />
          <span>
            {isTe
              ? 'మీ ఆదాయం, ఖర్చులు మరియు కోలుకునే మార్గాలను పరిశీలిస్తున్నాము...'
              : 'Analyzing your income, expenses, and recovery options...'}
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-2.5 text-sm text-red-800">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Diagnosis Output */}
      {displayAnalysis && (
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-6">
          <div className="pb-4 border-b border-[#E2E8E5]">
            <p className="text-xs font-semibold text-[#14532D]">
              {isTe ? 'పరిస్థితి సారాంశం' : 'Diagnosis Summary'}
            </p>
            <p className="text-base font-medium text-[#111827] mt-1">
              {displayAnalysis.statusAssessment}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <h3 className="text-sm font-semibold text-[#111827] mb-2">
                {isTe ? 'నష్టానికి కారణమవుతున్న అంశాలు' : 'Possible Cost & Loss Drivers'}
              </h3>
              <ul className="space-y-2 text-xs text-gray-700 list-disc pl-4">
                {displayAnalysis.possibleLossDrivers.map((d, i) => (
                  <li key={i} className="leading-relaxed">
                    {d}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#111827] mb-2">
                {isTe ? 'ఖర్చులు తగ్గించుకునే మార్గాలు' : 'Expense Reduction Actions'}
              </h3>
              <ul className="space-y-2 text-xs text-gray-700 list-disc pl-4">
                {displayAnalysis.expenseReductionSuggestions.map((d, i) => (
                  <li key={i} className="leading-relaxed">
                    {d}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#111827] mb-2">
                {isTe ? 'అమ్మకాలు పెంచుకునే మార్గాలు' : 'Demand & Marketing Ideas'}
              </h3>
              <ul className="space-y-2 text-xs text-gray-700 list-disc pl-4">
                {displayAnalysis.demandAndMarketingSuggestions.map((d, i) => (
                  <li key={i} className="leading-relaxed">
                    {d}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5]">
            <h3 className="text-xs font-semibold text-[#111827]">
              {isTe ? 'ధరలు & సప్లయర్ ఖర్చుల పరిశీలన' : 'Pricing & Supplier Cost Review'}
            </h3>
            <p className="text-xs text-gray-700 mt-1 leading-relaxed">
              {displayAnalysis.pricingAndSupplierReview}
            </p>
          </div>

          <p className="text-xs text-gray-500 italic">{displayAnalysis.disclaimer}</p>

          <GuidanceFeedbackCard
            language={language}
            moduleType="loss_recovery"
            guidanceSummary={displayAnalysis.statusAssessment}
          />
        </div>
      )}

      {/* Persistent 30-Day Improvement Plan Tracker */}
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-6">
        <h2 className="text-base font-semibold text-[#111827] mb-1">
          {isTe ? '30 రోజుల మెరుగుదల పనుల జాబితా' : '30-Day Improvement Plan Progress Tracker'}
        </h2>
        <p className="text-xs text-gray-500 mb-4">
          {isTe
            ? 'మీరు చేసిన పనుల స్థితిని మార్చండి మరియు కొత్త లెక్కలను నమోదు చేసి మార్పును చూడండి.'
            : 'Update status as you complete actions, and log new financial entries to verify impact.'}
        </p>

        {plans.length === 0 ? (
          <p className="text-xs text-gray-500 py-6 text-center">
            {isTe
              ? 'ఇంకా మెరుగుదల పనులు తయారు కాలేదు. పైన ఉన్న బటన్ నొక్కి విశ్లేషణ ప్రారంభించండి.'
              : 'No improvement plan tasks generated yet. Run the Loss Recovery Diagnosis above.'}
          </p>
        ) : (
          <div className="space-y-3">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className="p-4 rounded-lg border border-[#E2E8E5] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-gray-500">
                    <span className="font-mono-num font-semibold text-[#14532D]">
                      {plan.dayRange}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{plan.expectedImpact}</span>
                  </div>
                  <p className="text-sm font-semibold text-[#111827] mt-1">{plan.title}</p>
                  <p className="text-xs text-gray-600 mt-1">{plan.actionItem}</p>
                </div>

                <div className="flex items-center gap-1 p-1 bg-[#F6F8F7] border border-[#E2E8E5] rounded-lg shrink-0 self-start sm:self-center">
                  {(['pending', 'in_progress', 'completed'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => onUpdatePlanStatus(plan.id, status)}
                      className={`px-2.5 py-1 text-xs font-medium rounded capitalize whitespace-nowrap ${
                        plan.status === status
                          ? status === 'completed'
                            ? 'bg-[#14532D] text-white'
                            : 'bg-white text-[#111827] shadow-sm'
                          : 'text-gray-600 hover:text-[#111827]'
                      }`}
                    >
                      {status === 'completed' && (
                        <CheckCircle2 className="w-3 h-3 inline mr-1 -mt-0.5" />
                      )}
                      {statusLabel(status)}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
