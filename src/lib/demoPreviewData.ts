import type {
  BusinessProfile,
  FinancialRecord,
  FinancialSummary,
  ImprovementPlanItem,
  LossRecord,
} from '../types/app.ts';

export const DEMO_PROFILE: BusinessProfile = {
  id: 0,
  userId: 0,
  entrepreneurName: 'Lakshmi Narayana Devi (Demo)',
  village: 'Mangalagiri',
  district: 'Guntur',
  state: 'Andhra Pradesh',
  businessName: 'Sri Lakshmi Tailoring & Handloom Studio (Demo)',
  category: 'Tailoring & Apparel',
  experienceYears: 4,
  startingBudget: 45000,
  employeeCount: 2,
  monthlyTargetRevenue: 45000,
  monthlySavingsGoal: 6000,
  goals:
    'Stabilize off-season revenue, reduce fabric scrap and electricity waste, and prepare records for PM Vishwakarma / MUDRA credit.',
  isDemo: true,
};

export const DEMO_RECORDS: FinancialRecord[] = [
  { id: 1, userId: 0, businessId: 0, recordType: 'income', category: 'Custom Stitching', amount: 18500, description: 'Festive blouse & saree fall orders (Demo)', recordDate: '2026-10-08' },
  { id: 2, userId: 0, businessId: 0, recordType: 'income', category: 'School Uniforms', amount: 16200, description: 'Local primary school uniform batch (Demo)', recordDate: '2026-10-20' },
  { id: 3, userId: 0, businessId: 0, recordType: 'expense', category: 'Raw Material', amount: 11800, description: 'Cotton lining, threads & zippers wholesale (Demo)', recordDate: '2026-10-05' },
  { id: 4, userId: 0, businessId: 0, recordType: 'expense', category: 'Wages', amount: 9500, description: 'Assistant tailor monthly wages (Demo)', recordDate: '2026-10-28' },
  { id: 5, userId: 0, businessId: 0, recordType: 'expense', category: 'Rent & Electricity', amount: 5200, description: 'Shop rent + power bill (Demo)', recordDate: '2026-10-29' },
  { id: 6, userId: 0, businessId: 0, recordType: 'savings', category: 'Emergency Reserve', amount: 3500, description: 'SHG savings deposit (Demo)', recordDate: '2026-10-30' },
  { id: 7, userId: 0, businessId: 0, recordType: 'income', category: 'Custom Stitching', amount: 14200, description: 'Daily alterations & casual wear (Demo)', recordDate: '2026-11-12' },
  { id: 8, userId: 0, businessId: 0, recordType: 'income', category: 'Ready-made Kids Wear', amount: 8900, description: 'Cotton frocks & shirts batch (Demo)', recordDate: '2026-11-22' },
  { id: 9, userId: 0, businessId: 0, recordType: 'expense', category: 'Raw Material', amount: 12400, description: 'Overstocked printed cotton rolls (Demo)', recordDate: '2026-11-04' },
  { id: 10, userId: 0, businessId: 0, recordType: 'expense', category: 'Wages', amount: 9500, description: 'Assistant tailor wages (Demo)', recordDate: '2026-11-28' },
  { id: 11, userId: 0, businessId: 0, recordType: 'expense', category: 'Rent & Electricity', amount: 5800, description: 'Shop rent + motor repair (Demo)', recordDate: '2026-11-25' },
  { id: 12, userId: 0, businessId: 0, recordType: 'expense', category: 'Transport & Misc', amount: 2400, description: 'Frequent small town trips for accessories (Demo)', recordDate: '2026-11-18' },
  { id: 13, userId: 0, businessId: 0, recordType: 'income', category: 'Custom Stitching', amount: 11400, description: 'December week 1-2 stitching orders (Demo)', recordDate: '2026-12-09' },
  { id: 14, userId: 0, businessId: 0, recordType: 'income', category: 'Alterations', amount: 4600, description: 'Winter shawl & uniform repairs (Demo)', recordDate: '2026-12-14' },
  { id: 15, userId: 0, businessId: 0, recordType: 'expense', category: 'Raw Material', amount: 7200, description: 'Lining & thread restock (Demo)', recordDate: '2026-12-03' },
  { id: 16, userId: 0, businessId: 0, recordType: 'expense', category: 'Wages', amount: 9500, description: 'Assistant tailor advance & wage (Demo)', recordDate: '2026-12-15' },
  { id: 17, userId: 0, businessId: 0, recordType: 'expense', category: 'Rent & Electricity', amount: 4900, description: 'December shop rent & utilities (Demo)', recordDate: '2026-12-16' },
  { id: 18, userId: 0, businessId: 0, recordType: 'savings', category: 'Equipment Reserve', amount: 2000, description: 'Overlock machine fund (Demo)', recordDate: '2026-12-17' },
];

export const DEMO_PLANS: ImprovementPlanItem[] = [
  {
    id: 1,
    title: 'Consolidate Guntur wholesale supply trips (Demo)',
    dayRange: 'Days 1-7',
    actionItem: 'Batch thread, lining, and zipper purchases into one bi-weekly trip to save transport costs.',
    expectedImpact: 'Reduces miscellaneous transport & urgent retail markup.',
    status: 'in_progress',
  },
  {
    id: 2,
    title: 'Convert leftover fabric rolls into bundle offers (Demo)',
    dayRange: 'Days 8-14',
    actionItem: 'Stitch leftover printed cotton into ₹250–₹350 kids summer sets for local families.',
    expectedImpact: 'Unlocks working capital tied up in slow stock.',
    status: 'pending',
  },
  {
    id: 3,
    title: 'Pitch 2 nearby schools for uniform repair contracts (Demo)',
    dayRange: 'Days 15-21',
    actionItem: 'Share sample stitching quality and transparent turnaround times with school heads.',
    expectedImpact: 'Creates steadier off-season baseline demand.',
    status: 'pending',
  },
];

export const DEMO_LOSS_RECORDS: LossRecord[] = [
  {
    id: 1,
    periodLabel: '2026-10 to 2026-12 (Demo Snapshot)',
    totalIncome: 73800,
    totalExpenses: 78200,
    netProfitOrLoss: -4400,
    identifiedDrivers: JSON.stringify([
      'Raw material overstocking in November (₹12,400) exceeded monthly stitching volume.',
      'Frequent small town transport trips added ₹2,400 in avoidable overhead.',
      'Off-season order dip in December while fixed wages and rent remained constant.',
    ]),
    expenseReductionIdeas: JSON.stringify([
      'Switch from ad-hoc accessory trips to a scheduled bi-weekly wholesale list.',
      'Track fabric yardage per order to cut offcut waste by 10–15%.',
      'Service sewing machine motors during non-peak hours to reduce peak draw.',
    ]),
    demandBoostIdeas: JSON.stringify([
      'Offer 48-hour express school uniform & saree fall alteration bundles.',
      'Partner with 2 nearby village women SHGs for bulk festive blouse orders.',
      'Display clear price boards outside the shop for transparent customer trust.',
    ]),
    pricingSupplierReview:
      'Review lining & lace unit margins on standard blouse orders and request 15-day credit terms only for fast-moving cottons.',
    createdAt: '2026-12-17T10:00:00.000Z',
  },
];

export function computeLocalSummary(records: FinancialRecord[]): FinancialSummary {
  let totalIncome = 0;
  let totalExpenses = 0;
  let totalSavings = 0;
  const monthlyMap = new Map<
    string,
    { month: string; income: number; expenses: number; savings: number; netProfit: number }
  >();
  const expenseMap = new Map<string, number>();

  for (const r of records) {
    const month = r.recordDate.slice(0, 7) || 'Unknown';
    if (!monthlyMap.has(month)) {
      monthlyMap.set(month, { month, income: 0, expenses: 0, savings: 0, netProfit: 0 });
    }
    const m = monthlyMap.get(month)!;
    if (r.recordType === 'income') {
      totalIncome += r.amount;
      m.income += r.amount;
    } else if (r.recordType === 'expense') {
      totalExpenses += r.amount;
      m.expenses += r.amount;
      expenseMap.set(r.category, (expenseMap.get(r.category) ?? 0) + r.amount);
    } else {
      totalSavings += r.amount;
      m.savings += r.amount;
    }
    m.netProfit = m.income - m.expenses;
  }

  const netProfitOrLoss = totalIncome - totalExpenses;
  return {
    totalIncome,
    totalExpenses,
    totalSavings,
    netProfitOrLoss,
    isProfit: netProfitOrLoss >= 0,
    profitMarginPct: totalIncome > 0 ? Number(((netProfitOrLoss / totalIncome) * 100).toFixed(1)) : 0,
    recordCount: records.length,
    monthlySeries: Array.from(monthlyMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
    expenseBreakdown: Array.from(expenseMap.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount),
  };
}
