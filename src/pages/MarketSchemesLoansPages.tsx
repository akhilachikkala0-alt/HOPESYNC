import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Calculator,
  ExternalLink,
  Info,
  Loader2,
  MapPin,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { localizeLoan, localizeMarketRef, localizeScheme } from '../lib/catalogTe.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatINR } from '../lib/i18n.ts';
import type {
  BusinessProfile,
  GovernmentScheme,
  LanguageCode,
  LoanProduct,
  MarketReference,
} from '../types/app.ts';

interface MarketAnalysisPageProps {
  language: LanguageCode;
  profile: BusinessProfile | null;
  references: MarketReference[];
}

export function MarketAnalysisPage({
  language,
  profile,
  references,
}: MarketAnalysisPageProps) {
  const isTe = language === 'te';
  const [village, setVillage] = useState(profile?.village ?? 'Mangalagiri');
  const [mandal, setMandal] = useState('');
  const [district, setDistrict] = useState(profile?.district ?? 'Guntur');
  const [category, setCategory] = useState(profile?.category ?? 'Tailoring & Apparel');
  const [loadingBrief, setLoadingBrief] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);
  const inFlightRef = useRef(false);
  const [groundedBrief, setGroundedBrief] = useState<{
    brief: string;
    sources: Array<{ url: string; title?: string }>;
    searchGrounded?: boolean;
    groundingNotice?: string | null;
    retrievedAt: string;
  } | null>(null);

  const filteredRefs = references.filter(
    (r) =>
      r.district.toLowerCase().includes(district.toLowerCase()) ||
      r.category.toLowerCase().includes(category.split(' ')[0].toLowerCase()),
  );

  const handleGroundedSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setLoadingBrief(true);
    setBriefError(null);
    const locationLabel = mandal.trim()
      ? `${village.trim()}, ${mandal.trim()} Mandal`
      : village.trim();
    try {
      const res = await authFetch('/api/market/search', {
        method: 'POST',
        body: JSON.stringify({
          village: locationLabel,
          district,
          state: profile?.state ?? 'Andhra Pradesh',
          category,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(
          data.error ||
            (isTe ? 'మార్కెట్ సమాచారం తీసుకురాలేకపోయాము.' : 'Failed to fetch market brief.'),
        );
      setGroundedBrief(data);
    } catch (err) {
      setBriefError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'మార్కెట్ శోధన విఫలమైంది.'
            : 'Market search failed.',
      );
    } finally {
      inFlightRef.current = false;
      setLoadingBrief(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-6">
        <h1 className="font-display text-2xl font-bold text-[#111827]">
          {isTe ? 'స్థానిక మార్కెట్ విశ్లేషణ' : 'Hyper-Local Market Insights'}
        </h1>
        <p className="text-sm text-gray-600 mt-1">
          {isTe
            ? 'మీ గ్రామం, మండలం మరియు జిల్లాలో కస్టమర్ల డిమాండ్, పోటీదారులు, అవకాశాలు, సవాళ్లు మరియు తక్కువ ఖర్చు మార్కెటింగ్ చిట్కాలు తెలుసుకోండి.'
            : 'Explore customer demand, competitor overview, opportunities, challenges, and low-cost marketing guidance for your village, mandal, and district. Verified baseline sources are listed explicitly without fabricating live local statistics.'}
        </p>
      </div>

      {/* Live Search Grounded Local Brief Form */}
      <form
        onSubmit={handleGroundedSearch}
        className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {isTe ? 'గ్రామం' : 'Village'}
            </label>
            <input
              type="text"
              value={village}
              onChange={(e) => setVillage(e.target.value)}
              placeholder={isTe ? 'ఉదా: తెనాలి' : 'e.g., Tenali'}
              className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {isTe ? 'మండలం' : 'Mandal'}
            </label>
            <input
              type="text"
              value={mandal}
              onChange={(e) => setMandal(e.target.value)}
              placeholder={isTe ? 'ఉదా: మంగళగిరి' : 'e.g., Mangalagiri'}
              className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {isTe ? 'జిల్లా *' : 'District *'}
            </label>
            <input
              type="text"
              required
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              {isTe ? 'వ్యాపార రకం *' : 'Business Category *'}
            </label>
            <input
              type="text"
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-gray-500 flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-[#14532D] shrink-0" />
            <span>
              {isTe
                ? 'కస్టమర్ల డిమాండ్, పోటీ, అవకాశాలు, సవాళ్లు మరియు మార్కెటింగ్ ఆలోచనలు ఇందులో ఉంటాయి.'
                : 'Covers Customer Demand, Competitors, Opportunities, Challenges & Marketing Ideas.'}
            </span>
          </p>
          <button
            type="submit"
            disabled={loadingBrief}
            className="px-5 py-2.5 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            {loadingBrief ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            <span>
              {loadingBrief
                ? isTe
                  ? 'సమాచారం సేకరిస్తున్నాము...'
                  : 'Generating Insights...'
                : isTe
                  ? 'స్థానిక మార్కెట్ వివరాలు పొందండి'
                  : 'Get Local Market Brief'}
            </span>
          </button>
        </div>

        {briefError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {briefError}
          </div>
        )}
      </form>

      {groundedBrief && (
        <div className="bg-white border border-[#BBF7D0] rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#111827]">
              {isTe
                ? `స్థానిక మార్కెట్ నివేదిక: ${village}${mandal ? `, ${mandal} మండలం` : ''}, ${district}`
                : groundedBrief.searchGrounded === false
                  ? `General Rural Market Brief: ${village}${mandal ? `, ${mandal} Mandal` : ''}, ${district}`
                  : `Grounded Local Context: ${village}${mandal ? `, ${mandal} Mandal` : ''}, ${district}`}
            </h2>
            <span className="text-xs text-gray-500 font-mono-num">
              {isTe ? 'తేదీ: ' : 'Retrieved: '}
              {groundedBrief.retrievedAt}
            </span>
          </div>
          {groundedBrief.groundingNotice && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
              <span>{groundedBrief.groundingNotice}</span>
            </div>
          )}
          <div className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
            {groundedBrief.brief}
          </div>
          {groundedBrief.sources.length > 0 && (
            <div className="pt-3 border-t border-[#E2E8E5]">
              <p className="text-xs font-semibold text-gray-700 mb-2">
                {isTe ? 'ధృవీకరించిన వెబ్ ఆధారాలు:' : 'Verified Web Sources:'}
              </p>
              <ul className="space-y-1 text-xs">
                {groundedBrief.sources.map((src, i) => (
                  <li key={i}>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#14532D] hover:underline inline-flex items-center gap-1"
                    >
                      <span>{src.title || src.url}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Verified Regional Baselines */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-[#111827]">
          {isTe
            ? `ధృవీకరించిన జిల్లా & వ్యాపార సమాచారం (${filteredRefs.length || references.length})`
            : `Verified District & Sector Reference Baselines (${filteredRefs.length || references.length})`}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(filteredRefs.length > 0 ? filteredRefs : references).map((rawRef) => {
            const ref = localizeMarketRef(rawRef, language);
            return (
            <div key={ref.id} className="bg-white border border-[#E2E8E5] rounded-xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-[#14532D] font-semibold flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>
                      {ref.district} · {ref.category}
                    </span>
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5 font-mono-num">
                    {isTe ? 'చివరి అప్‌డేట్: ' : 'Last updated: '}
                    {ref.lastUpdated}
                  </p>
                </div>
                <a
                  href={ref.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-[#14532D] font-semibold hover:underline inline-flex items-center gap-1 shrink-0"
                >
                  <span>{isTe ? 'మూలం' : 'Source'}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="space-y-2 text-xs text-gray-700 leading-relaxed">
                <p>
                  <strong className="text-[#111827]">
                    {isTe ? 'డిమాండ్ వివరాలు:' : 'Demand Context:'}
                  </strong>{' '}
                  {ref.demandOverview}
                </p>
                <p>
                  <strong className="text-[#111827]">
                    {isTe ? 'పోటీదారుల వివరాలు:' : 'Competitor Overview:'}
                  </strong>{' '}
                  {ref.competitionContext}
                </p>
                <p>
                  <strong className="text-[#111827]">
                    {isTe ? 'అవకాశాలు:' : 'Opportunities:'}
                  </strong>{' '}
                  {ref.opportunityNotes}
                </p>
              </div>
              <p className="text-[11px] text-gray-500 pt-2 border-t border-[#E2E8E5]">
                {isTe ? 'సమాచార మూలం: ' : 'Reference Source: '}
                {ref.sourceName}
              </p>
            </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface SchemesPageProps {
  language: LanguageCode;
  schemes: GovernmentScheme[];
}

function classifySchemeMeta(s: GovernmentScheme): {
  categories: string[];
  businessType: string;
  maxAmountNum: number;
} {
  const hay = `${s.name} ${s.benefitSummary} ${s.eligibility}`.toLowerCase();
  const categories: string[] = [];
  if (hay.includes('artisan') || hay.includes('craft') || hay.includes('tailor') || hay.includes('handloom') || hay.includes('vishwakarma')) {
    categories.push('Artisan / Handicrafts');
  }
  if (hay.includes('manufactur') || hay.includes('pmegp') || hay.includes('unit')) {
    categories.push('Manufacturing');
  }
  if (hay.includes('micro') || hay.includes('mudra') || hay.includes('shop') || hay.includes('retail') || hay.includes('service')) {
    categories.push('Retail / Services');
  }
  if (hay.includes('agri') || hay.includes('dairy') || hay.includes('food')) {
    categories.push('Agri / Food');
  }
  if (categories.length === 0) categories.push('General Micro-Enterprise');

  const isStartup = hay.includes('new') || hay.includes('start') || hay.includes('greenfield') || hay.includes('setup');
  const businessType = isStartup ? 'New Startup' : 'Existing & New';

  let maxAmountNum = 1000000;
  if (hay.includes('50 lakh') || hay.includes('50,00,000') || hay.includes('5 crore')) {
    maxAmountNum = 5000000;
  } else if (hay.includes('20 lakh') || hay.includes('10 lakh')) {
    maxAmountNum = 1000000;
  } else if (hay.includes('3 lakh')) {
    maxAmountNum = 300000;
  } else if (hay.includes('50,000') || hay.includes('1 lakh')) {
    maxAmountNum = 100000;
  }

  return { categories, businessType, maxAmountNum };
}

export function SchemesPage({ language, schemes }: SchemesPageProps) {
  const isTe = language === 'te';
  const [scopeFilter, setScopeFilter] = useState<'all' | 'Central' | 'Andhra Pradesh'>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [businessTypeFilter, setBusinessTypeFilter] = useState<'all' | 'New Startup' | 'Existing & New'>('all');
  const [investmentFilter, setInvestmentFilter] = useState<'all' | 'under_3l' | 'under_10l' | 'above_10l'>('all');
  const [search, setSearch] = useState('');
  const [compareCodes, setCompareCodes] = useState<string[]>(['PM_MUDRA', 'PMEGP']);

  // Eligibility checker state
  const [eligStage, setEligStage] = useState<'start' | 'running' | 'loss'>('start');
  const [eligCategory, setEligCategory] = useState('Grocery & Kirana');
  const [eligFunding, setEligFunding] = useState('100000');
  const [eligState, setEligState] = useState('Andhra Pradesh');
  const [eligArtisan, setEligArtisan] = useState(false);
  const [eligWomanScSt, setEligWomanScSt] = useState(false);
  const [eligRural, setEligRural] = useState(true);
  const [eligLoading, setEligLoading] = useState(false);
  const [eligError, setEligError] = useState<string | null>(null);
  const [eligMatches, setEligMatches] = useState<
    Array<{
      scheme: GovernmentScheme;
      matchLevel: 'strong' | 'possible' | 'verify';
      reasons: string[];
      reasonsTe: string[];
    }>
  >([]);

  const runEligibilityCheck = async () => {
    setEligLoading(true);
    setEligError(null);
    try {
      const res = await fetch('/api/schemes/eligibility', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stage: eligStage,
          category: eligCategory,
          state: eligState,
          fundingNeededInr: Number(eligFunding) || 0,
          isArtisan: eligArtisan,
          isWomanOrScSt: eligWomanScSt,
          isRural: eligRural,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(
          data.error ||
            (isTe ? 'అర్హత పరిశీలన చేయలేకపోయాము.' : 'Could not check eligibility.'),
        );
      setEligMatches(data.matches ?? []);
    } catch (err) {
      setEligError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'అర్హత పరిశీలనలో సమస్య వచ్చింది.'
            : 'Eligibility check failed.',
      );
    } finally {
      setEligLoading(false);
    }
  };

  const filtered = schemes.filter((s) => {
    if (scopeFilter !== 'all' && s.scope !== scopeFilter) return false;
    const meta = classifySchemeMeta(s);
    if (categoryFilter !== 'all' && !meta.categories.includes(categoryFilter)) return false;
    if (businessTypeFilter !== 'all' && meta.businessType !== businessTypeFilter) return false;
    if (investmentFilter === 'under_3l' && meta.maxAmountNum > 300000) return false;
    if (investmentFilter === 'under_10l' && meta.maxAmountNum > 1000000) return false;
    if (investmentFilter === 'above_10l' && meta.maxAmountNum < 1000000) return false;
    if (
      search &&
      !s.name.toLowerCase().includes(search.toLowerCase()) &&
      !s.nameTe.toLowerCase().includes(search.toLowerCase()) &&
      !s.benefitSummary.toLowerCase().includes(search.toLowerCase()) &&
      !s.eligibility.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const toggleCompare = (code: string) => {
    setCompareCodes((prev) =>
      prev.includes(code)
        ? prev.filter((c) => c !== code)
        : prev.length >= 3
          ? [...prev.slice(1), code]
          : [...prev, code],
    );
  };

  const comparedSchemes = schemes.filter((s) => compareCodes.includes(s.code));

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-3">
        <h1 className="font-display text-2xl font-bold text-[#111827]">
          {isTe ? 'ప్రభుత్వ పథకాల సహాయకుడు' : 'Government Schemes Finder'}
        </h1>
        <p className="text-sm text-gray-600">
          {isTe
            ? 'కేంద్ర మరియు ఆంధ్రప్రదేశ్ ప్రభుత్వ పథకాలను సులభంగా వెతకండి. మీ వ్యాపార రకం మరియు అవసరమైన పెట్టుబడి బట్టి సరిపోయే పథకాలు చూడండి.'
            : 'Verified central and Andhra Pradesh micro-enterprise support schemes with official portals. Filter by category, location scope, investment need, and business stage.'}
        </p>
        <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
          <span>
            {language === 'te'
              ? 'ముఖ్య గమనిక: తుది అర్హత, సబ్సిడీ విడుదల మరియు రుణ మంజూరును సంబంధిత ప్రభుత్వ శాఖలు మరియు బ్యాంకులు మాత్రమే నిర్ణయిస్తాయి.'
              : 'Important Notice: Final eligibility, subsidy release, and sanction approval are determined strictly by the concerned government authorities and lending banks.'}
          </span>
        </div>
      </div>

      {/* Scheme Eligibility Checker */}
      <div className="bg-white border border-[#BBF7D0] rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[#111827]">
            {language === 'te'
              ? 'పథకాల అర్హత పరిశీలన (Eligibility Checker)'
              : 'Government Scheme Eligibility Checker'}
          </h2>
          <p className="text-xs text-gray-600 mt-0.5">
            {language === 'te'
              ? 'మీ వ్యాపార వివరాలను నమోదు చేసి, ధృవీకరించబడిన పథకాలలో ఏవి సరిపోతాయో తెలుసుకోండి.'
              : 'Enter your basic business details to check which verified schemes may fit your situation (guidance only).'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-gray-600 mb-1">
              {language === 'te' ? 'వ్యాపార దశ' : 'Business Stage'}
            </label>
            <select
              value={eligStage}
              onChange={(e) => setEligStage(e.target.value as 'start' | 'running' | 'loss')}
              className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs bg-white"
            >
              <option value="start">{language === 'te' ? 'కొత్త వ్యాపారం' : 'Starting New'}</option>
              <option value="running">{language === 'te' ? 'నడుస్తున్న వ్యాపారం' : 'Running Business'}</option>
              <option value="loss">{language === 'te' ? 'నష్ట నివారణ' : 'Facing Losses'}</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-gray-600 mb-1">
              {language === 'te' ? 'వ్యాపార వర్గం' : 'Business Category'}
            </label>
            <input
              type="text"
              value={eligCategory}
              onChange={(e) => setEligCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-gray-600 mb-1">
              {language === 'te' ? 'అవసరమైన రుణం / పెట్టుబడి (₹)' : 'Funding Needed (₹)'}
            </label>
            <input
              type="number"
              min={0}
              value={eligFunding}
              onChange={(e) => setEligFunding(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs font-mono-num"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-gray-600 mb-1">
              {language === 'te' ? 'రాష్ట్రం' : 'State'}
            </label>
            <input
              type="text"
              value={eligState}
              onChange={(e) => setEligState(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-xs text-gray-700">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={eligRural}
                onChange={(e) => setEligRural(e.target.checked)}
                className="accent-[#14532D]"
              />
              <span>{language === 'te' ? 'గ్రామీణ ప్రాంతం' : 'Rural area'}</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={eligArtisan}
                onChange={(e) => setEligArtisan(e.target.checked)}
                className="accent-[#14532D]"
              />
              <span>{language === 'te' ? 'సాంప్రదాయ కళాకారుడు / టైలర్' : 'Artisan / Tailor trade'}</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={eligWomanScSt}
                onChange={(e) => setEligWomanScSt(e.target.checked)}
                className="accent-[#14532D]"
              />
              <span>{language === 'te' ? 'మహిళ / SC / ST వ్యవస్థాపకులు' : 'Woman / SC / ST entrepreneur'}</span>
            </label>
          </div>
          <button
            type="button"
            disabled={eligLoading}
            onClick={() => void runEligibilityCheck()}
            className="px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            {eligLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{language === 'te' ? 'సరిపోయే పథకాలు చూపండి' : 'Check Matching Schemes'}</span>
          </button>
        </div>

        {eligError && (
          <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {eligError}
          </div>
        )}

        {eligMatches.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-[#E2E8E5]">
            {eligMatches.slice(0, 3).map((m) => (
              <div
                key={m.scheme.code}
                className="p-3.5 rounded-lg bg-[#F6F8F7] border border-[#E2E8E5] space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-[#111827]">
                    {language === 'te' ? m.scheme.nameTe : m.scheme.name}
                  </p>
                  <span
                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                      m.matchLevel === 'strong'
                        ? 'bg-[#DCFCE7] text-[#14532D]'
                        : m.matchLevel === 'possible'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-gray-200 text-gray-700'
                    }`}
                  >
                    {m.matchLevel === 'strong'
                      ? language === 'te'
                        ? 'మంచి మ్యాచ్'
                        : 'Strong fit'
                      : m.matchLevel === 'possible'
                        ? language === 'te'
                          ? 'పరిశీలించండి'
                          : 'Possible fit'
                        : language === 'te'
                          ? 'ధృవీకరించండి'
                          : 'Verify'}
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-[#166534]">{m.scheme.maxSupportAmount}</p>
                <ul className="list-disc pl-3.5 text-[11px] text-gray-700 space-y-0.5">
                  {(language === 'te' ? m.reasonsTe : m.reasons).map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Multi-Facet Filter Bar */}
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-gray-600 mb-1">
            {isTe ? 'ప్రాంతం / పరిధి' : 'Location / Scope'}
          </label>
          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value as 'all' | 'Central' | 'Andhra Pradesh')}
            className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs bg-white"
          >
            <option value="all">{isTe ? 'అన్నీ (భారతదేశం & AP)' : 'All India & AP'}</option>
            <option value="Central">{isTe ? 'కేంద్ర ప్రభుత్వ పథకాలు' : 'Central Schemes'}</option>
            <option value="Andhra Pradesh">{isTe ? 'ఆంధ్రప్రదేశ్' : 'Andhra Pradesh'}</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-gray-600 mb-1">
            {isTe ? 'వ్యాపార రకం' : 'Business Category'}
          </label>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs bg-white"
          >
            <option value="all">{isTe ? 'అన్ని రకాలు' : 'All Categories'}</option>
            <option value="Retail / Services">{isTe ? 'చిల్లర షాపు / సేవలు' : 'Retail / Services'}</option>
            <option value="Artisan / Handicrafts">{isTe ? 'కళాకారులు / హస్తకళలు' : 'Artisan / Handicrafts'}</option>
            <option value="Manufacturing">{isTe ? 'తయారీ రంగం' : 'Manufacturing'}</option>
            <option value="Agri / Food">{isTe ? 'వ్యవసాయం / ఆహారం' : 'Agri / Food'}</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-gray-600 mb-1">
            {isTe ? 'వ్యాపార దశ' : 'Business Type'}
          </label>
          <select
            value={businessTypeFilter}
            onChange={(e) =>
              setBusinessTypeFilter(e.target.value as 'all' | 'New Startup' | 'Existing & New')
            }
            className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs bg-white"
          >
            <option value="all">{isTe ? 'కొత్త & పాత వ్యాపారాలు' : 'New & Existing'}</option>
            <option value="New Startup">{isTe ? 'కొత్త వ్యాపారాలు' : 'New Startup Focus'}</option>
            <option value="Existing & New">{isTe ? 'నడుస్తున్న / విస్తరణ' : 'Existing / Expansion'}</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-gray-600 mb-1">
            {isTe ? 'అవసరమైన పెట్టుబడి' : 'Investment Requirement'}
          </label>
          <select
            value={investmentFilter}
            onChange={(e) =>
              setInvestmentFilter(
                e.target.value as 'all' | 'under_3l' | 'under_10l' | 'above_10l',
              )
            }
            className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs bg-white"
          >
            <option value="all">{isTe ? 'ఏదైనా మొత్తం' : 'Any Support Size'}</option>
            <option value="under_3l">{isTe ? '₹3 లక్షల లోపు' : 'Up to ₹3 Lakh'}</option>
            <option value="under_10l">{isTe ? '₹10 లక్షల లోపు' : 'Up to ₹10 Lakh'}</option>
            <option value="above_10l">{isTe ? '₹10 లక్షలకు పైగా' : '₹10 Lakh+ Capital'}</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-gray-600 mb-1">
            {isTe ? 'వెతకండి' : 'Search'}
          </label>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isTe ? 'ముద్ర, PMEGP, సబ్సిడీ...' : 'Mudra, PMEGP, subsidy...'}
            className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs"
          />
        </div>
      </div>

      {/* Scheme Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-[#111827]">
            {isTe ? 'సరిపోయే పథకాలు కనిపించలేదు' : 'No matching schemes found'}
          </p>
          <p className="text-xs text-gray-500">
            {isTe
              ? 'అన్ని పథకాలు చూడటానికి పైన ఉన్న ఫిల్టర్లను మార్చండి.'
              : 'Try resetting one of the filters above to see all verified schemes.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setScopeFilter('all');
              setCategoryFilter('all');
              setBusinessTypeFilter('all');
              setInvestmentFilter('all');
              setSearch('');
            }}
            className="mt-2 px-4 py-2 rounded-lg bg-[#14532D] text-white text-xs font-semibold"
          >
            {isTe ? 'ఫిల్టర్లు తొలగించండి' : 'Reset Filters'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filtered.map((rawScheme) => {
            const scheme = localizeScheme(rawScheme, language);
            const docs = JSON.parse(scheme.documents) as string[];
            const steps = JSON.parse(scheme.applicationSteps) as string[];
            const isCompared = compareCodes.includes(scheme.code);

            return (
              <div
                key={scheme.id}
                className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-gray-500">
                      {scheme.scope} · {scheme.authority}
                    </p>
                    <h2 className="text-lg font-bold text-[#111827] mt-1">
                      {isTe ? scheme.nameTe : scheme.name}
                    </h2>
                    <p className="text-xs font-semibold text-[#166534] mt-1">
                      {isTe ? 'సహాయం: ' : 'Support: '}
                      {scheme.maxSupportAmount}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleCompare(scheme.code)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 ${
                      isCompared
                        ? 'bg-[#14532D] text-white border-[#14532D]'
                        : 'border-gray-300 text-gray-700 hover:bg-[#F0FDF4]'
                    }`}
                  >
                    {isCompared
                      ? isTe
                        ? 'పోలికలో ఉంది'
                        : 'In Comparison'
                      : isTe
                        ? 'పోల్చండి'
                        : 'Compare'}
                  </button>
                </div>

                <p className="text-sm text-gray-700 leading-relaxed">{scheme.benefitSummary}</p>

                <div className="text-xs text-gray-700 space-y-2 pt-2 border-t border-[#E2E8E5]">
                  <p>
                    <strong className="text-[#111827]">
                      {isTe ? 'అర్హత: ' : 'Eligibility: '}
                    </strong>
                    {scheme.eligibility}
                  </p>
                  <div>
                    <strong className="text-[#111827]">
                      {isTe ? 'అవసరమైన పత్రాలు:' : 'Required Documents:'}
                    </strong>
                    <ul className="list-disc pl-4 mt-1 space-y-0.5 text-gray-600">
                      {docs.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <strong className="text-[#111827]">
                      {isTe ? 'దరఖాస్తు విధానం:' : 'Application Process:'}
                    </strong>
                    <ol className="list-decimal pl-4 mt-1 space-y-0.5 text-gray-600">
                      {steps.map((st, i) => (
                        <li key={i}>{st}</li>
                      ))}
                    </ol>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E2E8E5] flex items-center justify-between text-xs">
                  <span className="text-gray-500 font-mono-num">
                    {isTe ? 'తనిఖీ తేదీ: ' : 'Verified: '}
                    {scheme.lastVerified}
                  </span>
                  <a
                    href={scheme.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#14532D] font-semibold hover:underline inline-flex items-center gap-1"
                  >
                    <span>{isTe ? 'అధికారిక వెబ్‌సైట్' : 'Official Portal'}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Scheme Comparison Table */}
      {comparedSchemes.length > 0 && (
        <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 overflow-x-auto">
          <h2 className="text-base font-semibold text-[#111827] mb-4">
            {isTe
              ? `పథకాల పోలిక (${comparedSchemes.length}/3 ఎంచుకున్నారు)`
              : `Side-by-Side Scheme Comparison (${comparedSchemes.length}/3 selected)`}
          </h2>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2E8E5] text-gray-500">
                <th className="py-2 pr-4 font-medium">{isTe ? 'వివరం' : 'Attribute'}</th>
                {comparedSchemes.map((rawS) => {
                  const s = localizeScheme(rawS, language);
                  return (
                  <th key={s.code} className="py-2 px-3 font-semibold text-[#111827]">
                    {isTe ? s.nameTe : s.name}
                  </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8E5]">
              <tr>
                <td className="py-2.5 pr-4 font-medium text-gray-700">
                  {isTe ? 'నిర్వహణ సంస్థ' : 'Authority'}
                </td>
                {comparedSchemes.map((rawS) => {
                  const s = localizeScheme(rawS, language);
                  return (
                  <td key={s.code} className="py-2.5 px-3 text-gray-600">
                    {s.authority}
                  </td>
                  );
                })}
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-medium text-gray-700">
                  {isTe ? 'సహాయ పరిమితి' : 'Support Limit'}
                </td>
                {comparedSchemes.map((rawS) => {
                  const s = localizeScheme(rawS, language);
                  return (
                  <td key={s.code} className="py-2.5 px-3 font-semibold text-[#166534]">
                    {s.maxSupportAmount}
                  </td>
                  );
                })}
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-medium text-gray-700">
                  {isTe ? 'అర్హత' : 'Eligibility'}
                </td>
                {comparedSchemes.map((rawS) => {
                  const s = localizeScheme(rawS, language);
                  return (
                  <td key={s.code} className="py-2.5 px-3 text-gray-600">
                    {s.eligibility}
                  </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface LoansPageProps {
  language: LanguageCode;
  loans: LoanProduct[];
}

export function LoanGuidancePage({ language, loans }: LoansPageProps) {
  const isTe = language === 'te';
  const [principal, setPrincipal] = useState(100000);
  const [annualRate, setAnnualRate] = useState(10);
  const [months, setMonths] = useState(24);

  const emiStats = useMemo(() => {
    const p = Math.max(1000, principal);
    const n = Math.max(1, months);
    const r = Math.max(0, annualRate) / 12 / 100;
    const emi = r === 0 ? p / n : (p * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    const totalPayable = emi * n;
    const totalInterest = totalPayable - p;
    return {
      emi: Math.round(emi),
      totalPayable: Math.round(totalPayable),
      totalInterest: Math.round(totalInterest),
    };
  }, [principal, annualRate, months]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-3">
        <h1 className="font-display text-2xl font-bold text-[#111827]">
          {isTe ? 'రుణ మార్గదర్శనం & వడ్డీ లెక్కలు' : 'Loan Guidance & Repayment Assistant'}
        </h1>
        <p className="text-sm text-gray-600">
          {isTe
            ? 'బ్యాంకుకు వెళ్ళే ముందే అందుబాటులో ఉన్న రుణ రకాలు, అవసరమైన పత్రాలు మరియు నెలవారీ వాయిదా (EMI) వివరాలు తెలుసుకోండి.'
            : 'Understand formal bank loan options, document checklists, and illustrative monthly EMI repayment examples before visiting your bank branch.'}
        </p>
        <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
          <span>
            {isTe
              ? 'గమనిక: ఇది కేవలం అవగాహన కోసం ఇచ్చే అంచనా లెక్క మాత్రమే. రుణ మంజూరు మరియు అసలు వడ్డీ రేటును బ్యాంకు మాత్రమే నిర్ణయిస్తుంది.'
              : 'Disclaimer: This tool provides educational credit guidance and illustrative interest math only. Banks make independent credit decisions.'}
          </span>
        </div>
      </div>

      {/* Interactive Interest & Repayment Calculator */}
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <Calculator className="w-5 h-5 text-[#14532D]" />
          <h2 className="text-base font-semibold text-[#111827]">
            {isTe
              ? 'రుణ వాయిదా (EMI) & వడ్డీ అంచనా'
              : 'Illustrative Loan Repayment & Interest Calculator'}
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                {isTe ? 'రుణం మొత్తం (₹)' : 'Loan Amount (₹)'}
              </label>
              <input
                type="number"
                min={5000}
                step={5000}
                value={principal}
                onChange={(e) => setPrincipal(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                {isTe ? 'సంవత్సరపు వడ్డీ (%)' : 'Interest Rate (% p.a.)'}
              </label>
              <input
                type="number"
                min={1}
                max={36}
                step={0.5}
                value={annualRate}
                onChange={(e) => setAnnualRate(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                {isTe ? 'సమయం (నెలలు)' : 'Tenure (Months)'}
              </label>
              <input
                type="number"
                min={6}
                max={84}
                step={6}
                value={months}
                onChange={(e) => setMonths(Number(e.target.value) || 12)}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm font-mono-num"
              />
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-3 gap-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl p-4">
            <div>
              <span className="text-[11px] text-gray-600 block">
                {isTe ? 'నెలవారీ వాయిదా' : 'Monthly EMI'}
              </span>
              <span className="font-mono-num text-base font-bold text-[#14532D]">
                {formatINR(emiStats.emi)}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-gray-600 block">
                {isTe ? 'మొత్తం వడ్డీ' : 'Total Interest'}
              </span>
              <span className="font-mono-num text-base font-bold text-[#111827]">
                {formatINR(emiStats.totalInterest)}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-gray-600 block">
                {isTe ? 'కట్టాల్సిన మొత్తం' : 'Total Repaid'}
              </span>
              <span className="font-mono-num text-base font-bold text-[#111827]">
                {formatINR(emiStats.totalPayable)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Loan Catalog */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {loans.map((rawLoan) => {
          const loan = localizeLoan(rawLoan, language);
          const docs = JSON.parse(loan.documents) as string[];
          return (
            <div key={loan.id} className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-3">
              <div>
                <p className="text-xs text-gray-500">{loan.lenderType}</p>
                <h3 className="text-lg font-bold text-[#111827] mt-1">
                  {isTe ? loan.nameTe : loan.name}
                </h3>
              </div>

              <div className="grid grid-cols-3 gap-3 py-3 border-y border-[#E2E8E5] text-xs">
                <div>
                  <span className="text-gray-500 block">
                    {isTe ? 'రుణ పరిమితి' : 'Amount Range'}
                  </span>
                  <span className="font-mono-num font-semibold text-[#111827]">
                    {loan.typicalAmountRange}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500 block">
                    {isTe ? 'అంచనా వడ్డీ' : 'Indicative Rate'}
                  </span>
                  <span className="font-semibold text-[#111827]">
                    {loan.indicativeInterestRate}
                  </span>
                </div>
                <div>
                  <span className="text-gray-500 block">
                    {isTe ? 'కాలపరిమితి' : 'Tenure'}
                  </span>
                  <span className="font-mono-num font-semibold text-[#111827]">
                    {loan.tenureRange}
                  </span>
                </div>
              </div>

              <p className="text-xs text-gray-700 leading-relaxed">
                <strong className="text-[#111827]">
                  {isTe ? 'అర్హత & ఉపయోగం: ' : 'Eligibility & Use: '}
                </strong>
                {loan.eligibilityGuidance}
              </p>
              <p className="text-xs text-gray-700 leading-relaxed">
                <strong className="text-[#111827]">
                  {isTe ? 'హామీ వివరాలు: ' : 'Collateral Note: '}
                </strong>
                {loan.collateralNote}
              </p>

              <div className="text-xs text-gray-600">
                <strong className="text-[#111827]">
                  {isTe ? 'కావాల్సిన పత్రాలు:' : 'Checklist Documents:'}
                </strong>
                <ul className="list-disc pl-4 mt-1 space-y-0.5">
                  {docs.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </div>

              <div className="pt-2 flex items-center justify-between text-xs">
                <span className="text-gray-500 font-mono-num">
                  {isTe ? 'తనిఖీ తేదీ: ' : 'Verified: '}
                  {loan.lastVerified}
                </span>
                <a
                  href={loan.officialReferenceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#14532D] font-semibold hover:underline inline-flex items-center gap-1"
                >
                  <span>{isTe ? 'అధికారిక గైడ్' : 'Official Guide'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
