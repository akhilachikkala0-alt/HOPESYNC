import { GoogleGenAI } from '@google/genai';

export const PRIMARY_TEXT_MODEL = 'gemini-3.5-flash-lite';
export const FALLBACK_TEXT_MODEL = 'gemini-helium';
export const TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';
export const TTS_MODEL = 'gemini-3.8-flash-lite-tts';

/**
 * Shared language rule for ALL HopeSync AI outputs in Telugu mode:
 * Simple, everyday spoken Telugu that rural entrepreneurs easily understand —
 * NO Grandhalika / bookish Telugu, NO unnecessary English sentences.
 */
export const SIMPLE_TELUGU_RULE =
  'CRITICAL LANGUAGE RULE: Respond ENTIRELY in simple, natural, everyday conversational Telugu Unicode script (తెలుగు, U+0C00–U+0C7F) that rural people can easily understand. Do NOT use Grandhalika Telugu, bookish language, or difficult formal words. Do NOT mix Kannada, Hindi, or Tamil scripts. Do NOT leave any heading, subheading, explanation, example, step, caution, or recommendation in English. Write short, clear sentences (for example: "మీ వ్యాపారంలో నష్టం వస్తోంది. అవసరం లేని ఖర్చులను తగ్గించండి. కస్టమర్లకు మంచి సేవ ఇవ్వండి."). Keep ONLY exact business names, product names, official scheme acronyms (PMMY, PMEGP, MSME, UPI, GST), URLs, and ₹ numbers as needed, explaining any technical term in simple Telugu.';

export const MAX_GEMINI_ATTEMPTS = 3;
export const DEFAULT_TIMEOUT_MS = 25_000;
export const GROUNDED_SEARCH_TIMEOUT_MS = 12_000;
export const BASE_RETRY_DELAY_MS = 800;

let cachedAi: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  if (!cachedAi) {
    // Disable hidden SDK internal retries (default 5) so our explicit retry wrapper
    // enforces a strict max of 3 total attempts with predictable backoff and timeouts.
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: DEFAULT_TIMEOUT_MS,
        retryOptions: { attempts: 1 },
      },
    });
  }
  return cachedAi;
}

// Audio transcription requires v1beta (SDK 3.0+ defaults to v1).
let cachedAudioAi: GoogleGenAI | null = null;
function getAudioAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  if (!cachedAudioAi) {
    cachedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 30_000,
        retryOptions: { attempts: 1 },
      },
    });
  }
  return cachedAudioAi;
}

export interface BusinessContextPayload {
  businessName: string;
  entrepreneurName: string;
  village: string;
  district: string;
  state: string;
  category: string;
  experienceYears: number;
  startingBudget: number;
  employeeCount: number;
  monthlyTargetRevenue: number;
  monthlySavingsGoal: number;
  goals: string;
  isDemo: boolean;
}

export interface FinancialSummaryPayload {
  totalIncome: number;
  totalExpenses: number;
  totalSavings: number;
  netProfitOrLoss: number;
  isProfit: boolean;
  profitMarginPct: number | null;
  recordCount: number;
  hasFinancialRecords?: boolean;
  incomeRecordCount?: number;
  expenseRecordCount?: number;
  savingsRecordCount?: number;
  expenseBreakdown: Array<{ category: string; amount: number }>;
  monthlySeries: Array<{ month: string; income: number; expenses: number; savings: number; netProfit: number }>;
}

export interface EntrepreneurFeedbackContextItem {
  moduleType: string;
  guidanceSummary: string;
  wasHelpful: string;
  implementedStatus: string;
  notImplementedReason: string | null;
  resultAchieved: string | null;
  difficultyFaced: string | null;
  additionalGuidanceNeeded: string | null;
  date: string | null;
}

const FEEDBACK_CONTEXT_RULE =
  'If previousEntrepreneurFeedback is provided, treat it purely as qualitative experience (NOT financial ledger numbers). Acknowledge results achieved and difficulties faced warmly. If a past suggestion was not implemented, NEVER judge or scold the entrepreneur — adapt future steps to be easier and address their stated reason.';

export interface CatalogSchemeRow {
  code: string;
  name: string;
  nameTe: string;
  authority: string;
  scope: string;
  benefitSummary: string;
  eligibility: string;
  officialUrl: string;
  maxSupportAmount: string;
  lastVerified: string;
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
  eligibilityNote: string;
}

/**
 * Detects whether a user's question is in Telugu (including Telugu mixed with English
 * business terms) or English, falling back to the UI language only when no script letters exist.
 */
export function detectQuestionLanguage(
  question: string,
  fallback: 'en' | 'te',
): { language: 'en' | 'te'; hasTelugu: boolean; hasLatin: boolean; isMixed: boolean } {
  const hasTelugu = /[\u0C00-\u0C7F]/.test(question);
  const hasLatin = /[A-Za-z]/.test(question);
  if (hasTelugu) {
    return { language: 'te', hasTelugu, hasLatin, isMixed: hasLatin };
  }
  if (hasLatin) {
    return { language: 'en', hasTelugu: false, hasLatin: true, isMixed: false };
  }
  return { language: fallback, hasTelugu: false, hasLatin: false, isMixed: false };
}

export function getMissingProfileFields(profile: BusinessContextPayload | null): string[] {
  if (!profile) {
    return ['Business profile not saved yet (name, category, location, team size, targets, goals)'];
  }
  const missing: string[] = [];
  if (!profile.businessName?.trim()) missing.push('Business name');
  if (!profile.entrepreneurName?.trim()) missing.push('Entrepreneur name');
  if (!profile.category?.trim()) missing.push('Business category');
  if (!profile.village?.trim() || !profile.district?.trim()) missing.push('Village/District location');
  if (!profile.goals?.trim()) missing.push('Business goals');
  if (!profile.startingBudget || profile.startingBudget <= 0) missing.push('Starting budget');
  if (!profile.monthlyTargetRevenue || profile.monthlyTargetRevenue <= 0) missing.push('Monthly revenue target');
  if (!profile.monthlySavingsGoal || profile.monthlySavingsGoal <= 0) missing.push('Monthly savings goal');
  return missing;
}

/**
 * Matches verified PostgreSQL government schemes accurately to the entrepreneur's business
 * category, state, and question—avoiding misleading artisan-only schemes for retail/grocery shops.
 */
export function matchRelevantSchemes(
  allSchemes: CatalogSchemeRow[],
  profile: BusinessContextPayload | null,
  question: string,
): VerifiedSchemeSummary[] {
  const categoryText = (profile?.category ?? '').toLowerCase();
  const goalsText = (profile?.goals ?? '').toLowerCase();
  const questionText = question.toLowerCase();
  const combined = `${categoryText} ${goalsText} ${questionText}`;
  const state = (profile?.state ?? '').toLowerCase();

  const isArtisanTrade =
    /(tailor|stitch|apparel|garment|darzi|textile|handloom|handicraft|weaver|potter|carpenter|blacksmith|cobbler|craft|barber|jewel|టైలరింగ్|కుట్టు|చేనేత|హస్తకళ)/.test(
      categoryText || questionText,
    );
  const isGroceryOrRetail =
    /(grocery|kirana|supermarket|provision|general store|retail|shop|కిరాణా|స్టోర్|దుకాణం)/.test(
      categoryText || questionText,
    );
  const asksAboutSchemesOrLoans =
    /(scheme|loan|mudra|subsidy|pmegp|vishwakarma|fund|capital|grant|credit|bank|పథకం|రుణం|లోన్|సబ్సిడీ)/.test(
      combined,
    );

  const scored = allSchemes.map((s) => {
    let score = 0;
    if (s.code === 'PM_VISHWAKARMA') {
      if (isArtisanTrade) score += 100;
      else if (questionText.includes('vishwakarma') || questionText.includes('విశ్వకర్మ')) score += 60;
      else score -= 100; // Do not recommend artisan-only PM Vishwakarma to grocery/trading stores.
    }
    if (s.code === 'PM_MUDRA') {
      score += 55;
      if (isGroceryOrRetail) score += 35;
      if (asksAboutSchemesOrLoans) score += 15;
    }
    if (s.code === 'PMEGP') {
      score += 45;
      if (/(new|start|manufacturing|food|processing|expand|machine|unit|tailor)/.test(combined)) score += 20;
    }
    if (s.code === 'CGTMSE') {
      score += 30;
      if (isGroceryOrRetail || /(collateral|guarantee|working capital|stock|expand)/.test(combined)) score += 25;
    }
    if (s.code === 'AP_MSME_INDUSTRIAL') {
      if (state.includes('andhra') || questionText.includes('andhra') || questionText.includes('ఆంధ్ర')) {
        score += 40;
      } else {
        score -= 20;
      }
    }
    if (s.code === 'STAND_UP_INDIA') {
      if (/(woman|women|sc|st|greenfield|first-time|మహిళ)/.test(combined)) score += 35;
      else score += 10;
    }
    return { scheme: s, score };
  });

  return scored
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ scheme }) => ({
      code: scheme.code,
      name: scheme.name,
      nameTe: scheme.nameTe,
      authority: scheme.authority,
      scope: scheme.scope,
      maxSupportAmount: scheme.maxSupportAmount,
      officialUrl: scheme.officialUrl,
      lastVerified: scheme.lastVerified,
      eligibilityNote: scheme.eligibility,
    }));
}

function getErrorStatus(error: unknown): number | undefined {
  if (error && typeof error === 'object' && 'status' in error) {
    const s = (error as { status?: unknown }).status;
    if (typeof s === 'number') return s;
  }
  const msg = error instanceof Error ? error.message : String(error);
  const match = msg.match(/\b(400|401|403|404|408|429|500|502|503|504)\b/);
  return match ? Number(match[1]) : undefined;
}

export function isQuotaExceededError(error: unknown): boolean {
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    msg.includes('exceeded your current quota') ||
    msg.includes('rate limit exceeded') ||
    msg.includes('requests per day') ||
    msg.includes('billing details') ||
    (getErrorStatus(error) === 429 && msg.includes('quota'))
  );
}

export function isTransientGeminiError(error: unknown): boolean {
  const status = getErrorStatus(error);
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();

  // Never retry auth, key, invalid argument, or missing-model errors.
  if (status === 400 || status === 401 || status === 403 || status === 404) return false;
  if (msg.includes('gemini_api_key') || msg.includes('api_key_invalid') || msg.includes('permission_denied')) {
    return false;
  }

  if (status === 503 || status === 429 || status === 408 || status === 500 || status === 502 || status === 504) {
    return true;
  }

  return (
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('aborterror') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('fetch failed') ||
    msg.includes('network')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Gemini request timed out after ${Math.round(timeoutMs / 1000)}s (${label}).`));
    }, timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export interface RetryOptions {
  label: string;
  maxAttempts?: number;
  baseDelayMs?: number;
  timeoutMs?: number;
  /** Optional custom sleep function (useful in automated tests). */
  sleepFn?: (ms: number) => Promise<void>;
  /** Optional model sequence indexed by attempt number (0-based). */
  models?: string[];
  /** Return false to bail out immediately (e.g., hard quota errors on specific tools). */
  shouldRetry?: (error: unknown, attempt: number) => boolean;
}

export async function runWithRetryAndTimeout<T>(
  operation: (attempt: number, model: string) => Promise<T>,
  options: RetryOptions,
): Promise<{ result: T; attemptsUsed: number; modelUsed: string }> {
  const maxAttempts = Math.min(Math.max(options.maxAttempts ?? MAX_GEMINI_ATTEMPTS, 1), MAX_GEMINI_ATTEMPTS);
  const baseDelayMs = options.baseDelayMs ?? BASE_RETRY_DELAY_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const sleepFn = options.sleepFn ?? sleep;
  const models = options.models ?? [PRIMARY_TEXT_MODEL, FALLBACK_TEXT_MODEL, FALLBACK_TEXT_MODEL];

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const model = models[Math.min(attempt - 1, models.length - 1)];
    try {
      const result = await withTimeout(operation(attempt, model), timeoutMs, `${options.label}:${model}`);
      if (attempt > 1) {
        console.info(`[gemini] ${options.label} succeeded on attempt ${attempt}/${maxAttempts} using ${model}`);
      }
      return { result, attemptsUsed: attempt, modelUsed: model };
    } catch (error) {
      lastError = error;
      const status = getErrorStatus(error);
      const transient = isTransientGeminiError(error);
      const allowedByCaller = options.shouldRetry ? options.shouldRetry(error, attempt) : true;

      console.warn(
        `[gemini] ${options.label} attempt ${attempt}/${maxAttempts} failed (${model}, status=${status ?? 'n/a'}, transient=${transient})`,
      );

      if (!transient || !allowedByCaller || attempt >= maxAttempts) {
        throw error;
      }

      // Exponential backoff with proportional jitter (max +25%): ~800ms -> ~1600ms
      const exponential = baseDelayMs * Math.pow(2, attempt - 1);
      const jitter = Math.floor(Math.random() * Math.min(200, Math.max(1, exponential * 0.25)));
      const delayMs = Math.min(exponential + jitter, 5_000);
      await sleepFn(delayMs);
    }
  }

  throw lastError ?? new Error(`AI request failed after ${maxAttempts} attempts.`);
}

export function extractGeminiErrorMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  const lower = msg.toLowerCase();
  if (msg.includes('GEMINI_API_KEY')) {
    return 'Gemini API key is missing. Please configure GEMINI_API_KEY in server environment secrets.';
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return 'Gemini API key is invalid or unauthorized. Please verify GEMINI_API_KEY in server environment secrets.';
  }
  if (lower.includes('timed out') || lower.includes('timeout')) {
    return 'The AI service took too long to respond and timed out. Please wait a moment and try again.';
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    if (lower.includes('requests per day') || lower.includes('free tier')) {
      return 'The daily free-tier Gemini API limit (429) was reached for the active model. Please try again later or check your API plan.';
    }
    return 'Gemini API rate limit or quota reached (429). Please wait a few moments and try again.';
  }
  if (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    lower.includes('high demand') ||
    lower.includes('overloaded')
  ) {
    return 'The AI model is temporarily experiencing high demand (503). We tried automatically up to 3 times—please wait a few seconds and try again.';
  }
  if (msg.includes('INVALID_ARGUMENT') || msg.includes('400')) {
    return 'The request or audio format could not be processed. Please try a shorter recording or rephrase your question.';
  }
  if (msg.includes('404') || lower.includes('not found')) {
    return 'The configured AI model is temporarily unavailable. Please try again later.';
  }
  return 'AI analysis could not be completed right now. Please try again in a moment.';
}

export async function generateBusinessAdvice(params: {
  question: string;
  focusArea: string;
  language: 'en' | 'te';
  hasMixedTeluguEnglish?: boolean;
  stage?: string | null;
  profile: BusinessContextPayload | null;
  missingProfileFields?: string[];
  financials: FinancialSummaryPayload;
  matchedSchemes: VerifiedSchemeSummary[];
  ragSources?: Array<{
    title: string;
    category: string;
    sourceName: string;
    sourceUrl: string;
    lastVerified: string;
    excerpt: string;
    similarity: number;
  }>;
  conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
  previousFeedback?: EntrepreneurFeedbackContextItem[];
}) {
  const ai = getAiClient();
  const hasFinancialRecords = params.financials.hasFinancialRecords ?? params.financials.recordCount > 0;
  const missingProfileFields = params.missingProfileFields ?? getMissingProfileFields(params.profile);
  const ragSources = params.ragSources ?? [];
  const conversationHistory = (params.conversationHistory ?? []).slice(-6);

  const langInstruction =
    params.language === 'te'
      ? SIMPLE_TELUGU_RULE
      : 'Respond strictly in clear, simple, jargon-free English suitable for a rural micro-entrepreneur. Keep exact business names, official scheme names, URLs, and numeric ₹ values unchanged.';

  const systemInstruction = [
    'You are HopeSync, a practical, trustworthy Rural Micro-Enterprise Business Advisor supporting entrepreneurs in India.',
    langInstruction,
    'STRICT ACCURACY & RAG RULES:',
    '1. Ground factual guidance in the retrievedKnowledgeBaseChunks and verifiedGovernmentSchemes provided below. When referencing a fact from a knowledge base document, mention its source title clearly.',
    '2. Never invent or assume missing monthly revenue targets, income, expenses, employee counts, budgets, village/district names, or business goals.',
    '3. If businessProfile is unavailable or missingProfileFields is non-empty, explicitly mention in dataAvailabilityNotes and directAnswer which information is unavailable and give general yet realistic guidance without fabricating profile facts.',
    '4. If financialRecordsStatus is UNAVAILABLE_NO_RECORDS_LOGGED, NEVER say the user earned ₹0, spent ₹0, broke even, or is profitable/at a loss. Explicitly tell the entrepreneur to enter their daily income and expenses first in Running a Business / Financial Analysis before expecting profit or loss conclusions, and NEVER generate fake financial data.',
    '5. When financial records ARE present, quote the exact recorded income, expenses, net profit/loss (Profit = Total Income - Total Expenses), and top expense categories accurately. NEVER treat startupInvestmentPlanningOnlyINR or expectedMonthlyRevenuePlanningOnlyINR as actual income or actual expenses.',
    '6. NEVER invent government scheme names, subsidy percentages, loan caps, or official URLs. Only reference schemes explicitly listed in verifiedGovernmentSchemes or retrievedKnowledgeBaseChunks.',
    '7. Never guarantee profit, revenue growth, or loan approval. Clearly distinguish AI suggestions from verified catalog/financial facts.',
  ].join(' ');

  const sanitizedProfile = params.profile
    ? {
        businessName: params.profile.businessName || 'Not provided',
        entrepreneurName: params.profile.entrepreneurName || 'Not provided',
        category: params.profile.category || 'Not provided',
        businessStage: params.stage || 'Not specified',
        village: params.profile.village || 'Not provided',
        district: params.profile.district || 'Not provided',
        state: params.profile.state || 'Not provided',
        experienceYears: params.profile.experienceYears > 0 ? params.profile.experienceYears : 'Not provided',
        startupInvestmentPlanningOnlyINR:
          params.profile.startingBudget > 0 ? params.profile.startingBudget : 'Not provided',
        expectedMonthlyRevenuePlanningOnlyINR:
          params.profile.monthlyTargetRevenue > 0 ? params.profile.monthlyTargetRevenue : 'Not provided',
        employeeCount: params.profile.employeeCount > 0 ? params.profile.employeeCount : 'Not provided',
        monthlySavingsGoalINR:
          params.profile.monthlySavingsGoal > 0 ? params.profile.monthlySavingsGoal : 'Not provided',
        goals: params.profile.goals || 'Not provided',
        isDemoData: params.profile.isDemo,
        note: 'startupInvestmentPlanningOnlyINR and expectedMonthlyRevenuePlanningOnlyINR are Stage 1 planning figures, NOT actual business income or expenses.',
      }
    : null;

  const sanitizedFinancials = hasFinancialRecords
    ? {
        financialRecordsStatus: 'AVAILABLE',
        recordCount: params.financials.recordCount,
        incomeRecordCount: params.financials.incomeRecordCount ?? null,
        expenseRecordCount: params.financials.expenseRecordCount ?? null,
        savingsRecordCount: params.financials.savingsRecordCount ?? null,
        totalIncomeINR: params.financials.totalIncome,
        totalExpensesINR: params.financials.totalExpenses,
        totalSavingsINR: params.financials.totalSavings,
        netProfitOrLossINR: params.financials.netProfitOrLoss,
        position: params.financials.isProfit ? 'PROFIT' : 'LOSS',
        profitMarginPct:
          params.financials.totalIncome > 0 && params.financials.profitMarginPct !== null
            ? params.financials.profitMarginPct
            : 'Cannot compute (no income entries)',
        expenseBreakdown: params.financials.expenseBreakdown,
        monthlySeries: params.financials.monthlySeries,
      }
    : {
        financialRecordsStatus: 'UNAVAILABLE_NO_RECORDS_LOGGED',
        note: 'No financial records have been logged by this user yet. Do NOT treat missing records as ₹0 income, ₹0 expenses, or ₹0 profit.',
        recordCount: 0,
        totalIncomeINR: null,
        totalExpensesINR: null,
        totalSavingsINR: null,
        netProfitOrLossINR: null,
      };

  const contextText = JSON.stringify(
    {
      focusArea: params.focusArea,
      originalQuestion: params.question,
      recentConversation: conversationHistory.length > 0 ? conversationHistory : undefined,
      previousEntrepreneurFeedback:
        params.previousFeedback && params.previousFeedback.length > 0 ? params.previousFeedback : undefined,
      businessProfile: sanitizedProfile ?? 'Unavailable — no business profile saved yet',
      missingProfileFields,
      financialSummary: sanitizedFinancials,
      retrievedKnowledgeBaseChunks: ragSources.map((r) => ({
        title: r.title,
        category: r.category,
        sourceName: r.sourceName,
        sourceUrl: r.sourceUrl,
        lastVerified: r.lastVerified,
        similarity: r.similarity,
        excerpt: r.excerpt,
      })),
      verifiedGovernmentSchemes: params.matchedSchemes.map((s) => ({
        name: s.name,
        authority: s.authority,
        scope: s.scope,
        maxSupportAmount: s.maxSupportAmount,
        officialUrl: s.officialUrl,
        lastVerified: s.lastVerified,
        eligibilityNote: s.eligibilityNote,
      })),
    },
    null,
    2,
  );

  const { result: interaction } = await runWithRetryAndTimeout(
    (_attempt, model) =>
      ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: `Analyze this rural entrepreneur's original question using ONLY the verified context below. Do not invent missing data or schemes. ${FEEDBACK_CONTEXT_RULE}\n\n${contextText}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              headline: { type: 'string', description: 'Short 1-line summary title of the advice in the response language.' },
              directAnswer: {
                type: 'string',
                description:
                  'Clear, business-specific direct answer in the response language, strictly matching available profile/financial facts.',
              },
              actionableSteps: {
                type: 'array',
                items: { type: 'string' },
                description: '3 to 5 practical, low-cost, business-specific steps the entrepreneur can take this week.',
              },
              customerAttractionIdeas: {
                type: 'array',
                items: { type: 'string' },
                description: '2 to 3 hyper-local marketing or customer retention ideas tailored to the business category.',
              },
              dataAvailabilityNotes: {
                type: 'array',
                items: { type: 'string' },
                description:
                  '1 to 3 honest notes stating exactly which real profile/financial data was used and which details are unavailable (e.g., missing records or profile fields).',
              },
              financialCaution: {
                type: 'string',
                description:
                  'Financial note based ONLY on logged records (or explicitly noting no records exist) plus clear notice that AI suggestions are advisory and do not guarantee results.',
              },
            },
            required: [
              'headline',
              'directAnswer',
              'actionableSteps',
              'customerAttractionIdeas',
              'dataAvailabilityNotes',
              'financialCaution',
            ],
          },
        },
      }),
    { label: 'business-advisor' },
  );

  const raw = interaction.output_text?.trim();
  if (!raw) throw new Error('Empty response received from Gemini.');
  return JSON.parse(raw) as {
    headline: string;
    directAnswer: string;
    actionableSteps: string[];
    customerAttractionIdeas: string[];
    dataAvailabilityNotes: string[];
    financialCaution: string;
  };
}

export async function generateLossRecoveryAnalysis(params: {
  language: 'en' | 'te';
  userNotes: string;
  profile: BusinessContextPayload | null;
  financials: FinancialSummaryPayload;
  previousFeedback?: EntrepreneurFeedbackContextItem[];
}) {
  const ai = getAiClient();
  const langInstruction =
    params.language === 'te'
      ? SIMPLE_TELUGU_RULE
      : 'Write all text fields in clear, practical English suitable for a rural micro-entrepreneur.';

  const systemInstruction = [
    'You are a careful Rural Business Loss Recovery & Financial Structuring Advisor.',
    langInstruction,
    'Explicitly clarify whether the recorded numbers show a profit or a loss using Profit = Total Income - Total Expenses.',
    'NEVER promise or guarantee business recovery or future profit.',
    'Do not invent missing financial numbers; base diagnosis strictly on provided records.',
    FEEDBACK_CONTEXT_RULE,
  ].join(' ');

  const payload = JSON.stringify(
    {
      businessProfile: params.profile,
      financialSummary: params.financials,
      entrepreneurNotes: params.userNotes || 'None provided',
      previousEntrepreneurFeedback:
        params.previousFeedback && params.previousFeedback.length > 0 ? params.previousFeedback : undefined,
    },
    null,
    2,
  );

  const { result: interaction } = await runWithRetryAndTimeout(
    (_attempt, model) =>
      ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: `Perform a loss/margin diagnosis and generate a realistic 30-day step-by-step improvement plan.\n\n${payload}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              statusAssessment: { type: 'string', description: 'Clear statement of current profit/loss position based on records.' },
              possibleLossDrivers: {
                type: 'array',
                items: { type: 'string' },
                description: '3 to 4 realistic reasons contributing to losses or thin margins.',
              },
              expenseReductionSuggestions: {
                type: 'array',
                items: { type: 'string' },
                description: '3 practical ways to cut avoidable expenses without hurting quality.',
              },
              demandAndMarketingSuggestions: {
                type: 'array',
                items: { type: 'string' },
                description: '3 local demand-boosting and marketing actions.',
              },
              pricingAndSupplierReview: {
                type: 'string',
                description: 'Concrete guidance on reviewing unit pricing, wastage, and wholesale supplier terms.',
              },
              thirtyDayPlan: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    dayRange: { type: 'string', description: 'Days 1-7, Days 8-14, Days 15-21, or Days 22-30' },
                    title: { type: 'string' },
                    actionItem: { type: 'string' },
                    expectedImpact: { type: 'string' },
                  },
                  required: ['dayRange', 'title', 'actionItem', 'expectedImpact'],
                },
              },
              disclaimer: {
                type: 'string',
                description: 'Clear statement that AI guidance cannot guarantee recovery or profit and depends on execution and local demand.',
              },
            },
            required: [
              'statusAssessment',
              'possibleLossDrivers',
              'expenseReductionSuggestions',
              'demandAndMarketingSuggestions',
              'pricingAndSupplierReview',
              'thirtyDayPlan',
              'disclaimer',
            ],
          },
        },
      }),
    { label: 'loss-recovery', timeoutMs: 30_000 },
  );

  const raw = interaction.output_text?.trim();
  if (!raw) throw new Error('Empty response received from Gemini.');
  return JSON.parse(raw) as {
    statusAssessment: string;
    possibleLossDrivers: string[];
    expenseReductionSuggestions: string[];
    demandAndMarketingSuggestions: string[];
    pricingAndSupplierReview: string;
    thirtyDayPlan: Array<{
      dayRange: string;
      title: string;
      actionItem: string;
      expectedImpact: string;
    }>;
    disclaimer: string;
  };
}

export async function generateVoiceAssistantReply(params: {
  transcript: string;
  language: 'en' | 'te';
  profile: BusinessContextPayload | null;
  financials: FinancialSummaryPayload;
  previousFeedback?: EntrepreneurFeedbackContextItem[];
}) {
  const ai = getAiClient();
  const langRule =
    params.language === 'te'
      ? `${SIMPLE_TELUGU_RULE} Keep spoken sentences short, warm, and natural for Text-to-Speech reading aloud.`
      : 'Respond in natural spoken English suitable for Text-to-Speech reading aloud, keeping sentences concise and friendly.';
  const { result: interaction } = await runWithRetryAndTimeout(
    (_attempt, model) =>
      ai.interactions.create({
        model,
        system_instruction: `${langRule} You are a helpful rural business advisor. Never guarantee profits or loan approvals. ${FEEDBACK_CONTEXT_RULE}`,
        input: JSON.stringify({
          spokenQuestion: params.transcript,
          businessProfile: params.profile,
          financials: {
            totalIncome: params.financials.totalIncome,
            totalExpenses: params.financials.totalExpenses,
            netProfitOrLoss: params.financials.netProfitOrLoss,
          },
          previousEntrepreneurFeedback:
            params.previousFeedback && params.previousFeedback.length > 0 ? params.previousFeedback : undefined,
        }),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              spokenReply: { type: 'string', description: 'Concise 2-4 sentence spoken response for TTS.' },
              keyPoints: { type: 'array', items: { type: 'string' }, description: '2 to 3 short action points.' },
            },
            required: ['spokenReply', 'keyPoints'],
          },
        },
      }),
    { label: 'voice-ask' },
  );

  const raw = interaction.output_text?.trim();
  if (!raw) throw new Error('Empty voice reply from Gemini.');
  return JSON.parse(raw) as { spokenReply: string; keyPoints: string[] };
}

export async function transcribeAudio(params: {
  audioBase64: string;
  mimeType: string;
  language: 'en' | 'te';
}): Promise<string> {
  const audioAi = getAudioAiClient();
  const prompt =
    params.language === 'te'
      ? 'Transcribe this audio accurately in Telugu (తెలుగు) script. Return only the spoken transcript without extra commentary. If the audio is silent or unintelligible, return an empty string.'
      : 'Transcribe this audio accurately in English (or Telugu if spoken in Telugu). Return only the spoken transcript without extra commentary. If the audio is silent or unintelligible, return an empty string.';

  const { result: interaction } = await runWithRetryAndTimeout(
    (_attempt, model) =>
      audioAi.interactions.create({
        model,
        input: [
          {
            type: 'audio',
            data: params.audioBase64,
            mime_type: params.mimeType,
          },
          {
            type: 'text',
            text: prompt,
          },
        ],
        store: false,
      }),
    {
      label: 'voice-transcribe',
      models: [TRANSCRIBE_MODEL, TRANSCRIBE_MODEL, TRANSCRIBE_MODEL],
      timeoutMs: 30_000,
    },
  );

  return interaction.output_text?.trim() ?? '';
}

export async function synthesizeSpeech(params: {
  text: string;
  language: 'en' | 'te';
}): Promise<{ audioBase64: string; mimeType: string }> {
  const audioAi = getAudioAiClient();
  const cleanText = params.text.trim().slice(0, 3500);
  if (!cleanText) {
    throw new Error('No text provided for speech synthesis.');
  }

  const targetLang = params.language === 'te' ? 'te-IN' : 'en-IN';
  const style =
    params.language === 'te'
      ? 'Warm, clear, slow, natural everyday Telugu speaker explaining business advice to rural entrepreneurs'
      : 'Warm, clear, natural Indian English speaker explaining business advice simply';

  const { result: interaction } = await runWithRetryAndTimeout(
    (_attempt, model) =>
      audioAi.interactions.create({
        model,
        input: [
          {
            type: 'text',
            text: cleanText,
            annotations: [
              {
                type: 'speech_metadata',
                style,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: targetLang,
              voice: 'Kore',
            },
          ],
        },
        store: false,
      }),
    {
      label: 'voice-tts',
      models: [TTS_MODEL, TTS_MODEL],
      timeoutMs: 30_000,
    },
  );

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('Speech synthesis returned empty audio.');
  }
  return {
    audioBase64: audio.data,
    mimeType: audio.mime_type || 'audio/wav',
  };
}

export async function generateGroundedLocalMarketBrief(params: {
  village: string;
  district: string;
  state: string;
  category: string;
  language: 'en' | 'te';
}) {
  const ai = getAiClient();
  const langRule =
    params.language === 'te'
      ? SIMPLE_TELUGU_RULE
      : 'Write the brief in clear English.';

  const systemInstruction = [
    'You provide honest, verified hyper-local business context for rural Indian entrepreneurs.',
    langRule,
    'ONLY state facts supported by search results or general verified public rural market structures. Explicitly state when village-level real-time demand figures are unavailable and advise local customer observation.',
  ].join(' ');

  const prompt = `What are recent public MSME, agricultural/rural market trends, government support centers (DIC / NABARD / Rural Mart), and business demand considerations for a "${params.category}" micro-enterprise near ${params.village}, ${params.district} district, ${params.state}?`;

  // Attempt live Google Search grounding once (fast timeout so quota-limited search doesn't stall UI).
  try {
    const { result: interaction } = await runWithRetryAndTimeout(
      (_attempt, model) =>
        ai.interactions.create({
          model,
          system_instruction: systemInstruction,
          input: prompt,
          tools: [{ type: 'google_search' }],
          store: false,
        }),
      {
        label: 'market-brief-grounded',
        maxAttempts: 1,
        timeoutMs: GROUNDED_SEARCH_TIMEOUT_MS,
        models: [PRIMARY_TEXT_MODEL],
        shouldRetry: () => false,
      },
    );

    const sources: Array<{ url: string; title?: string }> = [];
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url && !sources.some((s) => s.url === ann.url)) {
                sources.push({ url: ann.url, title: ann.title });
              }
            }
          }
        }
      }
    }

    return {
      brief: interaction.output_text?.trim() || 'No grounded summary returned.',
      sources,
      searchGrounded: sources.length > 0,
      groundingNotice: null as string | null,
      retrievedAt: new Date().toISOString().slice(0, 10),
    };
  } catch (searchErr) {
    const searchMsg = (searchErr instanceof Error ? searchErr.message : String(searchErr)).toLowerCase();
    const isSearchTimeout = searchMsg.includes('timed out') || searchMsg.includes('timeout');
    const isQuota = isQuotaExceededError(searchErr);

    if (!isQuota && !isSearchTimeout) {
      throw searchErr;
    }

    console.warn(
      `[gemini] market-brief google_search unavailable (${isQuota ? 'quota-429' : 'timeout'}); falling back to real ungrounded Gemini brief.`,
    );

    // Honest fallback using real Gemini reasoning WITHOUT fabricated web links.
    const { result: fallbackInteraction } = await runWithRetryAndTimeout(
      (_attempt, model) =>
        ai.interactions.create({
          model,
          system_instruction: [
            systemInstruction,
            'Live web search is unavailable right now. Do NOT include invented URLs, recent news dates, or village-specific live statistics. Focus on established rural MSME support structures (DIC, NABARD, KVIC, Rural Mart) and practical local field checks.',
          ].join(' '),
          input: prompt,
          store: false,
        }),
      { label: 'market-brief-general', maxAttempts: 2, models: [PRIMARY_TEXT_MODEL, FALLBACK_TEXT_MODEL] },
    );

    return {
      brief: fallbackInteraction.output_text?.trim() || 'No market summary returned.',
      sources: [] as Array<{ url: string; title?: string }>,
      searchGrounded: false,
      groundingNotice: isQuota
        ? 'Live Google Search grounding is temporarily unavailable because the API search quota is reached (429). This brief was generated by Gemini using general rural MSME frameworks with no live web citations—verify current local prices and scheme circulars with your nearest DIC or NABARD office.'
        : 'Live Google Search grounding timed out or is currently rate-limited. This brief was generated by Gemini using general rural MSME frameworks with no live web citations—verify current local prices and scheme circulars with your nearest DIC or NABARD office.',
      retrievedAt: new Date().toISOString().slice(0, 10),
    };
  }
}

export async function generateConstructiveSkillFeedback(params: {
  skillTitle: string;
  scenarioPrompt: string;
  userResponse: string;
  language: 'en' | 'te';
}) {
  const ai = getAiClient();
  const langRule =
    params.language === 'te'
      ? `${SIMPLE_TELUGU_RULE} Keep the tone warm and encouraging.`
      : 'Respond in warm, encouraging, practical English.';

  const { result: interaction } = await runWithRetryAndTimeout(
    (_attempt, model) =>
      ai.interactions.create({
        model,
        system_instruction: `${langRule} You are an encouraging entrepreneurship coach. Never judge, label, or score the entrepreneur negatively. Give constructive strengths and 2 practical next tips.`,
        input: `Skill: ${params.skillTitle}\nScenario: ${params.scenarioPrompt}\nEntrepreneur's Response: ${params.userResponse}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              encouragement: { type: 'string' },
              practicalTips: { type: 'array', items: { type: 'string' } },
            },
            required: ['encouragement', 'practicalTips'],
          },
        },
      }),
    { label: 'skill-feedback' },
  );

  const raw = interaction.output_text?.trim();
  if (!raw) throw new Error('Empty skill feedback from Gemini.');
  return JSON.parse(raw) as { encouragement: string; practicalTips: string[] };
}

export async function generateStartBusinessAnalysis(params: {
  businessIdea: string;
  businessType: string;
  location: string;
  investmentBudgetInr: number;
  skillsOrExperience: string;
  language: 'en' | 'te';
  ragSources: Array<{ title: string; sourceName: string; excerpt: string; lastVerified: string }>;
  matchedSchemes: VerifiedSchemeSummary[];
}) {
  const ai = getAiClient();
  const langRule =
    params.language === 'te'
      ? SIMPLE_TELUGU_RULE
      : 'Write all text values in clear, practical, jargon-free English for a rural entrepreneur.';

  const systemInstruction = [
    'You are HopeSync Stage 1 (Start a Business) Planner for rural micro-entrepreneurs in India.',
    langRule,
    'Base scheme references strictly on verifiedGovernmentSchemes and retrievedKnowledgeChunks. Never invent fake government schemes, guaranteed profit figures, or fabricated local market statistics. Clearly frame financial breakdowns as planning estimates to validate locally.',
  ].join(' ');

  const { result: interaction } = await runWithRetryAndTimeout(
    (_attempt, model) =>
      ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: JSON.stringify(
          {
            businessIdea: params.businessIdea,
            businessType: params.businessType,
            location: params.location,
            plannedInvestmentINR: params.investmentBudgetInr,
            skillsOrExperience: params.skillsOrExperience || 'Not provided',
            retrievedKnowledgeChunks: params.ragSources.map((s) => ({
              title: s.title,
              sourceName: s.sourceName,
              excerpt: s.excerpt,
              lastVerified: s.lastVerified,
            })),
            verifiedGovernmentSchemes: params.matchedSchemes.map((s) => ({
              name: s.name,
              authority: s.authority,
              maxSupportAmount: s.maxSupportAmount,
              officialUrl: s.officialUrl,
              lastVerified: s.lastVerified,
            })),
          },
          null,
          2,
        ),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              planTitle: { type: 'string' },
              ideaAnalysis: { type: 'string' },
              opportunityHighlights: { type: 'array', items: { type: 'string' } },
              investmentPlan: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    item: { type: 'string' },
                    estimatedShareNote: { type: 'string' },
                    estimatedInr: { type: 'number' },
                  },
                  required: ['item', 'estimatedShareNote', 'estimatedInr'],
                },
              },
              requiredResources: { type: 'array', items: { type: 'string' } },
              potentialRisks: { type: 'array', items: { type: 'string' } },
              launchSteps: { type: 'array', items: { type: 'string' } },
              executiveSummary: { type: 'string' },
              disclaimer: { type: 'string' },
            },
            required: [
              'planTitle',
              'ideaAnalysis',
              'opportunityHighlights',
              'investmentPlan',
              'requiredResources',
              'potentialRisks',
              'launchSteps',
              'executiveSummary',
              'disclaimer',
            ],
          },
        },
      }),
    { label: 'start-business-plan', timeoutMs: 30_000 },
  );

  const raw = interaction.output_text?.trim();
  if (!raw) throw new Error('Empty business plan response from Gemini.');
  return JSON.parse(raw) as {
    planTitle: string;
    ideaAnalysis: string;
    opportunityHighlights: string[];
    investmentPlan: Array<{ item: string; estimatedShareNote: string; estimatedInr: number }>;
    requiredResources: string[];
    potentialRisks: string[];
    launchSteps: string[];
    executiveSummary: string;
    disclaimer: string;
  };
}

export async function generateDedicatedLossRecovery(params: {
  businessCategory: string;
  monthlyRevenue: number;
  monthlyExpenses: number;
  financialChallenges: string;
  customerDemand: string;
  existingProblems: string;
  language: 'en' | 'te';
  ragSources: Array<{ title: string; sourceName: string; excerpt: string; lastVerified: string }>;
}) {
  const ai = getAiClient();
  const net = params.monthlyRevenue - params.monthlyExpenses;
  const langRule =
    params.language === 'te'
      ? `${SIMPLE_TELUGU_RULE} Keep the tone calm, reassuring, and practical.`
      : 'Write all text fields in calm, practical, supportive English suitable for a rural micro-entrepreneur.';

  const systemInstruction = [
    'You are HopeSync Stage 3 Business Recovery Assistant helping rural entrepreneurs stabilize struggling businesses.',
    langRule,
    `Exact user-entered monthly position: Revenue ₹${params.monthlyRevenue}, Expenses ₹${params.monthlyExpenses}, Net ${net >= 0 ? 'Profit' : 'Loss'} ₹${Math.abs(net)}.`,
    'Never invent extra financial figures or promise guaranteed turnaround. Ground recommendations in the retrieved knowledge base chunks where relevant.',
  ].join(' ');

  const { result: interaction } = await runWithRetryAndTimeout(
    (_attempt, model) =>
      ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: JSON.stringify(
          {
            businessCategory: params.businessCategory,
            monthlyRevenueINR: params.monthlyRevenue,
            monthlyExpensesINR: params.monthlyExpenses,
            calculatedNetINR: net,
            mainFinancialChallenges: params.financialChallenges,
            customerDemandCondition: params.customerDemand,
            existingBusinessProblems: params.existingProblems,
            retrievedKnowledgeChunks: params.ragSources.map((s) => ({
              title: s.title,
              sourceName: s.sourceName,
              excerpt: s.excerpt,
              lastVerified: s.lastVerified,
            })),
          },
          null,
          2,
        ),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              problemIdentification: { type: 'string' },
              expenseAnalysis: { type: 'string' },
              riskAssessment: { type: 'array', items: { type: 'string' } },
              costManagementPlan: { type: 'array', items: { type: 'string' } },
              customerImprovementStrategy: { type: 'array', items: { type: 'string' } },
              alternativeRevenueOpportunities: { type: 'array', items: { type: 'string' } },
              stepByStepRecoveryPlan: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    dayRange: { type: 'string' },
                    title: { type: 'string' },
                    actionItem: { type: 'string' },
                    expectedImpact: { type: 'string' },
                  },
                  required: ['dayRange', 'title', 'actionItem', 'expectedImpact'],
                },
              },
              disclaimer: { type: 'string' },
            },
            required: [
              'problemIdentification',
              'expenseAnalysis',
              'riskAssessment',
              'costManagementPlan',
              'customerImprovementStrategy',
              'alternativeRevenueOpportunities',
              'stepByStepRecoveryPlan',
              'disclaimer',
            ],
          },
        },
      }),
    { label: 'stage3-dedicated-recovery', timeoutMs: 30_000 },
  );

  const raw = interaction.output_text?.trim();
  if (!raw) throw new Error('Empty recovery analysis from Gemini.');
  return JSON.parse(raw) as {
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
  };
}

export interface StartPlanPayload {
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

export interface LocalizableRagSource {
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

export async function localizeRagSourcesAndSchemes(params: {
  ragSources: LocalizableRagSource[];
  matchedSchemes: VerifiedSchemeSummary[];
  targetLanguage: 'en' | 'te';
}): Promise<{ ragSources: LocalizableRagSource[]; matchedSchemes: VerifiedSchemeSummary[] }> {
  if (params.ragSources.length === 0 && params.matchedSchemes.length === 0) {
    return { ragSources: params.ragSources, matchedSchemes: params.matchedSchemes };
  }

  const ai = getAiClient();
  const isTe = params.targetLanguage === 'te';
  const systemInstruction = isTe
    ? 'You are a precise bilingual translator for HopeSync rural business advisory. Translate ALL text fields of every RAG source (title, category, sourceName, excerpt) and every government scheme (name, authority, maxSupportAmount) into pure, natural Telugu Unicode script (తెలుగు, U+0C00–U+0C7F). NEVER mix Kannada or other Indic scripts. Translate English phrases in maxSupportAmount too (e.g., "Up to" -> "వరకు", "toolkit grant" -> "టూల్‌కిట్ గ్రాంట్", "loan at 5% interest" -> "5% వడ్డీతో రుణం", "lakh" -> "లక్షలు", "rural subsidy" -> "గ్రామీణ సబ్సిడీ", "Mfg" -> "తయారీ", "Service" -> "సేవ", "Tarun Plus" -> "తరుణ్ ప్లస్"). Preserve official acronyms in parentheses (e.g., PMMY, PMEGP, KVIC, MSME), exact ₹ amounts, percentages, numbers, dates, and URLs. Return arrays in the exact same order and length as the input.'
    : 'Translate ALL text fields of every RAG source (title, category, sourceName, excerpt) and every government scheme (name, authority, maxSupportAmount) into clear, natural English. Keep exact ₹ amounts, percentages, numbers, dates, and official acronyms accurate. Return arrays in the exact same order and length as the input.';

  const { result: interaction } = await runWithRetryAndTimeout(
    (_attempt, model) =>
      ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: JSON.stringify(
          {
            ragSources: params.ragSources.map((s) => ({
              title: s.title,
              category: s.category,
              sourceName: s.sourceName,
              excerpt: s.excerpt,
            })),
            matchedSchemes: params.matchedSchemes.map((s) => ({
              name: isTe && s.nameTe ? s.nameTe : s.name,
              authority: s.authority,
              maxSupportAmount: s.maxSupportAmount,
            })),
          },
          null,
          2,
        ),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              ragSources: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    category: { type: 'string' },
                    sourceName: { type: 'string' },
                    excerpt: { type: 'string' },
                  },
                  required: ['title', 'category', 'sourceName', 'excerpt'],
                },
              },
              matchedSchemes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    authority: { type: 'string' },
                    maxSupportAmount: { type: 'string' },
                  },
                  required: ['name', 'authority', 'maxSupportAmount'],
                },
              },
            },
            required: ['ragSources', 'matchedSchemes'],
          },
        },
      }),
    { label: 'localize-rag-schemes', timeoutMs: 25_000 },
  );

  const raw = interaction.output_text?.trim();
  if (!raw) throw new Error('Empty localization response from Gemini.');
  const parsed = JSON.parse(raw) as {
    ragSources: Array<{ title: string; category: string; sourceName: string; excerpt: string }>;
    matchedSchemes: Array<{ name: string; authority: string; maxSupportAmount: string }>;
  };

  return {
    ragSources: params.ragSources.map((orig, i) => {
      const tr = parsed.ragSources?.[i];
      if (!tr) return orig;
      return {
        ...orig,
        title: tr.title || orig.title,
        category: tr.category || orig.category,
        sourceName: tr.sourceName || orig.sourceName,
        excerpt: tr.excerpt || orig.excerpt,
      };
    }),
    matchedSchemes: params.matchedSchemes.map((orig, i) => {
      const tr = parsed.matchedSchemes?.[i];
      if (!tr) return orig;
      return {
        ...orig,
        name: tr.name || (isTe ? orig.nameTe || orig.name : orig.name),
        authority: tr.authority || orig.authority,
        maxSupportAmount: tr.maxSupportAmount || orig.maxSupportAmount,
      };
    }),
  };
}

export async function translateStartBundle(params: {
  plan: StartPlanPayload;
  ragSources: LocalizableRagSource[];
  matchedSchemes: VerifiedSchemeSummary[];
  targetLanguage: 'en' | 'te';
}): Promise<{
  plan: StartPlanPayload;
  ragSources: LocalizableRagSource[];
  matchedSchemes: VerifiedSchemeSummary[];
}> {
  const ai = getAiClient();
  const isTe = params.targetLanguage === 'te';
  const systemInstruction = isTe
    ? 'You are a precise bilingual translator for HopeSync rural business advisory. Translate EVERY single text field of plan (planTitle, ideaAnalysis, opportunityHighlights, investmentPlan[].item, investmentPlan[].estimatedShareNote, requiredResources, potentialRisks, launchSteps, executiveSummary, disclaimer), every ragSources item (title, category, sourceName, excerpt), and every matchedSchemes item (name, authority, maxSupportAmount) into pure, natural Telugu Unicode script (తెలుగు, U+0C00–U+0C7F). NEVER mix Kannada or other Indic scripts. Translate English words inside maxSupportAmount too (e.g., "Up to" -> "వరకు", "grant" -> "గ్రాంట్", "subsidy" -> "సబ్సిడీ", "interest" -> "వడ్డీ", "lakh" -> "లక్షలు", "Mfg" -> "తయారీ", "Service" -> "సేవ"). Do NOT leave sentences in English. Preserve exact ₹ numbers, investmentPlan[].estimatedInr numbers, percentages, dates, URLs, and official scheme acronyms (e.g., PMMY, PMEGP, MSME, KVIC, Udyam) where helpful. Keep array lengths and order identical to input.'
    : 'Translate EVERY single text field of plan, ragSources, and matchedSchemes into clear, natural English. Preserve exact ₹ numbers, investmentPlan[].estimatedInr numbers, percentages, dates, URLs, and official scheme acronyms. Keep array lengths and order identical to input.';

  const { result: interaction } = await runWithRetryAndTimeout(
    (_attempt, model) =>
      ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: JSON.stringify(
          {
            plan: params.plan,
            ragSources: params.ragSources.map((s) => ({
              title: s.title,
              category: s.category,
              sourceName: s.sourceName,
              excerpt: s.excerpt,
            })),
            matchedSchemes: params.matchedSchemes.map((s) => ({
              name: isTe && s.nameTe ? s.nameTe : s.name,
              authority: s.authority,
              maxSupportAmount: s.maxSupportAmount,
            })),
          },
          null,
          2,
        ),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              plan: {
                type: 'object',
                properties: {
                  planTitle: { type: 'string' },
                  ideaAnalysis: { type: 'string' },
                  opportunityHighlights: { type: 'array', items: { type: 'string' } },
                  investmentPlan: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        item: { type: 'string' },
                        estimatedShareNote: { type: 'string' },
                        estimatedInr: { type: 'number' },
                      },
                      required: ['item', 'estimatedShareNote', 'estimatedInr'],
                    },
                  },
                  requiredResources: { type: 'array', items: { type: 'string' } },
                  potentialRisks: { type: 'array', items: { type: 'string' } },
                  launchSteps: { type: 'array', items: { type: 'string' } },
                  executiveSummary: { type: 'string' },
                  disclaimer: { type: 'string' },
                },
                required: [
                  'planTitle',
                  'ideaAnalysis',
                  'opportunityHighlights',
                  'investmentPlan',
                  'requiredResources',
                  'potentialRisks',
                  'launchSteps',
                  'executiveSummary',
                  'disclaimer',
                ],
              },
              ragSources: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    category: { type: 'string' },
                    sourceName: { type: 'string' },
                    excerpt: { type: 'string' },
                  },
                  required: ['title', 'category', 'sourceName', 'excerpt'],
                },
              },
              matchedSchemes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    authority: { type: 'string' },
                    maxSupportAmount: { type: 'string' },
                  },
                  required: ['name', 'authority', 'maxSupportAmount'],
                },
              },
            },
            required: ['plan', 'ragSources', 'matchedSchemes'],
          },
        },
      }),
    { label: 'translate-start-bundle', timeoutMs: 35_000 },
  );

  const raw = interaction.output_text?.trim();
  if (!raw) throw new Error('Empty translation response from Gemini.');
  const parsed = JSON.parse(raw) as {
    plan: StartPlanPayload;
    ragSources: Array<{ title: string; category: string; sourceName: string; excerpt: string }>;
    matchedSchemes: Array<{ name: string; authority: string; maxSupportAmount: string }>;
  };

  return {
    plan: {
      ...parsed.plan,
      investmentPlan: (parsed.plan.investmentPlan ?? []).map((row, idx) => ({
        ...row,
        estimatedInr: params.plan.investmentPlan[idx]?.estimatedInr ?? row.estimatedInr,
      })),
    },
    ragSources: params.ragSources.map((orig, i) => {
      const tr = parsed.ragSources?.[i];
      if (!tr) return orig;
      return {
        ...orig,
        title: tr.title || orig.title,
        category: tr.category || orig.category,
        sourceName: tr.sourceName || orig.sourceName,
        excerpt: tr.excerpt || orig.excerpt,
      };
    }),
    matchedSchemes: params.matchedSchemes.map((orig, i) => {
      const tr = parsed.matchedSchemes?.[i];
      if (!tr) return orig;
      return {
        ...orig,
        name: tr.name || (isTe ? orig.nameTe || orig.name : orig.name),
        authority: tr.authority || orig.authority,
        maxSupportAmount: tr.maxSupportAmount || orig.maxSupportAmount,
      };
    }),
  };
}

export type SahayakScriptMode = 'en' | 'te' | 'te-roman';

export interface SahayakResponsePayload {
  directAnswer: string;
  requiredResources: string[];
  estimatedInvestmentNote: string;
  preparationSteps: string[];
  potentialRisks: string[];
  governmentSupport: string[];
  digitalAndRecordTips: string[];
  practicalNextSteps: string[];
  disclaimer: string;
}

export async function generateSahayakResponse(params: {
  question: string;
  topic: string;
  scriptMode: SahayakScriptMode;
  profileContext: Record<string, unknown> | null;
  financialContext: Record<string, unknown> | null;
  ragSources: Array<{ title: string; sourceName: string; excerpt: string; lastVerified: string }>;
  matchedSchemes: VerifiedSchemeSummary[];
  previousFeedback?: EntrepreneurFeedbackContextItem[];
}): Promise<SahayakResponsePayload> {
  const ai = getAiClient();
  const modeRule =
    params.scriptMode === 'te'
      ? SIMPLE_TELUGU_RULE
      : params.scriptMode === 'te-roman'
        ? 'CRITICAL: Write EVERY single JSON text field in clear, everyday Roman Telugu (Telugu language written naturally in English letters, e.g., "Meeru chinna dairy vyaparam modalupettalante..."). Keep English terms only for official acronyms (PMMY, PMEGP, UPI, MSME) and ₹ numbers.'
        : 'Write EVERY single JSON text field in clear, simple, jargon-free English for a rural micro-entrepreneur with basic digital experience.';
  const systemInstruction = [
    'You are HopeSync Sahayak — a friendly, practical rural business, financial literacy, government scheme, and digital assistance companion.',
    modeRule,
    'Use ONLY actual user profile and financial data provided; if missing, clearly say it is unavailable and never invent income, revenue, employees, or local statistics.',
    'Ground scheme mentions strictly in verifiedGovernmentSchemes and knowledge references strictly in retrievedKnowledgeChunks. Never guarantee loan approval or government scheme eligibility.',
    'Give honest, realistic planning estimates rather than guaranteed profits.',
    FEEDBACK_CONTEXT_RULE,
  ].join(' ');

  const { result: interaction } = await runWithRetryAndTimeout(
    (_attempt, model) =>
      ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: JSON.stringify(
          {
            topic: params.topic,
            question: params.question,
            businessProfile: params.profileContext ?? 'Not provided',
            financialRecords: params.financialContext ?? 'No financial records logged',
            previousEntrepreneurFeedback:
              params.previousFeedback && params.previousFeedback.length > 0 ? params.previousFeedback : undefined,
            retrievedKnowledgeChunks: params.ragSources.map((s) => ({
              title: s.title,
              sourceName: s.sourceName,
              excerpt: s.excerpt,
              lastVerified: s.lastVerified,
            })),
            verifiedGovernmentSchemes: params.matchedSchemes.map((s) => ({
              name: params.scriptMode === 'te' && s.nameTe ? s.nameTe : s.name,
              authority: s.authority,
              maxSupportAmount: s.maxSupportAmount,
              officialUrl: s.officialUrl,
              lastVerified: s.lastVerified,
            })),
          },
          null,
          2,
        ),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              directAnswer: { type: 'string' },
              requiredResources: { type: 'array', items: { type: 'string' } },
              estimatedInvestmentNote: { type: 'string' },
              preparationSteps: { type: 'array', items: { type: 'string' } },
              potentialRisks: { type: 'array', items: { type: 'string' } },
              governmentSupport: { type: 'array', items: { type: 'string' } },
              digitalAndRecordTips: { type: 'array', items: { type: 'string' } },
              practicalNextSteps: { type: 'array', items: { type: 'string' } },
              disclaimer: { type: 'string' },
            },
            required: [
              'directAnswer',
              'requiredResources',
              'estimatedInvestmentNote',
              'preparationSteps',
              'potentialRisks',
              'governmentSupport',
              'digitalAndRecordTips',
              'practicalNextSteps',
              'disclaimer',
            ],
          },
        },
      }),
    { label: 'hopesync-sahayak', timeoutMs: 30_000 },
  );

  const raw = interaction.output_text?.trim();
  if (!raw) throw new Error('Empty Sahayak response from Gemini.');
  return JSON.parse(raw) as SahayakResponsePayload;
}

export interface ProductQualityAiResult {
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

export async function analyzeProductQualityAndProfit(params: {
  productName: string;
  businessCategory: string;
  analysisMonth: string;
  stitchingQuality: string;
  fittingQuality: string;
  clothQuality: string;
  finishingQuality: string;
  customerFeedback: string;
  imageBase64?: string | null;
  imageMimeType?: string | null;
  metrics: {
    unitsSold: number;
    unitsUnsold: number;
    sellingPriceInr: number;
    materialCostPerUnitInr: number;
    labourCostPerUnitInr: number;
    otherExpensesInr: number;
    totalRevenueInr: number;
    soldMaterialCostInr: number;
    soldLabourCostInr: number;
    totalExpensesInr: number;
    unsoldInventoryValueInr: number;
    netProfitOrLossInr: number;
    profitMarginPct: number;
    isProfit: boolean;
  };
  language: 'en' | 'te';
}): Promise<ProductQualityAiResult> {
  const ai = getAiClient();
  const hasImage = Boolean(params.imageBase64 && params.imageMimeType);

  const langRule =
    params.language === 'te'
      ? SIMPLE_TELUGU_RULE
      : 'Write all text fields in clear, practical, jargon-free English for a rural micro-entrepreneur.';

  const imageRule = hasImage
    ? 'A product photo IS attached. Carefully inspect ONLY what is visibly present in the photo (stitching alignment, seam puckering, loose threads, finishing neatness, fabric texture/wrinkles, symmetry). Do not guess hidden defects or fabric composition not visible in the photo. Put visual findings in imageObservations and set imageAnalysisStatus to "analyzed".'
    : 'NO product photo was provided. You MUST set imageAnalysisStatus to "no_image_provided" and imageObservations to an empty array []. NEVER claim to have inspected an image or detected visual defects from a photo.';

  const systemInstruction = [
    'You are HopeSync Product Quality & Profit Analyzer for rural micro-entrepreneurs (such as tailoring shops, handloom weavers, dairy, bakery, and small manufacturing).',
    langRule,
    imageRule,
    'Use ONLY the exact backend-computed financial numbers provided in financialMetrics. NEVER recalculate or contradict them. Note clearly that unsoldInventoryValueInr is unsold stock value held separately from actual expenses.',
    'Give honest, practical quality improvements and customer satisfaction suggestions directly tied to the provided stitching, fitting, cloth quality, finishing, customer feedback, and profit/loss result.',
    'Score qualityScore realistically from 0 to 100 based on the reported quality notes, feedback, and (if attached) photo observations.',
  ].join(' ');

  const textPrompt = JSON.stringify(
    {
      productName: params.productName,
      businessCategory: params.businessCategory,
      analysisMonth: params.analysisMonth,
      reportedQuality: {
        stitching: params.stitchingQuality,
        fitting: params.fittingQuality,
        clothQuality: params.clothQuality,
        finishing: params.finishingQuality,
        customerFeedback: params.customerFeedback || 'No customer feedback provided',
      },
      hasAttachedProductImage: hasImage,
      financialMetrics: params.metrics,
    },
    null,
    2,
  );

  const inputPayload = hasImage
    ? [
        {
          type: 'image' as const,
          mime_type: params.imageMimeType as string,
          data: params.imageBase64 as string,
        },
        {
          type: 'text' as const,
          text: textPrompt,
        },
      ]
    : textPrompt;

  const { result: interaction } = await runWithRetryAndTimeout(
    (_attempt, model) =>
      ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: inputPayload,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              qualityScore: { type: 'integer' },
              qualityRating: {
                type: 'string',
                enum: ['excellent', 'good', 'needs_improvement', 'critical'],
              },
              imageAnalysisStatus: {
                type: 'string',
                enum: ['analyzed', 'no_image_provided'],
              },
              imageObservations: { type: 'array', items: { type: 'string' } },
              detectedQualityIssues: { type: 'array', items: { type: 'string' } },
              possibleSalesDropReasons: { type: 'array', items: { type: 'string' } },
              qualityImprovements: { type: 'array', items: { type: 'string' } },
              customerSatisfactionTips: { type: 'array', items: { type: 'string' } },
              financialInsights: { type: 'array', items: { type: 'string' } },
              summary: { type: 'string' },
              disclaimer: { type: 'string' },
            },
            required: [
              'qualityScore',
              'qualityRating',
              'imageAnalysisStatus',
              'imageObservations',
              'detectedQualityIssues',
              'possibleSalesDropReasons',
              'qualityImprovements',
              'customerSatisfactionTips',
              'financialInsights',
              'summary',
              'disclaimer',
            ],
          },
        },
      }),
    { label: 'product-quality-analyzer', timeoutMs: 35_000 },
  );

  const raw = interaction.output_text?.trim();
  if (!raw) throw new Error('Empty product quality analysis response from Gemini.');
  const parsed = JSON.parse(raw) as ProductQualityAiResult;

  // Enforce strict honesty invariants server-side regardless of model output.
  const clampedScore = Math.max(0, Math.min(100, Math.round(Number(parsed.qualityScore) || 0)));
  const safeRating: ProductQualityAiResult['qualityRating'] =
    parsed.qualityRating === 'excellent' ||
    parsed.qualityRating === 'good' ||
    parsed.qualityRating === 'needs_improvement' ||
    parsed.qualityRating === 'critical'
      ? parsed.qualityRating
      : clampedScore >= 80
        ? 'excellent'
        : clampedScore >= 60
          ? 'good'
          : clampedScore >= 40
            ? 'needs_improvement'
            : 'critical';

  return {
    ...parsed,
    qualityScore: clampedScore,
    qualityRating: safeRating,
    imageAnalysisStatus: hasImage ? 'analyzed' : 'no_image_provided',
    imageObservations: hasImage ? parsed.imageObservations ?? [] : [],
  };
}

export interface FinancialExplanationPayload {
  summaryHeadline: string;
  plainExplanation: string;
  identifiedProblems: string[];
  improvementActions: string[];
  predictionExplanation: string;
  disclaimer: string;
}

export async function explainFinancialAnalysis(params: {
  summary: Record<string, unknown>;
  profile: BusinessContextPayload | null;
  language: 'en' | 'te';
}): Promise<FinancialExplanationPayload> {
  const ai = getAiClient();
  const isTe = params.language === 'te';

  const systemInstruction = isTe
    ? `You are HopeSync's rural business financial explainer.
CRITICAL FINANCIAL ACCURACY RULES:
1. ALL financial numbers, totals, profit/loss/break-even status, profit margin %, daily averages, and working-day monthly predictions in the input were ALREADY calculated by our deterministic Python Decimal backend engine.
2. NEVER recalculate, modify, add, subtract, invent, or re-round ANY number. Repeat exact numbers from the input verbatim (including ₹ symbol and decimals if present).
3. Your ONLY job is to:
   - Explain what these verified numbers mean in simple everyday words.
   - Identify possible financial problems based on the verified expense breakdown, status, or margin.
   - Suggest 3–5 practical ways to improve business performance.
   - Explain the working-day monthly prediction (or explain that more recorded business days are needed if hasEnoughData is false).
4. ${SIMPLE_TELUGU_RULE}
5. Respond ONLY in JSON matching the required schema.`
    : `You are HopeSync's rural business financial explainer.
CRITICAL FINANCIAL ACCURACY RULES:
1. ALL financial numbers, totals, profit/loss/break-even status, profit margin %, daily averages, and working-day monthly predictions in the input were ALREADY calculated by our deterministic Python Decimal backend engine.
2. NEVER recalculate, modify, add, subtract, invent, or re-round ANY number. Repeat exact numbers from the input verbatim (including ₹ symbol and decimals if present).
3. Your ONLY job is to:
   - Explain what these verified numbers mean in plain, beginner-friendly English.
   - Identify possible financial problems based on the verified expense breakdown, status, or margin.
   - Suggest 3–5 practical ways to improve business performance.
   - Explain the working-day monthly prediction (or clearly state that at least 2 recorded business days are needed if hasEnoughData is false).
4. Respond ONLY in JSON matching the required schema.`;

  const { result: interaction } = await runWithRetryAndTimeout(
    (_attempt, model) =>
      ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: JSON.stringify(
          {
            businessProfile: params.profile
              ? {
                  businessName: params.profile.businessName,
                  category: params.profile.category,
                  village: params.profile.village,
                  district: params.profile.district,
                }
              : null,
            verifiedBackendCalculations: params.summary,
          },
          null,
          2,
        ),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summaryHeadline: { type: 'string' },
              plainExplanation: { type: 'string' },
              identifiedProblems: { type: 'array', items: { type: 'string' } },
              improvementActions: { type: 'array', items: { type: 'string' } },
              predictionExplanation: { type: 'string' },
              disclaimer: { type: 'string' },
            },
            required: [
              'summaryHeadline',
              'plainExplanation',
              'identifiedProblems',
              'improvementActions',
              'predictionExplanation',
              'disclaimer',
            ],
          },
        },
      }),
    { label: 'financial-explainer', timeoutMs: 25_000 },
  );

  const raw = interaction.output_text?.trim();
  if (!raw) throw new Error('Empty financial explanation response from Gemini.');
  return JSON.parse(raw) as FinancialExplanationPayload;
}
