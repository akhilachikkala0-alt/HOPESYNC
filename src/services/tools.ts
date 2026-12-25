import type { BusinessProfile, BusinessStage, FinancialSummary, GovernmentScheme } from '../types/app.ts';

/* =========================================================================
 * Deterministic Business Future Predictor
 * All arithmetic runs on the backend — never delegated to AI estimation.
 * ========================================================================= */
export interface FuturePredictorInput {
  initialInvestment: number;
  expectedMonthlyRevenue: number;
  monthlyExpenses: number;
  fixedCostSharePct?: number;
  businessCategory: string;
  location: string;
  customerDemand: 'low' | 'medium' | 'high';
}

export interface ScenarioRow {
  key: 'conservative' | 'base' | 'growth';
  label: string;
  labelTe: string;
  monthlyRevenue: number;
  monthlyExpenses: number;
  monthlyNetProfit: number;
  profitMarginPct: number;
  annualNetProfit: number;
  paybackMonths: number | null;
}

export interface FuturePredictorResult {
  assumptions: {
    initialInvestment: number;
    expectedMonthlyRevenue: number;
    monthlyExpenses: number;
    estimatedFixedCosts: number;
    estimatedVariableCosts: number;
    variableCostRatioPct: number;
    customerDemand: 'low' | 'medium' | 'high';
    businessCategory: string;
    location: string;
  };
  estimatedMonthlyProfit: number;
  profitMarginPct: number;
  annualizedNetProfit: number;
  breakEvenMonthlyRevenue: number | null;
  paybackMonths: number | null;
  riskLevel: 'low' | 'moderate' | 'high';
  riskIndicators: string[];
  riskIndicatorsTe: string[];
  scenarios: ScenarioRow[];
  disclaimer: string;
  disclaimerTe: string;
}

export function calculateFutureProjection(input: FuturePredictorInput): FuturePredictorResult {
  const initialInvestment = Math.max(0, Math.round(Number(input.initialInvestment) || 0));
  const expectedMonthlyRevenue = Math.max(0, Math.round(Number(input.expectedMonthlyRevenue) || 0));
  const monthlyExpenses = Math.max(0, Math.round(Number(input.monthlyExpenses) || 0));
  const fixedShare = Math.min(95, Math.max(5, Number(input.fixedCostSharePct) || 40)) / 100;

  const estimatedFixedCosts = Math.round(monthlyExpenses * fixedShare);
  const estimatedVariableCosts = Math.max(0, monthlyExpenses - estimatedFixedCosts);
  const variableRatio =
    expectedMonthlyRevenue > 0 ? Math.min(0.98, estimatedVariableCosts / expectedMonthlyRevenue) : 0.6;
  const contributionMarginRatio = Math.max(0.02, 1 - variableRatio);

  const estimatedMonthlyProfit = expectedMonthlyRevenue - monthlyExpenses;
  const profitMarginPct =
    expectedMonthlyRevenue > 0
      ? Number(((estimatedMonthlyProfit / expectedMonthlyRevenue) * 100).toFixed(1))
      : 0;
  const annualizedNetProfit = estimatedMonthlyProfit * 12;

  const breakEvenMonthlyRevenue =
    expectedMonthlyRevenue > 0 && estimatedVariableCosts < expectedMonthlyRevenue
      ? Math.round(estimatedFixedCosts / contributionMarginRatio)
      : null;

  const paybackMonths =
    estimatedMonthlyProfit > 0 && initialInvestment > 0
      ? Number((initialInvestment / estimatedMonthlyProfit).toFixed(1))
      : null;

  const buildScenario = (
    key: ScenarioRow['key'],
    label: string,
    labelTe: string,
    revMultiplier: number,
  ): ScenarioRow => {
    const rev = Math.round(expectedMonthlyRevenue * revMultiplier);
    const variableForRev = Math.round(estimatedVariableCosts * revMultiplier);
    const totalExp = estimatedFixedCosts + variableForRev;
    const profit = rev - totalExp;
    const margin = rev > 0 ? Number(((profit / rev) * 100).toFixed(1)) : 0;
    const pb = profit > 0 && initialInvestment > 0 ? Number((initialInvestment / profit).toFixed(1)) : null;
    return {
      key,
      label,
      labelTe,
      monthlyRevenue: rev,
      monthlyExpenses: totalExp,
      monthlyNetProfit: profit,
      profitMarginPct: margin,
      annualNetProfit: profit * 12,
      paybackMonths: pb,
    };
  };

  const scenarios: ScenarioRow[] = [
    buildScenario('conservative', 'Conservative (-20% sales)', 'జాగ్రత్త దృష్టాంతం (-20% అమ్మకాలు)', 0.8),
    buildScenario('base', 'Expected Base Case', 'ఆశించిన సాధారణ దృష్టాంతం', 1.0),
    buildScenario('growth', 'Growth (+20% sales)', 'వృద్ధి దృష్టాంతం (+20% అమ్మకాలు)', 1.2),
  ];

  const riskIndicators: string[] = [];
  const riskIndicatorsTe: string[] = [];
  let riskScore = 0;

  if (estimatedMonthlyProfit <= 0) {
    riskScore += 3;
    riskIndicators.push('Expected monthly expenses equal or exceed expected revenue.');
    riskIndicatorsTe.push('అంచనా నెలవారీ ఖర్చులు ఆదాయానికి సమానంగా లేదా ఎక్కువగా ఉన్నాయి.');
  } else if (profitMarginPct < 12) {
    riskScore += 2;
    riskIndicators.push(`Thin profit margin (${profitMarginPct}%) leaves limited room for slow months.`);
    riskIndicatorsTe.push(`తక్కువ లాభాల మార్జిన్ (${profitMarginPct}%) మందగమన నెలల్లో ఒత్తిడిని కలిగిస్తుంది.`);
  }

  if (scenarios[0].monthlyNetProfit < 0) {
    riskScore += 1;
    riskIndicators.push('A 20% drop in sales pushes the business into a monthly loss.');
    riskIndicatorsTe.push('అమ్మకాలు 20% తగ్గితే వ్యాపారం నెలవారీ నష్టంలోకి వెళ్లే అవకాశం ఉంది.');
  }

  if (paybackMonths === null || paybackMonths > 24) {
    riskScore += 2;
    riskIndicators.push(
      paybackMonths === null
        ? 'No payback period can be calculated until monthly profit is positive.'
        : `Estimated investment payback is long (${paybackMonths} months).`,
    );
    riskIndicatorsTe.push(
      paybackMonths === null
        ? 'నెలవారీ లాభం సానుకూలంగా వచ్చే వరకు పెట్టుబడి తిరిగి వచ్చే కాలాన్ని లెక్కించలేము.'
        : `పెట్టుబడి తిరిగి రావడానికి ఎక్కువ సమయం (${paybackMonths} నెలలు) పట్టవచ్చు.`,
    );
  }

  if (input.customerDemand === 'low') {
    riskScore += 1;
    riskIndicators.push('Low local customer demand increases working capital risk.');
    riskIndicatorsTe.push('తక్కువ స్థానిక కస్టమర్ డిమాండ్ వర్కింగ్ క్యాపిటల్ రిస్క్‌ను పెంచుతుంది.');
  }

  if (riskIndicators.length === 0) {
    riskIndicators.push('Balanced margin and positive conservative scenario based on your entered estimates.');
    riskIndicatorsTe.push('మీరు నమోదు చేసిన అంచనాల ప్రకారం సమతుల్య మార్జిన్ మరియు స్థిరమైన అంచనా ఉంది.');
  }

  const riskLevel: 'low' | 'moderate' | 'high' =
    riskScore >= 4 ? 'high' : riskScore >= 2 ? 'moderate' : 'low';

  return {
    assumptions: {
      initialInvestment,
      expectedMonthlyRevenue,
      monthlyExpenses,
      estimatedFixedCosts,
      estimatedVariableCosts,
      variableCostRatioPct: Number((variableRatio * 100).toFixed(1)),
      customerDemand: input.customerDemand,
      businessCategory: input.businessCategory,
      location: input.location,
    },
    estimatedMonthlyProfit,
    profitMarginPct,
    annualizedNetProfit,
    breakEvenMonthlyRevenue,
    paybackMonths,
    riskLevel,
    riskIndicators,
    riskIndicatorsTe,
    scenarios,
    disclaimer:
      'All figures are deterministic planning estimates calculated from your inputs — not guaranteed profits or predictions. Validate local demand and supplier prices before committing capital.',
    disclaimerTe:
      'ఈ గణాంకాలు మీరు నమోదు చేసిన వివరాల ఆధారంగా లెక్కించిన ప్రణాళికా అంచనాలు మాత్రమే — హామీ ఇవ్వబడిన లాభాలు కాదు. పెట్టుబడి పెట్టే ముందు స్థానిక డిమాండ్ మరియు ధరలను ధృవీకరించుకోండి.',
  };
}

/* =========================================================================
 * Deterministic What-If Business Simulator
 * ========================================================================= */
export interface WhatIfInput {
  monthlyRevenue: number;
  fixedExpenses: number;
  variableExpenses: number;
  availableCash: number;
  salesChangePct: number;
  rentOrFixedChangeInr: number;
  variableExpenseChangePct: number;
  newProductRevenueInr: number;
  newProductCostInr: number;
}

export interface WhatIfSnapshot {
  monthlyRevenue: number;
  fixedExpenses: number;
  variableExpenses: number;
  totalExpenses: number;
  netProfitOrLoss: number;
  profitMarginPct: number;
  breakEvenRevenue: number | null;
  cashRunwayMonths: number | null;
}

export interface WhatIfResult {
  before: WhatIfSnapshot;
  after: WhatIfSnapshot;
  delta: {
    revenueInr: number;
    expensesInr: number;
    profitInr: number;
    marginPts: number;
  };
  insights: string[];
  insightsTe: string[];
}

function buildSnapshot(
  rev: number,
  fixedExp: number,
  varExp: number,
  cash: number,
): WhatIfSnapshot {
  const totalExp = fixedExp + varExp;
  const profit = rev - totalExp;
  const margin = rev > 0 ? Number(((profit / rev) * 100).toFixed(1)) : 0;
  const varRatio = rev > 0 ? varExp / rev : 1;
  const breakEven = varRatio < 1 ? Math.round(fixedExp / (1 - varRatio)) : null;
  const cashRunwayMonths =
    profit < 0 && cash > 0 ? Number((cash / Math.abs(profit)).toFixed(1)) : null;

  return {
    monthlyRevenue: Math.round(rev),
    fixedExpenses: Math.round(fixedExp),
    variableExpenses: Math.round(varExp),
    totalExpenses: Math.round(totalExp),
    netProfitOrLoss: Math.round(profit),
    profitMarginPct: margin,
    breakEvenRevenue: breakEven,
    cashRunwayMonths,
  };
}

export function calculateWhatIfScenario(input: WhatIfInput): WhatIfResult {
  const baseRev = Math.max(0, Number(input.monthlyRevenue) || 0);
  const baseFixed = Math.max(0, Number(input.fixedExpenses) || 0);
  const baseVar = Math.max(0, Number(input.variableExpenses) || 0);
  const cash = Math.max(0, Number(input.availableCash) || 0);

  const salesPct = Math.min(200, Math.max(-90, Number(input.salesChangePct) || 0));
  const fixedDelta = Number(input.rentOrFixedChangeInr) || 0;
  const varPct = Math.min(200, Math.max(-80, Number(input.variableExpenseChangePct) || 0));
  const newProdRev = Math.max(0, Number(input.newProductRevenueInr) || 0);
  const newProdCost = Math.max(0, Number(input.newProductCostInr) || 0);

  const salesMultiplier = 1 + salesPct / 100;
  const varMultiplier = 1 + varPct / 100;

  const afterRev = Math.max(0, baseRev * salesMultiplier + newProdRev);
  const afterFixed = Math.max(0, baseFixed + fixedDelta);
  const afterVar = Math.max(0, baseVar * salesMultiplier * varMultiplier + newProdCost);

  const before = buildSnapshot(baseRev, baseFixed, baseVar, cash);
  const after = buildSnapshot(afterRev, afterFixed, afterVar, cash);

  const delta = {
    revenueInr: after.monthlyRevenue - before.monthlyRevenue,
    expensesInr: after.totalExpenses - before.totalExpenses,
    profitInr: after.netProfitOrLoss - before.netProfitOrLoss,
    marginPts: Number((after.profitMarginPct - before.profitMarginPct).toFixed(1)),
  };

  const insights: string[] = [];
  const insightsTe: string[] = [];

  if (delta.profitInr > 0) {
    insights.push(
      `This scenario improves monthly net result by ₹${delta.profitInr.toLocaleString('en-IN')}.`,
    );
    insightsTe.push(
      `ఈ మార్పు వల్ల నెలవారీ నికర ఫలితం ₹${delta.profitInr.toLocaleString('en-IN')} మెరుగుపడుతుంది.`,
    );
  } else if (delta.profitInr < 0) {
    insights.push(
      `This scenario reduces monthly net result by ₹${Math.abs(delta.profitInr).toLocaleString('en-IN')}.`,
    );
    insightsTe.push(
      `ఈ మార్పు వల్ల నెలవారీ నికర ఫలితం ₹${Math.abs(delta.profitInr).toLocaleString('en-IN')} తగ్గుతుంది.`,
    );
  } else {
    insights.push('Net monthly profit stays unchanged under these inputs.');
    insightsTe.push('ఈ మార్పుల వల్ల నెలవారీ నికర లాభంలో మార్పు లేదు.');
  }

  if (after.netProfitOrLoss < 0) {
    insights.push(
      after.cashRunwayMonths !== null
        ? `At this loss rate, ₹${Math.round(cash).toLocaleString('en-IN')} in reserve covers about ${after.cashRunwayMonths} months.`
        : 'Add available cash reserve to estimate how many months the business can sustain a loss.',
    );
    insightsTe.push(
      after.cashRunwayMonths !== null
        ? `ఈ నష్ట రేటుతో, మీ వద్ద ఉన్న ₹${Math.round(cash).toLocaleString('en-IN')} నిల్వ సుమారు ${after.cashRunwayMonths} నెలలు సరిపోతుంది.`
        : 'నష్టాన్ని తట్టుకోగల నెలల సంఖ్యను అంచనా వేయడానికి అందుబాటులో ఉన్న నగదు నిల్వను నమోదు చేయండి.',
    );
  }

  if (newProdRev > 0) {
    const newMargin = newProdRev - newProdCost;
    insights.push(
      newMargin >= 0
        ? `The new product/service adds ₹${Math.round(newMargin).toLocaleString('en-IN')} monthly contribution.`
        : `The new product/service loses ₹${Math.round(Math.abs(newMargin)).toLocaleString('en-IN')} per month — review pricing before launching.`,
    );
    insightsTe.push(
      newMargin >= 0
        ? `కొత్త ఉత్పత్తి/సేవ నెలకు ₹${Math.round(newMargin).toLocaleString('en-IN')} అదనపు లాభాన్ని జోడిస్తుంది.`
        : `కొత్త ఉత్పత్తి/సేవ నెలకు ₹${Math.round(Math.abs(newMargin)).toLocaleString('en-IN')} నష్టాన్ని కలిగిస్తుంది — ధరను సమీక్షించండి.`,
    );
  }

  return { before, after, delta, insights, insightsTe };
}

/* =========================================================================
 * Deterministic Business Health Score (from REAL user DB records only)
 * ========================================================================= */
export interface BusinessHealthResult {
  hasFinancialData: boolean;
  score: number | null;
  rating: 'strong' | 'steady' | 'needs_attention' | 'critical' | 'insufficient_data';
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
}

export function calculateBusinessHealthScore(params: {
  profile: {
    businessName?: string | null;
    category?: string | null;
    village?: string | null;
    district?: string | null;
    startingBudget: number;
    goals?: string | null;
  } | null;
  summary: FinancialSummary;
}): BusinessHealthResult {
  const { profile, summary } = params;
  const hasRecords = (summary.recordCount ?? 0) > 0;

  let profileFields = 0;
  if (profile) {
    if (profile.businessName?.trim()) profileFields++;
    if (profile.category?.trim()) profileFields++;
    if (profile.village?.trim() && profile.district?.trim()) profileFields++;
    if (profile.startingBudget > 0) profileFields++;
    if (profile.goals?.trim()) profileFields++;
  }
  const profileScore = Math.round((profileFields / 5) * 15);

  if (!hasRecords) {
    return {
      hasFinancialData: false,
      score: null,
      rating: 'insufficient_data',
      pillars: [
        {
          key: 'profile',
          label: 'Profile Completeness',
          labelTe: 'ప్రొఫైల్ పూర్తి స్థాయి',
          score: profileScore,
          max: 15,
          note: `${profileFields}/5 core profile fields completed.`,
          noteTe: `5 ప్రధాన ప్రొఫైల్ వివరాలలో ${profileFields} పూర్తయ్యాయి.`,
        },
      ],
      recommendations: [
        'Record your sales and expenses in Financial Analysis to unlock a real Business Health Score.',
        profileFields < 5
          ? 'Complete your Business Profile (village, district, category, budget, and goals) for tailored guidance.'
          : 'Your Business Profile is complete — start logging daily transactions next.',
      ],
      recommendationsTe: [
        'నిజమైన వ్యాపార ఆరోగ్య స్కోరును పొందడానికి ఆర్థిక విశ్లేషణలో మీ అమ్మకాలు మరియు ఖర్చులను నమోదు చేయండి.',
        profileFields < 5
          ? 'మెరుగైన సలహాల కోసం మీ వ్యాపార ప్రొఫైల్ (గ్రామం, జిల్లా, వర్గం, బడ్జెట్, లక్ష్యాలు) పూర్తి చేయండి.'
          : 'మీ వ్యాపార ప్రొఫైల్ పూర్తయింది — తదుపరి రోజువారీ లావాదేవీలను నమోదు చేయడం ప్రారంభించండి.',
      ],
    };
  }

  // Profitability (35 pts)
  let profitScore = 0;
  const marginPct = summary.profitMarginPct;
  if (summary.totalIncome > 0 && marginPct !== null) {
    if (marginPct >= 25) profitScore = 35;
    else if (marginPct >= 15) profitScore = 28;
    else if (marginPct >= 5) profitScore = 20;
    else if (marginPct >= 0) profitScore = 12;
    else profitScore = 4;
  }

  // Expense Control (25 pts)
  const expRatio = summary.totalIncome > 0 ? summary.totalExpenses / summary.totalIncome : 1.5;
  let expenseScore = 0;
  if (expRatio <= 0.65) expenseScore = 25;
  else if (expRatio <= 0.8) expenseScore = 20;
  else if (expRatio <= 0.95) expenseScore = 14;
  else if (expRatio <= 1.0) expenseScore = 9;
  else expenseScore = 3;

  // Savings Reserve (15 pts)
  const savingsRate = summary.totalIncome > 0 ? summary.totalSavings / summary.totalIncome : 0;
  let savingsScore = 0;
  if (savingsRate >= 0.15) savingsScore = 15;
  else if (savingsRate >= 0.08) savingsScore = 11;
  else if (summary.totalSavings > 0) savingsScore = 7;
  else savingsScore = 0;

  // Record-Keeping Consistency (10 pts)
  const recordScore = summary.recordCount >= 10 ? 10 : summary.recordCount >= 5 ? 7 : 4;

  const totalScore = profitScore + expenseScore + savingsScore + recordScore + profileScore;
  const rating: BusinessHealthResult['rating'] =
    totalScore >= 80
      ? 'strong'
      : totalScore >= 60
        ? 'steady'
        : totalScore >= 40
          ? 'needs_attention'
          : 'critical';

  const recs: string[] = [];
  const recsTe: string[] = [];
  if (!summary.isProfit) {
    recs.push('Total expenses exceed recorded income — run a Stage 3 Loss Recovery review immediately.');
    recsTe.push('మొత్తం ఖర్చులు ఆదాయాన్ని మించాయి — వెంటనే దశ 3 నష్ట నివారణ సమీక్షను నిర్వహించండి.');
  } else if (marginPct !== null && marginPct < 15) {
    recs.push('Review top expense categories to lift net profit margin toward 15% or higher.');
    recsTe.push('నికర లాభాల మార్జిన్‌ను 15% లేదా అంతకంటే ఎక్కువకు పెంచడానికి ప్రధాన ఖర్చులను సమీక్షించండి.');
  }
  if (summary.totalSavings === 0) {
    recs.push('Set aside even 5–10% of positive cash flow as an emergency business reserve.');
    recsTe.push('అత్యవసర వ్యాపార నిల్వ కోసం కనీసం 5–10% లాభాన్ని పొదుపుగా పక్కన పెట్టండి.');
  }
  if (summary.recordCount < 10) {
    recs.push('Keep logging daily sales and expenses so monthly trends become clearer.');
    recsTe.push('నెలవారీ ధోరణులు స్పష్టంగా కనిపించేలా రోజువారీ అమ్మకాలు మరియు ఖర్చులను నమోదు చేస్తూ ఉండండి.');
  }
  if (recs.length === 0) {
    recs.push('Your recorded financials look healthy — explore What-If Scenarios before expanding.');
    recsTe.push('మీ నమోదిత ఆర్థిక వివరాలు ఆరోగ్యకరంగా ఉన్నాయి — విస్తరణకు ముందు వాట్-ఇఫ్ దృష్టాంతాలను పరీక్షించండి.');
  }

  return {
    hasFinancialData: true,
    score: totalScore,
    rating,
    pillars: [
      {
        key: 'profitability',
        label: 'Profitability',
        labelTe: 'లాభదాయకత',
        score: profitScore,
        max: 35,
        note: `Net margin: ${marginPct === null ? 'N/A (₹0 revenue)' : `${marginPct}%`}`,
        noteTe: `నికర మార్జిన్: ${marginPct === null ? 'లెక్కించలేం (₹0 ఆదాయం)' : `${marginPct}%`}`,
      },
      {
        key: 'expense_control',
        label: 'Expense Control',
        labelTe: 'ఖర్చుల నియంత్రణ',
        score: expenseScore,
        max: 25,
        note: `Expense ratio: ${summary.totalIncome > 0 ? Math.round(expRatio * 100) : 0}% of income`,
        noteTe: `ఖర్చుల నిష్పత్తి: ఆదాయంలో ${summary.totalIncome > 0 ? Math.round(expRatio * 100) : 0}%`,
      },
      {
        key: 'savings',
        label: 'Savings Reserve',
        labelTe: 'పొదుపు నిల్వ',
        score: savingsScore,
        max: 15,
        note: `${summary.totalSavings > 0 ? `₹${Math.round(summary.totalSavings).toLocaleString('en-IN')} saved` : 'No savings logged'}`,
        noteTe: `${summary.totalSavings > 0 ? `₹${Math.round(summary.totalSavings).toLocaleString('en-IN')} పొదుపు` : 'పొదుపు నమోదు కాలేదు'}`,
      },
      {
        key: 'records',
        label: 'Record Discipline',
        labelTe: 'లెక్కల నమోదు క్రమం',
        score: recordScore,
        max: 10,
        note: `${summary.recordCount} ledger entries`,
        noteTe: `${summary.recordCount} లెడ్జర్ నమోదులు`,
      },
      {
        key: 'profile',
        label: 'Profile Completeness',
        labelTe: 'ప్రొఫైల్ పూర్తి స్థాయి',
        score: profileScore,
        max: 15,
        note: `${profileFields}/5 fields filled`,
        noteTe: `${profileFields}/5 వివరాలు పూర్తి`,
      },
    ],
    recommendations: recs,
    recommendationsTe: recsTe,
  };
}

/* =========================================================================
 * Government Scheme Eligibility Checker (Real PostgreSQL scheme rows)
 * Guidance only — never guarantees approval or eligibility.
 * ========================================================================= */
export interface SchemeEligibilityCriteria {
  stage: BusinessStage;
  category: string;
  state: string;
  fundingNeededInr: number;
  isArtisan: boolean;
  isWomanOrScSt: boolean;
  isRural: boolean;
}

export interface SchemeEligibilityMatch {
  scheme: GovernmentScheme;
  matchLevel: 'strong' | 'possible' | 'verify';
  score: number;
  reasons: string[];
  reasonsTe: string[];
}

export function evaluateSchemeEligibility(
  schemes: GovernmentScheme[],
  criteria: SchemeEligibilityCriteria,
): SchemeEligibilityMatch[] {
  const cat = criteria.category.toLowerCase();
  const state = criteria.state.toLowerCase();
  const amount = Math.max(0, Number(criteria.fundingNeededInr) || 0);

  return schemes
    .map((scheme) => {
      const code = scheme.code.toUpperCase();
      const text = `${scheme.name} ${scheme.benefitSummary} ${scheme.eligibility}`.toLowerCase();
      let score = 0;
      const reasons: string[] = [];
      const reasonsTe: string[] = [];

      if (code.includes('PMMY') || code.includes('MUDRA')) {
        if (amount <= 2000000) {
          score += 3;
          reasons.push('Non-corporate micro enterprises seeking up to ₹20 lakh (Tarun Plus) may check PMMY.');
          reasonsTe.push('₹20 లక్షల వరకు (తరుణ్ ప్లస్) రుణం కోరే సూక్ష్మ వ్యాపారులు PMMY పరిశీలించవచ్చు.');
        }
        if (criteria.stage === 'start' || criteria.stage === 'running') {
          score += 1;
          reasons.push('Covers both new startups and working-capital expansion.');
          reasonsTe.push('కొత్త వ్యాపారాలు మరియు విస్తరణ రెండింటికీ వర్తిస్తుంది.');
        }
      } else if (code.includes('PMEGP')) {
        if (criteria.stage === 'start') {
          score += 3;
          reasons.push('Specifically supports setting up new micro-enterprises.');
          reasonsTe.push('కొత్త సూక్ష్మ వ్యాపారాల స్థాపనకు ప్రత్యేకంగా మద్దతు ఇస్తుంది.');
        }
        if (criteria.isRural) {
          score += 2;
          reasons.push('Rural areas receive higher subsidy slabs (verify exact % with KVIC/DIC).');
          reasonsTe.push('గ్రామీణ ప్రాంతాలకు అధిక సబ్సిడీ శ్లాబులు ఉంటాయి (KVIC/DIC వద్ద ధృవీకరించండి).');
        }
        if (cat.includes('mfg') || cat.includes('manufact') || cat.includes('food') || cat.includes('handicraft') || cat.includes('dairy')) {
          score += 1;
        }
      } else if (code.includes('VISHWAKARMA')) {
        if (
          criteria.isArtisan ||
          cat.includes('tailor') ||
          cat.includes('handicraft') ||
          cat.includes('handloom')
        ) {
          score += 4;
          reasons.push('Matches traditional artisan/tailor/handicraft trade eligibility criteria to verify.');
          reasonsTe.push('సాంప్రదాయ కళాకారుల/టైలరింగ్/హస్తకళల అర్హత వివరాలకు సరిపోతుంది.');
        }
      } else if (code.includes('STAND') || text.includes('stand-up')) {
        if (criteria.isWomanOrScSt && amount >= 1000000) {
          score += 4;
          reasons.push('Supports greenfield enterprises led by women or SC/ST entrepreneurs (₹10 lakh–₹1 crore).');
          reasonsTe.push('మహిళలు లేదా SC/ST పారిశ్రామికవేత్తల కొత్త వ్యాపారాలకు (₹10 లక్షలు–₹1 కోటి) వర్తిస్తుంది.');
        } else if (criteria.isWomanOrScSt) {
          score += 1;
          reasons.push('Check minimum loan requirement (₹10 lakh) before applying.');
          reasonsTe.push('దరఖాస్తు చేసే ముందు కనీస రుణ పరిమితిని (₹10 లక్షలు) తనిఖీ చేయండి.');
        }
      } else if (code.includes('CGTMSE')) {
        if (amount >= 100000 && criteria.stage !== 'loss') {
          score += 2;
          reasons.push('Collateral-free credit guarantee option through participating banks.');
          reasonsTe.push('భాగస్వామ్య బ్యాంకుల ద్వారా పూచీకత్తు లేని రుణ గ్యారెంటీ ఎంపిక.');
        }
      } else if (code.includes('AP') || text.includes('andhra pradesh')) {
        if (state.includes('andhra')) {
          score += 3;
          reasons.push('State-level support reference applies to Andhra Pradesh enterprises.');
          reasonsTe.push('ఆంధ్రప్రదేశ్ వ్యాపారాలకు రాష్ట్ర స్థాయి మద్దతు వివరాలు వర్తిస్తాయి.');
        }
      }

      if (reasons.length === 0) {
        reasons.push('Review official eligibility criteria and required documents before applying.');
        reasonsTe.push('దరఖాస్తుకు ముందు అధికారిక అర్హత నియమాలు మరియు పత్రాలను సమీక్షించండి.');
      }

      const matchLevel: 'strong' | 'possible' | 'verify' =
        score >= 3 ? 'strong' : score >= 1 ? 'possible' : 'verify';

      return { scheme, matchLevel, score, reasons, reasonsTe };
    })
    .sort((a, b) => b.score - a.score);
}

/* =========================================================================
 * Deterministic Product Quality & Profit Analyzer Arithmetic
 * Formula: Profit/Loss = Revenue - Total Expenses
 * Unsold inventory is tracked separately and NEVER counted as an expense.
 * ========================================================================= */
export interface ProductProfitInput {
  unitsSold: number;
  unitsUnsold: number;
  sellingPriceInr: number;
  materialCostPerUnitInr: number;
  labourCostPerUnitInr: number;
  otherExpensesInr: number;
}

export interface ProductProfitMetrics {
  unitsSold: number;
  unitsUnsold: number;
  sellingPriceInr: number;
  materialCostPerUnitInr: number;
  labourCostPerUnitInr: number;
  otherExpensesInr: number;
  unitDirectCostInr: number;
  totalRevenueInr: number;
  soldMaterialCostInr: number;
  soldLabourCostInr: number;
  totalExpensesInr: number;
  unsoldInventoryValueInr: number;
  netProfitOrLossInr: number;
  profitMarginPct: number;
  profitPerUnitInr: number | null;
  isProfit: boolean;
}

export function computeProductProfitMetrics(input: ProductProfitInput): ProductProfitMetrics {
  const unitsSold = Math.max(0, Math.round(Number(input.unitsSold)));
  const unitsUnsold = Math.max(0, Math.round(Number(input.unitsUnsold) || 0));
  const sellingPriceInr = Math.max(0, Math.round(Number(input.sellingPriceInr)));
  const materialCostPerUnitInr = Math.max(0, Math.round(Number(input.materialCostPerUnitInr)));
  const labourCostPerUnitInr = Math.max(0, Math.round(Number(input.labourCostPerUnitInr)));
  const otherExpensesInr = Math.max(0, Math.round(Number(input.otherExpensesInr) || 0));

  const unitDirectCostInr = materialCostPerUnitInr + labourCostPerUnitInr;
  const totalRevenueInr = unitsSold * sellingPriceInr;
  const soldMaterialCostInr = unitsSold * materialCostPerUnitInr;
  const soldLabourCostInr = unitsSold * labourCostPerUnitInr;
  const totalExpensesInr = soldMaterialCostInr + soldLabourCostInr + otherExpensesInr;
  const unsoldInventoryValueInr = unitsUnsold * unitDirectCostInr;
  const netProfitOrLossInr = totalRevenueInr - totalExpensesInr;
  const profitMarginPct =
    totalRevenueInr > 0
      ? Number(((netProfitOrLossInr / totalRevenueInr) * 100).toFixed(1))
      : 0;
  const profitPerUnitInr =
    unitsSold > 0 ? Number((netProfitOrLossInr / unitsSold).toFixed(1)) : null;

  return {
    unitsSold,
    unitsUnsold,
    sellingPriceInr,
    materialCostPerUnitInr,
    labourCostPerUnitInr,
    otherExpensesInr,
    unitDirectCostInr,
    totalRevenueInr,
    soldMaterialCostInr,
    soldLabourCostInr,
    totalExpensesInr,
    unsoldInventoryValueInr,
    netProfitOrLossInr,
    profitMarginPct,
    profitPerUnitInr,
    isProfit: netProfitOrLossInr >= 0,
  };
}

export interface MonthlyProductSummary {
  month: string;
  revenue: number;
  expenses: number;
  profitOrLoss: number;
  unsoldInventoryValue: number;
  unitsSold: number;
  avgQualityScore: number;
  recordCount: number;
}

export function computeMonthlyProductSummaries(
  rows: Array<{
    analysisMonth: string;
    totalRevenueInr: number;
    totalExpensesInr: number;
    netProfitOrLossInr: number;
    unsoldInventoryValueInr: number;
    unitsSold: number;
    qualityScore: number;
  }>,
): MonthlyProductSummary[] {
  const byMonth = new Map<
    string,
    {
      month: string;
      revenue: number;
      expenses: number;
      profitOrLoss: number;
      unsoldInventoryValue: number;
      unitsSold: number;
      qualityTotal: number;
      recordCount: number;
    }
  >();

  for (const r of rows) {
    const m = r.analysisMonth || 'Unknown';
    const cur = byMonth.get(m) ?? {
      month: m,
      revenue: 0,
      expenses: 0,
      profitOrLoss: 0,
      unsoldInventoryValue: 0,
      unitsSold: 0,
      qualityTotal: 0,
      recordCount: 0,
    };
    cur.revenue += Number(r.totalRevenueInr) || 0;
    cur.expenses += Number(r.totalExpensesInr) || 0;
    cur.profitOrLoss += Number(r.netProfitOrLossInr) || 0;
    cur.unsoldInventoryValue += Number(r.unsoldInventoryValueInr) || 0;
    cur.unitsSold += Number(r.unitsSold) || 0;
    cur.qualityTotal += Number(r.qualityScore) || 0;
    cur.recordCount += 1;
    byMonth.set(m, cur);
  }

  return Array.from(byMonth.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => ({
      month: m.month,
      revenue: m.revenue,
      expenses: m.expenses,
      profitOrLoss: m.profitOrLoss,
      unsoldInventoryValue: m.unsoldInventoryValue,
      unitsSold: m.unitsSold,
      avgQualityScore: m.recordCount > 0 ? Math.round(m.qualityTotal / m.recordCount) : 0,
      recordCount: m.recordCount,
    }));
}

