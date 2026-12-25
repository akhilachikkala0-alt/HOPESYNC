export type AppPage =
  | 'home'
  | 'login'
  | 'register'
  | 'stage-select'
  | 'start'
  | 'running'
  | 'loss'
  | 'dashboard'
  | 'profile'
  | 'advisor'
  | 'sahayak'
  | 'financials'
  | 'product-quality'
  | 'simulator'
  | 'loss-recovery'
  | 'market'
  | 'schemes'
  | 'loans'
  | 'voice'
  | 'skills'
  | 'reports'
  | 'settings';

export type BusinessStage = 'start' | 'running' | 'loss';

export type LanguageCode = 'en' | 'te';

export interface AppUser {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  authProvider?: 'google' | 'email' | 'both';
  preferredLanguage: LanguageCode;
  voiceConsentGranted: boolean;
}

export interface BusinessProfile {
  id: number;
  userId: number;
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
  expectedWorkingDays?: number;
  goals: string;
  isDemo: boolean;
  updatedAt?: string;
}

export type FinancialStatus = 'PROFIT' | 'LOSS' | 'BREAK-EVEN' | 'NO_DATA';

export interface FinancialPrediction {
  month: string;
  daysInMonth: number;
  expectedWorkingDays: number;
  recordedBusinessDays: number;
  remainingWorkingDays: number;
  minRequiredDays: number;
  hasEnoughData: boolean;
  message: string | null;
  actualMonthRevenue: number;
  actualMonthRevenueDecimal?: string;
  actualMonthExpenses: number;
  actualMonthExpensesDecimal?: string;
  actualMonthProfit: number;
  actualMonthProfitDecimal?: string;
  avgDailyRevenue: number | null;
  avgDailyRevenueDecimal?: string | null;
  avgDailyExpenses: number | null;
  avgDailyExpensesDecimal?: string | null;
  remainingExpectedRevenue: number | null;
  remainingExpectedRevenueDecimal?: string | null;
  remainingExpectedExpenses: number | null;
  remainingExpectedExpensesDecimal?: string | null;
  predictedMonthlyRevenue: number | null;
  predictedMonthlyRevenueDecimal?: string | null;
  predictedMonthlyExpenses: number | null;
  predictedMonthlyExpensesDecimal?: string | null;
  predictedMonthlyProfit: number | null;
  predictedMonthlyProfitDecimal?: string | null;
  predictedStatus: FinancialStatus | null;
}

export interface FinancialRecord {
  id: number;
  userId: number;
  businessId: number | null;
  recordType: 'income' | 'expense' | 'savings';
  category: string;
  amount: number;
  amountDecimal?: string;
  description: string;
  recordDate: string;
}

export interface FinancialSummary {
  calculationEngine?: string;
  currency?: string;
  totalIncome: number;
  totalIncomeDecimal?: string;
  totalExpenses: number;
  totalExpensesDecimal?: string;
  totalSavings: number;
  totalSavingsDecimal?: string;
  netProfitOrLoss: number;
  netProfitOrLossDecimal?: string;
  status?: FinancialStatus;
  isProfit: boolean;
  profitMarginPct: number | null;
  profitMarginDecimal?: string | null;
  recordedBusinessDays?: number;
  avgDailyRevenue?: number | null;
  avgDailyRevenueDecimal?: string | null;
  avgDailyExpenses?: number | null;
  avgDailyExpensesDecimal?: string | null;
  recordCount: number;
  hasFinancialRecords?: boolean;
  hasBusinessActivity?: boolean;
  incomeRecordCount?: number;
  expenseRecordCount?: number;
  savingsRecordCount?: number;
  duplicateCount?: number;
  expectedWorkingDays?: number;
  prediction?: FinancialPrediction;
  monthlySeries: Array<{
    month: string;
    income: number;
    incomeDecimal?: string;
    expenses: number;
    expensesDecimal?: string;
    savings: number;
    savingsDecimal?: string;
    netProfit: number;
    netProfitDecimal?: string;
    status?: FinancialStatus;
    profitMarginPct?: number | null;
    recordedBusinessDays?: number;
    avgDailyRevenue?: number | null;
    avgDailyExpenses?: number | null;
  }>;
  expenseBreakdown: Array<{ category: string; amount: number; amountDecimal?: string }>;
}

export interface ImprovementPlanItem {
  id: number;
  title: string;
  dayRange: string;
  actionItem: string;
  expectedImpact: string;
  status: 'pending' | 'in_progress' | 'completed';
}

export interface SavedBusinessPlan {
  id: number;
  userId: number;
  businessProfileId: number | null;
  stage: string;
  title: string;
  businessType: string;
  location: string;
  investmentInr: number;
  summary: string;
  contentJson: string;
  createdAt: string;
  updatedAt?: string;
}

export interface RagSourceChunk {
  chunkId: number;
  documentId: number;
  title: string;
  category: string;
  sourceName: string;
  sourceUrl: string;
  docType: string;
  lastVerified: string;
  excerpt: string;
  similarity: number;
}

export interface KnowledgeDocSummary {
  id: number;
  slug: string;
  title: string;
  category: string;
  sourceName: string;
  sourceUrl: string;
  docType: string;
  isUserUploaded: boolean;
  lastVerified: string;
  chunkCount: number;
  embeddedCount: number;
}

export interface AdvisorMessage {
  id: number;
  threadId: string;
  role: 'user' | 'assistant';
  language: string;
  content: string;
  sourcesJson: string | null;
  stage: string | null;
  createdAt: string;
}

export interface LossRecord {
  id: number;
  periodLabel: string;
  totalIncome: number;
  totalExpenses: number;
  netProfitOrLoss: number;
  identifiedDrivers: string;
  expenseReductionIdeas: string;
  demandBoostIdeas: string;
  pricingSupplierReview: string;
  createdAt: string;
}

export interface GovernmentScheme {
  id: number;
  code: string;
  name: string;
  nameTe: string;
  authority: string;
  scope: string;
  benefitSummary: string;
  eligibility: string;
  documents: string;
  applicationSteps: string;
  officialUrl: string;
  maxSupportAmount: string;
  lastVerified: string;
}

export interface LoanProduct {
  id: number;
  code: string;
  name: string;
  nameTe: string;
  lenderType: string;
  typicalAmountRange: string;
  indicativeInterestRate: string;
  tenureRange: string;
  collateralNote: string;
  eligibilityGuidance: string;
  documents: string;
  officialReferenceUrl: string;
  lastVerified: string;
}

export interface MarketReference {
  id: number;
  district: string;
  category: string;
  demandOverview: string;
  competitionContext: string;
  opportunityNotes: string;
  sourceName: string;
  sourceUrl: string;
  lastUpdated: string;
}

export interface EntrepreneurSkill {
  id: number;
  skillKey: string;
  title: string;
  titleTe: string;
  description: string;
  dailyChallenge: string;
  scenarioPrompt: string;
  quizQuestion: string;
  quizOptions: string[];
  constructiveTakeaway: string;
  userProgress: {
    skillKey: string;
    completedChallenges: number;
    quizScore: number;
    notes: string | null;
  };
}

export interface VerifiedSchemeSummary {
  code: string;
  name: string;
  nameTe: string;
  authority: string;
  scope: string;
  maxSupportAmount: string;
  officialUrl: string;
  lastVerified: string;
  eligibilityNote?: string;
}

export interface AdvisorDataContext {
  hasProfile: boolean;
  businessProfileId: number | null;
  businessName: string | null;
  businessCategory: string | null;
  businessStage?: BusinessStage | null;
  missingProfileFields: string[];
  hasFinancialRecords: boolean;
  recordCount: number;
  totalIncome: number | null;
  totalExpenses: number | null;
  netProfitOrLoss: number | null;
  isProfit: boolean | null;
  detectedLanguage: LanguageCode;
  uiLanguage: LanguageCode;
  hasMixedTeluguEnglish?: boolean;
  ragChunksRetrieved?: number;
}

export interface AiHistoryItem {
  id: number;
  businessProfileId?: number | null;
  businessNameSnapshot?: string | null;
  moduleType: string;
  language: string;
  prompt: string;
  summary: string;
  responseJson: string;
  createdAt: string;
}

export type GuidanceHelpfulChoice = 'yes' | 'no' | 'partially';
export type GuidanceImplementedChoice = 'yes' | 'no' | 'in_progress';
export type GuidanceModuleType =
  | 'advisor'
  | 'loss_recovery'
  | 'sahayak'
  | 'voice'
  | 'start_plan'
  | 'product_quality'
  | 'financial_explain';

export interface GuidanceFeedbackItem {
  id: number;
  userId: number;
  recommendationId: number | null;
  moduleType: GuidanceModuleType | string;
  guidanceSummary: string;
  wasHelpful: GuidanceHelpfulChoice;
  implementedStatus: GuidanceImplementedChoice;
  notImplementedReason: string | null;
  resultAchieved: string | null;
  difficultyFaced: string | null;
  additionalGuidanceNeeded: string | null;
  language: string;
  createdAt: string;
  updatedAt: string;
}

export interface GuidanceFeedbackStats {
  total: number;
  helpfulCounts: { yes: number; partially: number; no: number };
  implementationCounts: { yes: number; in_progress: number; no: number };
  timeline: Array<{
    month: string;
    total: number;
    implemented: number;
    inProgress: number;
    notImplemented: number;
    helpful: number;
  }>;
}

