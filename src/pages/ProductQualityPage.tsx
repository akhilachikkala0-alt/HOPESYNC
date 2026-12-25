import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  ImageOff,
  Loader2,
  Package,
  RotateCcw,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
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
import { authFetch } from '../lib/firebase.ts';
import { formatINR, localizeCategory } from '../lib/i18n.ts';
import type { AppPage, BusinessProfile, LanguageCode } from '../types/app.ts';

interface ProductQualityAiResult {
  qualityScore: number;
  qualityRating: 'excellent' | 'good' | 'needs_improvement' | 'critical';
  imageAnalysisStatus: 'analyzed' | 'no_image_provided';
  imageObservations: string[];
  detectedQualityIssues: string[];
  possibleSalesDropReasons: string[];
  qualityImprovements: string[];
  customerSatisfactionTips: string[];
  financialInsights: string[];
  summary: string;
  disclaimer: string;
}

interface ProductQualityRecord {
  id: number;
  userId: number;
  productName: string;
  businessCategory: string;
  analysisMonth: string;
  stitchingQuality: string;
  fittingQuality: string;
  clothQuality: string;
  finishingQuality: string;
  customerFeedback: string;
  imageAnalyzed: boolean;
  imageFileName: string | null;
  unitsSold: number;
  unitsUnsold: number;
  sellingPriceInr: number;
  materialCostPerUnitInr: number;
  labourCostPerUnitInr: number;
  otherExpensesInr: number;
  totalRevenueInr: number;
  totalExpensesInr: number;
  unsoldInventoryValueInr: number;
  netProfitOrLossInr: number;
  profitMarginPct: number;
  qualityScore: number;
  qualityRating: 'excellent' | 'good' | 'needs_improvement' | 'critical';
  language: string;
  createdAt: string | null;
  analysis: ProductQualityAiResult | null;
}

interface MonthlyProductSummary {
  month: string;
  revenue: number;
  expenses: number;
  profitOrLoss: number;
  unsoldInventoryValue: number;
  unitsSold: number;
  avgQualityScore: number;
  recordCount: number;
}

interface ProductQualityTotals {
  totalRevenueInr: number;
  totalExpensesInr: number;
  netProfitOrLossInr: number;
  isProfit: boolean;
  unsoldInventoryValueInr: number;
  totalUnitsSold: number;
  avgQualityScore: number | null;
  recordCount: number;
}

interface ProductQualityPageProps {
  language: LanguageCode;
  profile: BusinessProfile | null;
  isAuthenticated: boolean;
  onNavigate: (page: AppPage) => void;
}

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function getCurrentMonth(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

const RATING_META: Record<
  ProductQualityRecord['qualityRating'],
  { en: string; te: string; badgeClass: string }
> = {
  excellent: {
    en: 'Excellent',
    te: 'అత్యుత్తమం',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  good: {
    en: 'Good',
    te: 'మంచిది',
    badgeClass: 'bg-green-50 text-green-800 border-green-200',
  },
  needs_improvement: {
    en: 'Needs Improvement',
    te: 'మెరుగుదల అవసరం',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  critical: {
    en: 'Critical',
    te: 'తక్షణ శ్రద్ధ అవసరం',
    badgeClass: 'bg-red-50 text-red-800 border-red-200',
  },
};

export function ProductQualityPage({
  language,
  profile,
  isAuthenticated,
  onNavigate,
}: ProductQualityPageProps) {
  const te = language === 'te';

  // Form state — always starts empty for real business records
  const [productName, setProductName] = useState('');
  const [businessCategory, setBusinessCategory] = useState(
    profile?.category?.trim() || 'Tailoring & Apparel',
  );
  const [analysisMonth, setAnalysisMonth] = useState(getCurrentMonth);
  const [stitchingQuality, setStitchingQuality] = useState('');
  const [fittingQuality, setFittingQuality] = useState('');
  const [clothQuality, setClothQuality] = useState('');
  const [finishingQuality, setFinishingQuality] = useState('');
  const [customerFeedback, setCustomerFeedback] = useState('');

  const [unitsSold, setUnitsSold] = useState('');
  const [unitsUnsold, setUnitsUnsold] = useState('');
  const [sellingPriceInr, setSellingPriceInr] = useState('');
  const [materialCostPerUnitInr, setMaterialCostPerUnitInr] = useState('');
  const [labourCostPerUnitInr, setLabourCostPerUnitInr] = useState('');
  const [otherExpensesInr, setOtherExpensesInr] = useState('');

  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [imageFileName, setImageFileName] = useState<string | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Saved records & dashboard state
  const [records, setRecords] = useState<ProductQualityRecord[]>([]);
  const [monthlySummaries, setMonthlySummaries] = useState<MonthlyProductSummary[]>([]);
  const [totals, setTotals] = useState<ProductQualityTotals>({
    totalRevenueInr: 0,
    totalExpensesInr: 0,
    netProfitOrLossInr: 0,
    isProfit: true,
    unsoldInventoryValueInr: 0,
    totalUnitsSold: 0,
    avgQualityScore: null,
    recordCount: 0,
  });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // UI feedback state
  const [loadingList, setLoadingList] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [exampleLoaded, setExampleLoaded] = useState(false);
  const inFlightRef = useRef(false);

  const loadRecords = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoadingList(true);
    try {
      const res = await authFetch('/api/product-quality');
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          body.error ||
            (te
              ? 'సేవ్ చేసిన ఉత్పత్తి విశ్లేషణలను లోడ్ చేయలేకపోయాము.'
              : 'Could not load saved product analyses.'),
        );
      }
      const data = (await res.json()) as {
        records: ProductQualityRecord[];
        monthlySummaries: MonthlyProductSummary[];
        totals: ProductQualityTotals;
      };
      setRecords(data.records ?? []);
      setMonthlySummaries(data.monthlySummaries ?? []);
      if (data.totals) setTotals(data.totals);
      setSelectedId((prev) => {
        if (prev && data.records?.some((r) => r.id === prev)) return prev;
        return data.records?.[0]?.id ?? null;
      });
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : te
            ? 'సేవ్ చేసిన విశ్లేషణలను లోడ్ చేయలేకపోయాము.'
            : 'Unable to load saved analyses.',
      );
    } finally {
      setLoadingList(false);
    }
  }, [isAuthenticated, te]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  // Clean preview URL safely
  useEffect(() => {
    return () => {
      if (imagePreviewUrl && imagePreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(imagePreviewUrl);
      }
    };
  }, [imagePreviewUrl]);

  // Live deterministic formula preview matching backend math
  const livePreview = useMemo(() => {
    const sold = unitsSold === '' ? NaN : Number(unitsSold);
    const unsold = unitsUnsold === '' ? 0 : Number(unitsUnsold);
    const price = sellingPriceInr === '' ? NaN : Number(sellingPriceInr);
    const mat = materialCostPerUnitInr === '' ? NaN : Number(materialCostPerUnitInr);
    const lab = labourCostPerUnitInr === '' ? NaN : Number(labourCostPerUnitInr);
    const other = otherExpensesInr === '' ? 0 : Number(otherExpensesInr);

    const ready =
      Number.isFinite(sold) &&
      sold >= 0 &&
      Number.isFinite(price) &&
      price >= 0 &&
      Number.isFinite(mat) &&
      mat >= 0 &&
      Number.isFinite(lab) &&
      lab >= 0 &&
      Number.isFinite(unsold) &&
      unsold >= 0 &&
      Number.isFinite(other) &&
      other >= 0;

    if (!ready) return null;

    const rSold = Math.round(sold);
    const rUnsold = Math.round(unsold);
    const rPrice = Math.round(price);
    const rMat = Math.round(mat);
    const rLab = Math.round(lab);
    const rOther = Math.round(other);

    const unitCost = rMat + rLab;
    const revenue = rSold * rPrice;
    const expenses = rSold * unitCost + rOther;
    const net = revenue - expenses;
    const unsoldVal = rUnsold * unitCost;
    const margin = revenue > 0 ? Number(((net / revenue) * 100).toFixed(1)) : 0;

    return {
      revenue,
      expenses,
      net,
      unsoldVal,
      margin,
      isProfit: net >= 0,
    };
  }, [
    unitsSold,
    unitsUnsold,
    sellingPriceInr,
    materialCostPerUnitInr,
    labourCostPerUnitInr,
    otherExpensesInr,
  ]);

  const selectedRecord = useMemo(
    () => records.find((r) => r.id === selectedId) ?? records[0] ?? null,
    [records, selectedId],
  );

  const handleImageChange = (e: ChangeEvent<HTMLInputElement>) => {
    setFormError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setFormError(
        te
          ? 'దయచేసి JPEG, PNG లేదా WebP ఫోటో మాత్రమే అప్‌లోడ్ చేయండి.'
          : 'Please upload a JPEG, PNG, or WebP product photo.',
      );
      e.target.value = '';
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setFormError(
        te
          ? 'ఫోటో పరిమాణం 5 MB లోపు ఉండాలి.'
          : 'Product photo must be under 5 MB.',
      );
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      setImageBase64(base64);
      setImageMimeType(file.type);
      setImageFileName(file.name);
      setImagePreviewUrl(result);
    };
    reader.onerror = () => {
      setFormError(
        te ? 'ఫోటోను చదవలేకపోయాము. మళ్ళీ ప్రయత్నించండి.' : 'Could not read the selected image.',
      );
    };
    reader.readAsDataURL(file);
  };

  const clearImage = () => {
    setImageBase64(null);
    setImageMimeType(null);
    setImageFileName(null);
    setImagePreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const fillBlouseExample = () => {
    setFormError(null);
    setSuccessMsg(null);
    setExampleLoaded(true);
    setProductName(te ? 'కాటన్ మగ్గం బ్లౌజ్' : 'Cotton Designer Blouse');
    setBusinessCategory('Tailoring & Apparel');
    setAnalysisMonth(getCurrentMonth());
    setStitchingQuality(
      te
        ? 'సైడ్ కుట్లు బలంగా ఉన్నాయి కానీ భుజాల దగ్గర కొంచెం వదులుగా ఉంది'
        : 'Side seams are strong, slight loose stitch near shoulder piping',
    );
    setFittingQuality(
      te
        ? 'నడుము మరియు చేతుల ఫిట్టింగ్ బాగుంది; ఇద్దరు కస్టమర్లు భుజం ఫిట్టింగ్ మార్చాలని అడిగారు'
        : 'Good waist and sleeve fit; two customers requested shoulder alteration',
    );
    setClothQuality(
      te
        ? 'స్వచ్ఛమైన కాటన్ క్లాత్, ఉతికినా రంగు పోలేదు'
        : 'Good pure cotton fabric, no color bleed after wash',
    );
    setFinishingQuality(
      te
        ? 'హుక్స్ గట్టిగా ఉన్నాయి కానీ అంచుల్లో కొన్ని వదులైన దారాలు కనిపించాయి'
        : 'Hooks are sturdy, minor loose threads along hem edges',
    );
    setCustomerFeedback(
      te
        ? 'డిజైన్ మరియు క్లాత్ నచ్చింది కానీ డెలివరీ సమయం మరియు ఫినిషింగ్ ఇంకా మెరుగ్గా ఉండాలని చెప్పారు'
        : 'Customers like fabric and design, but asked for neater thread trimming and faster delivery.',
    );
    setUnitsSold('40');
    setUnitsUnsold('5');
    setSellingPriceInr('450');
    setMaterialCostPerUnitInr('180');
    setLabourCostPerUnitInr('120');
    setOtherExpensesInr('1000');
  };

  const resetForm = () => {
    setProductName('');
    setStitchingQuality('');
    setFittingQuality('');
    setClothQuality('');
    setFinishingQuality('');
    setCustomerFeedback('');
    setUnitsSold('');
    setUnitsUnsold('');
    setSellingPriceInr('');
    setMaterialCostPerUnitInr('');
    setLabourCostPerUnitInr('');
    setOtherExpensesInr('');
    clearImage();
    setExampleLoaded(false);
    setFormError(null);
    setSuccessMsg(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current) return;
    setFormError(null);
    setSuccessMsg(null);

    if (!isAuthenticated) {
      setFormError(
        te
          ? 'మీ విశ్లేషణను సేవ్ చేయడానికి మరియు AI సలహాల కోసం సైన్ ఇన్ చేయండి.'
          : 'Please sign in to run live AI analysis and save records to your account.',
      );
      return;
    }

    if (productName.trim().length < 2) {
      setFormError(
        te ? 'దయచేసి ఉత్పత్తి పేరును నమోదు చేయండి.' : 'Please enter a valid product name.',
      );
      return;
    }
    if (
      !stitchingQuality.trim() ||
      !fittingQuality.trim() ||
      !clothQuality.trim() ||
      !finishingQuality.trim()
    ) {
      setFormError(
        te
          ? 'కుట్టు, ఫిట్టింగ్, క్లాత్ నాణ్యత మరియు ఫినిషింగ్ వివరాలన్నింటినీ పూరించండి.'
          : 'Please fill in stitching, fitting, cloth quality, and finishing details.',
      );
      return;
    }
    if (
      unitsSold === '' ||
      sellingPriceInr === '' ||
      materialCostPerUnitInr === '' ||
      labourCostPerUnitInr === ''
    ) {
      setFormError(
        te
          ? 'అమ్మిన సంఖ్య, అమ్మకపు ధర, మెటీరియల్ ఖర్చు మరియు కూలీ ఖర్చు నమోదు చేయండి.'
          : 'Please enter products sold, selling price, material cost, and labour cost.',
      );
      return;
    }

    inFlightRef.current = true;
    setSubmitting(true);
    try {
      const res = await authFetch('/api/product-quality/analyze', {
        method: 'POST',
        body: JSON.stringify({
          productName: productName.trim(),
          businessCategory: businessCategory.trim() || 'Tailoring & Apparel',
          analysisMonth,
          stitchingQuality: stitchingQuality.trim(),
          fittingQuality: fittingQuality.trim(),
          clothQuality: clothQuality.trim(),
          finishingQuality: finishingQuality.trim(),
          customerFeedback: customerFeedback.trim(),
          unitsSold: Number(unitsSold),
          unitsUnsold: unitsUnsold === '' ? 0 : Number(unitsUnsold),
          sellingPriceInr: Number(sellingPriceInr),
          materialCostPerUnitInr: Number(materialCostPerUnitInr),
          labourCostPerUnitInr: Number(labourCostPerUnitInr),
          otherExpensesInr: otherExpensesInr === '' ? 0 : Number(otherExpensesInr),
          imageBase64,
          imageMimeType,
          imageFileName,
          language,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        record?: ProductQualityRecord;
      };
      if (!res.ok) {
        throw new Error(
          data.error ||
            (te ? 'విశ్లేషణలో లోపం జరిగింది.' : 'Failed to analyze product quality and profit.'),
        );
      }
      setSuccessMsg(
        te
          ? 'విశ్లేషణ పూర్తయింది మరియు మీ ఖాతాలో సేవ్ చేయబడింది.'
          : 'Analysis completed and saved to your account.',
      );
      setExampleLoaded(false);
      await loadRecords();
      if (data.record?.id) {
        setSelectedId(data.record.id);
      }
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : te
            ? 'సర్వర్‌తో కనెక్ట్ కాలేకపోయాము.'
            : 'Could not reach the server. Please try again.',
      );
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    setFormError(null);
    try {
      const res = await authFetch(`/api/product-quality/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          data.error ||
            (te ? 'రికార్డును తొలగించలేకపోయాము.' : 'Could not delete record.'),
        );
      }
      setConfirmDeleteId(null);
      await loadRecords();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : te
            ? 'రికార్డును తొలగించడం విఫలమైంది.'
            : 'Failed to delete record.',
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#14532D] uppercase tracking-wide mb-1">
            <ClipboardCheck className="w-4 h-4" />
            <span>{te ? 'ఉత్పత్తి నాణ్యత & ఆర్థిక విశ్లేషణ' : 'Quality & Financial Analysis'}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#111827]">
            {te ? 'AI ఉత్పత్తి నాణ్యత & లాభ విశ్లేషణ' : 'AI Product Quality & Profit Analyzer'}
          </h1>
          <p className="text-sm text-gray-600 mt-1 max-w-2xl">
            {te
              ? 'మీ ఉత్పత్తి నాణ్యత (కుట్టు, ఫిట్టింగ్, క్లాత్, ఫినిషింగ్), కస్టమర్ ఫీడ్‌బ్యాక్ మరియు ఖర్చులను నమోదు చేసి ఖచ్చితమైన లాభ/నష్ట గణన మరియు ఆచరణాత్మక AI సలహాలను పొందండి.'
              : 'Track product craftsmanship, customer feedback, sales, and costs. Backend verifies exact Profit/Loss = Revenue − Total Expenses while keeping unsold inventory separate.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fillBlouseExample}
            className="px-3.5 py-2 rounded-lg border border-[#E2E8E5] bg-white hover:bg-[#F6F8F7] text-xs font-medium text-gray-700 transition-colors"
          >
            {te ? 'బ్లౌజ్ షాప్ నమూనా నింపండి' : 'Fill blouse shop example'}
          </button>
          <button
            type="button"
            onClick={resetForm}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E2E8E5] bg-white hover:bg-[#F6F8F7] text-xs font-medium text-gray-600 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{te ? 'క్లియర్' : 'Reset'}</span>
          </button>
        </div>
      </div>

      {!isAuthenticated && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-amber-900">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              {te
                ? 'ఈ ఫీచర్ మీ స్వంత వ్యాపార రికార్డులను PostgreSQL లో సేవ్ చేస్తుంది. విశ్లేషణ రన్ చేయడానికి సైన్ ఇన్ చేయండి.'
                : 'Sign in to analyze products with Gemini AI and keep your records privately in your account.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('login')}
            className="px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-xs font-semibold"
          >
            {te ? 'సైన్ ఇన్' : 'Sign In'}
          </button>
        </div>
      )}

      {exampleLoaded && (
        <div className="p-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#14532D] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            {te
              ? 'ఇది కేవలం ఫారమ్‌లో నింపిన నమూనా మాత్రమే — మీరు "విశ్లేషించండి" క్లిక్ చేసే వరకు డేటాబేస్‌లో సేవ్ కాదు.'
              : 'Sample inputs loaded into the form only — nothing is saved to your database records unless you submit.'}
          </span>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="bg-white rounded-xl border border-[#E2E8E5] p-4">
          <p className="text-xs font-medium text-gray-500">
            {te ? 'సగటు నాణ్యత స్కోర్' : 'Avg Quality Score'}
          </p>
          <p className="text-2xl font-bold text-[#111827] mt-1">
            {totals.avgQualityScore !== null ? `${totals.avgQualityScore}/100` : '—'}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {totals.recordCount} {te ? 'సేవ్ చేసిన విశ్లేషణలు' : 'saved analyses'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E8E5] p-4">
          <p className="text-xs font-medium text-gray-500">
            {te ? 'మొత్తం ఆదాయం' : 'Total Revenue'}
          </p>
          <p className="text-2xl font-bold text-[#111827] mt-1">
            {formatINR(totals.totalRevenueInr)}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {totals.totalUnitsSold} {te ? 'యూనిట్లు అమ్ముడయ్యాయి' : 'units sold'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E8E5] p-4">
          <p className="text-xs font-medium text-gray-500">
            {te ? 'మొత్తం ఖర్చులు' : 'Total Expenses'}
          </p>
          <p className="text-2xl font-bold text-[#111827] mt-1">
            {formatINR(totals.totalExpensesInr)}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {te ? 'అమ్మిన ఉత్పత్తుల ఖర్చు మాత్రమే' : 'Sold units + other costs'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E8E5] p-4">
          <p className="text-xs font-medium text-gray-500">
            {totals.isProfit
              ? te
                ? 'నికర లాభం'
                : 'Net Profit'
              : te
                ? 'నికర నష్టం'
                : 'Net Loss'}
          </p>
          <p
            className={`text-2xl font-bold mt-1 flex items-center gap-1.5 ${
              totals.recordCount === 0
                ? 'text-[#111827]'
                : totals.isProfit
                  ? 'text-[#14532D]'
                  : 'text-red-700'
            }`}
          >
            {totals.recordCount > 0 &&
              (totals.isProfit ? (
                <TrendingUp className="w-5 h-5" />
              ) : (
                <TrendingDown className="w-5 h-5" />
              ))}
            <span>{formatINR(Math.abs(totals.netProfitOrLossInr))}</span>
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {te ? 'ఆదాయం − మొత్తం ఖర్చులు' : 'Revenue − Total Expenses'}
          </p>
        </div>

        <div className="bg-[#F8FAF9] rounded-xl border border-[#E2E8E5] p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-gray-600">
              {te ? 'అమ్మని స్టాక్ విలువ' : 'Unsold Stock Value'}
            </p>
            <Package className="w-4 h-4 text-gray-500" />
          </div>
          <p className="text-2xl font-bold text-[#111827] mt-1">
            {formatINR(totals.unsoldInventoryValueInr)}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {te ? 'ఖర్చులలో కలపబడదు' : 'Tracked separately from expenses'}
          </p>
        </div>
      </div>

      {/* Main Layout: Form + Selected Analysis */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Form Card */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 bg-white rounded-xl border border-[#E2E8E5] p-5 sm:p-6 space-y-5"
        >
          <h2 className="text-base font-bold text-[#111827]">
            {te ? 'కొత్త ఉత్పత్తి విశ్లేషణ నమోదు చేయండి' : 'New Product Analysis'}
          </h2>

          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Product Info */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {te ? 'ఉత్పత్తి పేరు *' : 'Product Name *'}
              </label>
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder={te ? 'ఉదా: కాటన్ బ్లౌజ్' : 'e.g., Cotton Designer Blouse'}
                className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D]"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {te ? 'వ్యాపార వర్గం' : 'Business Category'}
                </label>
                <input
                  type="text"
                  value={businessCategory}
                  onChange={(e) => setBusinessCategory(e.target.value)}
                  placeholder={te ? 'టైలరింగ్ & వస్త్రాలు' : 'Tailoring & Apparel'}
                  className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {te ? 'నెల (YYYY-MM) *' : 'Analysis Month *'}
                </label>
                <input
                  type="month"
                  value={analysisMonth}
                  onChange={(e) => setAnalysisMonth(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D]"
                  required
                />
              </div>
            </div>
          </div>

          {/* Quality Details */}
          <div className="pt-4 border-t border-[#E2E8E5] space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#14532D]">
              {te ? '1. ఉత్పత్తి నాణ్యత వివరాలు' : '1. Product Quality Details'}
            </h3>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {te ? 'కుట్టు నాణ్యత (Stitching) *' : 'Stitching Quality *'}
              </label>
              <input
                type="text"
                value={stitchingQuality}
                onChange={(e) => setStitchingQuality(e.target.value)}
                placeholder={te ? 'కుట్లు బలంగా ఉన్నాయా లేదా వదులుగా ఉన్నాయా?' : 'e.g., Strong side seams, uneven neck piping'}
                className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {te ? 'ఫిట్టింగ్ నాణ్యత (Fitting) *' : 'Fitting Quality *'}
              </label>
              <input
                type="text"
                value={fittingQuality}
                onChange={(e) => setFittingQuality(e.target.value)}
                placeholder={te ? 'భుజం, నడుము, చేతుల ఫిట్టింగ్ ఎలా ఉంది?' : 'e.g., Good sleeve fit, tight at shoulder'}
                className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {te ? 'క్లాత్ / ముడి పదార్థం నాణ్యత *' : 'Cloth / Material Quality *'}
              </label>
              <input
                type="text"
                value={clothQuality}
                onChange={(e) => setClothQuality(e.target.value)}
                placeholder={te ? 'రంగు, మందం, ఉతికిన తర్వాత స్థితి' : 'e.g., Soft pure cotton, slight shrinkage after wash'}
                className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {te ? 'ఫినిషింగ్ వివరాలు *' : 'Finishing Quality *'}
              </label>
              <input
                type="text"
                value={finishingQuality}
                onChange={(e) => setFinishingQuality(e.target.value)}
                placeholder={te ? 'హుక్స్, ఇస్త్రీ, దారాల కటింగ్' : 'e.g., Neat hooks, few loose threads at hem'}
                className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {te ? 'కస్టమర్ ఫీడ్‌బ్యాక్ (ఐచ్ఛికం)' : 'Customer Feedback (Optional)'}
              </label>
              <textarea
                rows={2}
                value={customerFeedback}
                onChange={(e) => setCustomerFeedback(e.target.value)}
                placeholder={
                  te
                    ? 'కస్టమర్లు ఏమంటున్నారు? ఫిర్యాదులు లేదా ప్రశంసలు'
                    : 'What do customers like or complain about?'
                }
                className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D]"
              />
            </div>

            {/* Optional Product Image Upload */}
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {te ? 'ఉత్పత్తి ఫోటో (ఐచ్ఛికం)' : 'Product Photo (Optional)'}
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageChange}
                className="hidden"
              />
              {imagePreviewUrl ? (
                <div className="flex items-center gap-3 p-2.5 rounded-lg border border-[#E2E8E5] bg-[#F8FAF9]">
                  <img
                    src={imagePreviewUrl}
                    alt={imageFileName || 'Product preview'}
                    className="w-16 h-16 object-cover rounded-md border border-[#E2E8E5]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-gray-900 truncate">{imageFileName}</p>
                    <p className="text-[11px] text-[#14532D] mt-0.5">
                      {te
                        ? 'Gemini ఫోటో పరిశీలనకు సిద్ధంగా ఉంది'
                        : 'Ready for Gemini visual inspection'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={clearImage}
                    className="p-1.5 rounded-md text-gray-500 hover:bg-gray-200 hover:text-gray-800"
                    aria-label={te ? 'ఫోటో తొలగించండి' : 'Remove photo'}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full px-3 py-3 rounded-lg border border-dashed border-gray-300 bg-[#F8FAF9] hover:bg-[#F0FDF4] hover:border-[#14532D]/50 text-xs text-gray-700 flex items-center justify-center gap-2 transition-colors"
                >
                  <Camera className="w-4 h-4 text-[#14532D]" />
                  <span>
                    {te
                      ? 'JPEG, PNG లేదా WebP ఫోటో అప్‌లోడ్ చేయండి (గరిష్టంగా 5 MB)'
                      : 'Upload JPEG, PNG, or WebP photo (max 5 MB)'}
                  </span>
                </button>
              )}
              <p className="text-[11px] text-gray-500 mt-1">
                {te
                  ? 'ఫోటో జతచేసినప్పుడు మాత్రమే కనిపించే కుట్టు/ఫినిషింగ్ లోపాలను విశ్లేషిస్తాము.'
                  : 'Visual defects are checked only when a photo is uploaded.'}
              </p>
            </div>
          </div>

          {/* Financial Details */}
          <div className="pt-4 border-t border-[#E2E8E5] space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#14532D]">
              {te ? '2. అమ్మకాలు & ఖర్చుల వివరాలు' : '2. Sales & Cost Details'}
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {te ? 'అమ్మిన సంఖ్య *' : 'Products Sold *'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={unitsSold}
                  onChange={(e) => setUnitsSold(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {te ? 'అమ్మని స్టాక్ (ఐచ్ఛికం)' : 'Unsold Stock Units'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={unitsUnsold}
                  onChange={(e) => setUnitsUnsold(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {te ? 'అమ్మకపు ధర / యూనిట్ (₹) *' : 'Selling Price / Unit (₹) *'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={sellingPriceInr}
                  onChange={(e) => setSellingPriceInr(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {te ? 'మెటీరియల్ ఖర్చు / యూనిట్ (₹) *' : 'Material Cost / Unit (₹) *'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={materialCostPerUnitInr}
                  onChange={(e) => setMaterialCostPerUnitInr(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {te ? 'కూలీ ఖర్చు / యూనిట్ (₹) *' : 'Labour Cost / Unit (₹) *'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={labourCostPerUnitInr}
                  onChange={(e) => setLabourCostPerUnitInr(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {te ? 'ఇతర ఖర్చులు (₹)' : 'Other Expenses (₹)'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={otherExpensesInr}
                  onChange={(e) => setOtherExpensesInr(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-lg border border-[#D1D5DB] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D]"
                />
              </div>
            </div>

            {livePreview && (
              <div className="p-3.5 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5] space-y-1.5 text-xs">
                <p className="font-semibold text-gray-800">
                  {te ? 'తక్షణ అంచనా (బ్యాకెండ్ ధృవీకరిస్తుంది)' : 'Live Preview (verified by backend)'}
                </p>
                <div className="flex justify-between text-gray-700">
                  <span>{te ? 'ఆదాయం (అమ్మినవి × ధర)' : 'Revenue (Sold × Price)'}</span>
                  <span className="font-semibold">{formatINR(livePreview.revenue)}</span>
                </div>
                <div className="flex justify-between text-gray-700">
                  <span>{te ? 'మొత్తం ఖర్చులు (అమ్మినవి + ఇతర)' : 'Total Expenses (Sold + Other)'}</span>
                  <span className="font-semibold">{formatINR(livePreview.expenses)}</span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-gray-200 font-bold">
                  <span>{livePreview.isProfit ? (te ? 'లాభం' : 'Profit') : te ? 'నష్టం' : 'Loss'}</span>
                  <span className={livePreview.isProfit ? 'text-[#14532D]' : 'text-red-700'}>
                    {livePreview.isProfit ? '' : '−'}
                    {formatINR(Math.abs(livePreview.net))} ({livePreview.margin}%)
                  </span>
                </div>
                <div className="flex justify-between text-gray-500 pt-1">
                  <span>{te ? 'అమ్మని స్టాక్ విలువ (ఖర్చు కాదు)' : 'Unsold Stock Value (not expense)'}</span>
                  <span>{formatINR(livePreview.unsoldVal)}</span>
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || !isAuthenticated}
            className="w-full py-2.5 px-4 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:bg-gray-300 disabled:cursor-not-allowed text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{te ? 'విశ్లేషణ జరుగుతోంది...' : 'Analyzing Quality & Profit...'}</span>
              </>
            ) : (
              <>
                <ClipboardCheck className="w-4 h-4" />
                <span>{te ? 'విశ్లేషించండి & సేవ్ చేయండి' : 'Analyze & Save Report'}</span>
              </>
            )}
          </button>
        </form>

        {/* Right Column: Selected Analysis & Monthly Chart */}
        <div className="xl:col-span-7 space-y-6">
          {/* Selected Report */}
          {selectedRecord ? (
            <div className="bg-white rounded-xl border border-[#E2E8E5] p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-gray-500">
                    {localizeCategory(selectedRecord.businessCategory, language)} • {selectedRecord.analysisMonth}
                  </p>
                  <h2 className="text-xl font-bold text-[#111827] mt-0.5">
                    {selectedRecord.productName}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                      RATING_META[selectedRecord.qualityRating].badgeClass
                    }`}
                  >
                    {te
                      ? RATING_META[selectedRecord.qualityRating].te
                      : RATING_META[selectedRecord.qualityRating].en}{' '}
                    ({selectedRecord.qualityScore}/100)
                  </span>
                </div>
              </div>

              {selectedRecord.analysis?.summary && (
                <p className="text-sm text-gray-700 leading-relaxed bg-[#F8FAF9] border border-[#E2E8E5] rounded-lg p-3.5">
                  {selectedRecord.analysis.summary}
                </p>
              )}

              {/* Financial Breakdown Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-lg bg-[#F8FAF9] border border-[#E2E8E5]">
                  <p className="text-[11px] text-gray-500">{te ? 'ఆదాయం' : 'Revenue'}</p>
                  <p className="text-base font-bold text-[#111827] mt-0.5">
                    {formatINR(selectedRecord.totalRevenueInr)}
                  </p>
                  <p className="text-[11px] text-gray-500">
                    {selectedRecord.unitsSold} × {formatINR(selectedRecord.sellingPriceInr)}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-[#F8FAF9] border border-[#E2E8E5]">
                  <p className="text-[11px] text-gray-500">{te ? 'మొత్తం ఖర్చులు' : 'Total Expenses'}</p>
                  <p className="text-base font-bold text-[#111827] mt-0.5">
                    {formatINR(selectedRecord.totalExpensesInr)}
                  </p>
                  <p className="text-[11px] text-gray-500">
                    {te ? 'ఇతర:' : 'Other:'} {formatINR(selectedRecord.otherExpensesInr)}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-[#F8FAF9] border border-[#E2E8E5]">
                  <p className="text-[11px] text-gray-500">
                    {selectedRecord.netProfitOrLossInr >= 0
                      ? te
                        ? 'లాభం'
                        : 'Profit'
                      : te
                        ? 'నష్టం'
                        : 'Loss'}
                  </p>
                  <p
                    className={`text-base font-bold mt-0.5 ${
                      selectedRecord.netProfitOrLossInr >= 0 ? 'text-[#14532D]' : 'text-red-700'
                    }`}
                  >
                    {selectedRecord.netProfitOrLossInr < 0 ? '−' : ''}
                    {formatINR(Math.abs(selectedRecord.netProfitOrLossInr))}
                  </p>
                  <p className="text-[11px] text-gray-500">
                    {selectedRecord.profitMarginPct}% {te ? 'మార్జిన్' : 'margin'}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-[#F8FAF9] border border-[#E2E8E5]">
                  <p className="text-[11px] text-gray-500">
                    {te ? 'అమ్మని స్టాక్ విలువ' : 'Unsold Stock'}
                  </p>
                  <p className="text-base font-bold text-[#111827] mt-0.5">
                    {formatINR(selectedRecord.unsoldInventoryValueInr)}
                  </p>
                  <p className="text-[11px] text-gray-500">
                    {selectedRecord.unitsUnsold} {te ? 'యూనిట్లు (ఖర్చు కాదు)' : 'units (not expense)'}
                  </p>
                </div>
              </div>

              {/* Image Analysis Status — strictly honest */}
              <div className="p-3.5 rounded-lg border border-[#E2E8E5] bg-white">
                <div className="flex items-center gap-2 text-xs font-semibold text-gray-800 mb-1.5">
                  {selectedRecord.imageAnalyzed ? (
                    <>
                      <Camera className="w-4 h-4 text-[#14532D]" />
                      <span>
                        {te
                          ? `ఫోటో పరిశీలన (${selectedRecord.imageFileName || 'అప్‌లోడ్ చేసిన ఫోటో'})`
                          : `Photo Observations (${selectedRecord.imageFileName || 'uploaded photo'})`}
                      </span>
                    </>
                  ) : (
                    <>
                      <ImageOff className="w-4 h-4 text-gray-500" />
                      <span>
                        {te
                          ? 'ఫోటో అప్‌లోడ్ చేయలేదు — రాసిన వివరాల ఆధారంగా మాత్రమే విశ్లేషణ జరిగింది.'
                          : 'No image uploaded — analysis based on your written details only.'}
                      </span>
                    </>
                  )}
                </div>
                {selectedRecord.imageAnalyzed &&
                  selectedRecord.analysis &&
                  selectedRecord.analysis.imageObservations.length > 0 && (
                    <ul className="list-disc list-inside text-xs text-gray-700 space-y-1 mt-1.5">
                      {selectedRecord.analysis.imageObservations.map((obs, idx) => (
                        <li key={idx}>{obs}</li>
                      ))}
                    </ul>
                  )}
              </div>

              {/* AI Recommendations Lists */}
              {selectedRecord.analysis && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-lg bg-red-50/50 border border-red-100">
                    <h3 className="text-xs font-bold text-red-900 mb-2">
                      {te ? 'గుర్తించిన నాణ్యత సమస్యలు' : 'Possible Quality Issues'}
                    </h3>
                    <ul className="list-disc list-inside text-xs text-gray-700 space-y-1.5">
                      {selectedRecord.analysis.detectedQualityIssues.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-4 rounded-lg bg-amber-50/50 border border-amber-100">
                    <h3 className="text-xs font-bold text-amber-900 mb-2">
                      {te ? 'అమ్మకాలు తగ్గడానికి కారణాలు' : 'Possible Reasons for Reduced Sales'}
                    </h3>
                    <ul className="list-disc list-inside text-xs text-gray-700 space-y-1.5">
                      {selectedRecord.analysis.possibleSalesDropReasons.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-4 rounded-lg bg-emerald-50/60 border border-emerald-100">
                    <h3 className="text-xs font-bold text-[#14532D] mb-2">
                      {te ? 'నాణ్యత మెరుగుదల సూచనలు' : 'Practical Quality Improvements'}
                    </h3>
                    <ul className="list-disc list-inside text-xs text-gray-700 space-y-1.5">
                      {selectedRecord.analysis.qualityImprovements.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                    <h3 className="text-xs font-bold text-slate-900 mb-2">
                      {te ? 'కస్టమర్ సంతృప్తి చిట్కాలు' : 'Customer Satisfaction Tips'}
                    </h3>
                    <ul className="list-disc list-inside text-xs text-gray-700 space-y-1.5">
                      {selectedRecord.analysis.customerSatisfactionTips.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {selectedRecord.analysis && selectedRecord.analysis.financialInsights.length > 0 && (
                <div className="p-4 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0]">
                  <h3 className="text-xs font-bold text-[#14532D] mb-2">
                    {te ? 'ఆర్థిక సలహాలు' : 'Financial Insights'}
                  </h3>
                  <ul className="list-disc list-inside text-xs text-gray-800 space-y-1.5">
                    {selectedRecord.analysis.financialInsights.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedRecord.analysis?.disclaimer && (
                <p className="text-[11px] text-gray-500">{selectedRecord.analysis.disclaimer}</p>
              )}

              <GuidanceFeedbackCard
                language={language}
                moduleType="product_quality"
                guidanceSummary={`${selectedRecord.productName}: ${selectedRecord.analysis?.summary?.slice(0, 140) || (te ? 'ఉత్పత్తి నాణ్యత విశ్లేషణ' : 'Product quality analysis')}`}
              />
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-[#E2E8E5] p-8 text-center">
              <ClipboardCheck className="w-8 h-8 text-gray-300 mx-auto mb-2" />
              <h2 className="text-sm font-semibold text-gray-800">
                {loadingList
                  ? te
                    ? 'సేవ్ చేసిన విశ్లేషణలను లోడ్ చేస్తున్నాము...'
                    : 'Loading saved analyses...'
                  : te
                    ? 'ఇంకా ఉత్పత్తి విశ్లేషణలు సేవ్ కాలేదు'
                    : 'No product analyses yet'}
              </h2>
              <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto">
                {te
                  ? 'ఎడమ వైపు ఫారమ్‌లో మీ ఉత్పత్తి వివరాలు మరియు ఖర్చులను నమోదు చేసి మొదటి విశ్లేషణను పొందండి.'
                  : 'Fill in your product quality and sales details on the left to calculate exact Profit/Loss and get tailored AI recommendations.'}
              </p>
            </div>
          )}

          {/* Monthly Business Performance Chart */}
          <div className="bg-white rounded-xl border border-[#E2E8E5] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-bold text-[#111827]">
                  {te ? 'నెలవారీ వ్యాపార పనితీరు' : 'Monthly Business Performance'}
                </h2>
                <p className="text-xs text-gray-500">
                  {te
                    ? 'ఆదాయం, ఖర్చులు మరియు లాభం/నష్టం (అమ్మని స్టాక్ విలువ వేరుగా చూపబడింది)'
                    : 'Revenue, Total Expenses, and Net Profit/Loss per month (unsold stock excluded from expenses)'}
                </p>
              </div>
            </div>

            {monthlySummaries.length > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlySummaries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#4B5563' }} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#4B5563' }}
                      tickFormatter={(v) => `₹${v}`}
                    />
                    <Tooltip
                      formatter={(value) => formatINR(Number(value ?? 0))}
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid #E2E8E5',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      dataKey="revenue"
                      name={te ? 'ఆదాయం' : 'Revenue'}
                      fill="#14532D"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="expenses"
                      name={te ? 'ఖర్చులు' : 'Expenses'}
                      fill="#9CA3AF"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="profitOrLoss"
                      name={te ? 'లాభం / నష్టం' : 'Profit / Loss'}
                      fill="#16A34A"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-44 flex items-center justify-center rounded-lg border border-dashed border-gray-200 bg-[#F8FAF9] text-xs text-gray-500">
                {te
                  ? 'నెలవారీ చార్ట్ చూడటానికి కనీసం ఒక విశ్లేషణను సేవ్ చేయండి.'
                  : 'Save an analysis to view monthly Revenue, Expenses, and Profit/Loss trends.'}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* History Table */}
      <div className="bg-white rounded-xl border border-[#E2E8E5] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8E5] flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#111827]">
            {te ? 'మీ సేవ్ చేసిన ఉత్పత్తి విశ్లేషణలు' : 'Saved Product Analyses'}
          </h2>
          <span className="text-xs text-gray-500">
            {records.length} {te ? 'రికార్డులు' : 'records'}
          </span>
        </div>

        {records.length === 0 ? (
          <div className="p-6 text-center text-xs text-gray-500">
            {te ? 'ఇంకా రికార్డులు లేవు.' : 'No saved product quality analyses yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8FAF9] border-b border-[#E2E8E5] text-gray-600">
                  <th className="py-3 px-4 font-semibold">{te ? 'నెల' : 'Month'}</th>
                  <th className="py-3 px-4 font-semibold">{te ? 'ఉత్పత్తి' : 'Product'}</th>
                  <th className="py-3 px-4 font-semibold">{te ? 'నాణ్యత' : 'Quality'}</th>
                  <th className="py-3 px-4 font-semibold text-right">{te ? 'అమ్మినవి' : 'Sold'}</th>
                  <th className="py-3 px-4 font-semibold text-right">{te ? 'ఆదాయం' : 'Revenue'}</th>
                  <th className="py-3 px-4 font-semibold text-right">{te ? 'ఖర్చులు' : 'Expenses'}</th>
                  <th className="py-3 px-4 font-semibold text-right">{te ? 'లాభం/నష్టం' : 'Profit/Loss'}</th>
                  <th className="py-3 px-4 font-semibold text-right">{te ? 'అమ్మని స్టాక్' : 'Unsold Stock'}</th>
                  <th className="py-3 px-4 font-semibold text-right">{te ? 'చర్యలు' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8E5]">
                {records.map((rec) => {
                  const active = selectedRecord?.id === rec.id;
                  const meta = RATING_META[rec.qualityRating];
                  return (
                    <tr
                      key={rec.id}
                      className={active ? 'bg-[#F0FDF4]/60' : 'hover:bg-[#F8FAF9]'}
                    >
                      <td className="py-3 px-4 whitespace-nowrap text-gray-600">
                        {rec.analysisMonth}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-gray-900">{rec.productName}</div>
                        <div className="text-[11px] text-gray-500">
                          {rec.imageAnalyzed
                            ? te
                              ? 'ఫోటో పరిశీలించబడింది'
                              : 'Photo analyzed'
                            : te
                              ? 'ఫోటో లేదు'
                              : 'No photo'}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.badgeClass}`}
                        >
                          {rec.qualityScore}/100
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right text-gray-700">{rec.unitsSold}</td>
                      <td className="py-3 px-4 text-right font-medium text-gray-900">
                        {formatINR(rec.totalRevenueInr)}
                      </td>
                      <td className="py-3 px-4 text-right text-gray-700">
                        {formatINR(rec.totalExpensesInr)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-semibold ${
                          rec.netProfitOrLossInr >= 0 ? 'text-[#14532D]' : 'text-red-700'
                        }`}
                      >
                        {rec.netProfitOrLossInr < 0 ? '−' : ''}
                        {formatINR(Math.abs(rec.netProfitOrLossInr))}
                      </td>
                      <td className="py-3 px-4 text-right text-gray-600">
                        {formatINR(rec.unsoldInventoryValueInr)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedId(rec.id)}
                            className="p-1.5 rounded-md border border-[#E2E8E5] text-gray-700 hover:bg-white"
                            title={te ? 'వివరాలు చూడండి' : 'View details'}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {confirmDeleteId === rec.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={deletingId === rec.id}
                                onClick={() => void handleDelete(rec.id)}
                                className="px-2 py-1 rounded bg-red-700 text-white text-[11px] font-semibold"
                              >
                                {deletingId === rec.id
                                  ? '...'
                                  : te
                                    ? 'నిర్ధారించు'
                                    : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-1 rounded border border-gray-300 text-gray-600 text-[11px]"
                              >
                                {te ? 'వద్దు' : 'Cancel'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(rec.id)}
                              className="p-1.5 rounded-md border border-[#E2E8E5] text-gray-500 hover:text-red-700 hover:border-red-200"
                              title={te ? 'తొలగించండి' : 'Delete record'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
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
  );
}
