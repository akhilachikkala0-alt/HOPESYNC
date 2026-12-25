import crypto from 'crypto';
import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  clearUserFinancialData,
  computeFinancialSummary,
  consumePasswordResetToken,
  createAuthSession,
  createEmailUser,
  createFinancialRecord,
  createPasswordResetToken,
  createProductQualityAnalysis,
  createSavedBusinessPlan,
  deleteFinancialRecord,
  deleteProductQualityAnalysis,
  deleteSavedBusinessPlan,
  ensureCatalogSeeded,
  findValidAuthSession,
  computeGuidanceFeedbackStats,
  createGuidanceFeedback,
  deleteGuidanceFeedback,
  getAdvisorMessagesForThread,
  getAiRecommendationByIdForUser,
  getAiRecommendationsForUser,
  getAllLoans,
  getAllSchemes,
  getAllSkillsWithUserProgress,
  getBusinessProfileByUserId,
  getFinancialRecordById,
  getFinancialRecordsForUser,
  getGuidanceFeedbackForUser,
  getImprovementPlansForUser,
  getLossRecordsForUser,
  getMarketReferences,
  getOrCreateUser,
  getProductQualityAnalysesForUser,
  getRecentAdvisorThreads,
  getRecentFeedbackContext,
  getSavedBusinessPlansForUser,
  getUserByEmail,
  getUserById,
  loadDemoWorkspaceForUser,
  revokeAuthSessionByHash,
  saveAdvisorMessage,
  saveAiRecommendationRecord,
  saveLossAnalysisAndPlans,
  saveUserLearningProgress,
  updateBusinessWorkingDays,
  updateFinancialRecord,
  updateGuidanceFeedback,
  updateImprovementPlanStatus,
  updateUserBusinessStage,
  updateUserSettings,
  upsertBusinessProfile,
} from './src/db/queries.ts';
import {
  REFRESH_COOKIE_NAME,
  REFRESH_TOKEN_TTL_MS,
  RESET_TOKEN_TTL_MS,
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  isValidEmail,
  normalizeEmail,
  parseCookies,
  sanitizeUser,
  signAccessToken,
  validatePasswordStrength,
  verifyPassword,
} from './src/lib/auth-security.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  analyzeProductQualityAndProfit,
  detectQuestionLanguage,
  explainFinancialAnalysis,
  extractGeminiErrorMessage,
  generateBusinessAdvice,
  generateConstructiveSkillFeedback,
  generateDedicatedLossRecovery,
  generateGroundedLocalMarketBrief,
  generateLossRecoveryAnalysis,
  generateSahayakResponse,
  generateStartBusinessAnalysis,
  generateVoiceAssistantReply,
  getMissingProfileFields,
  localizeRagSourcesAndSchemes,
  matchRelevantSchemes,
  synthesizeSpeech,
  transcribeAudio,
  translateStartBundle,
  type SahayakScriptMode,
} from './src/services/gemini.ts';
import {
  FinancialValidationError,
  validateTransactionWithPython,
} from './src/services/pythonFinance.ts';
import {
  calculateBusinessHealthScore,
  calculateFutureProjection,
  calculateWhatIfScenario,
  computeMonthlyProductSummaries,
  computeProductProfitMetrics,
  evaluateSchemeEligibility,
} from './src/services/tools.ts';
import {
  KB_CATEGORIES,
  deleteUserKnowledgeDocument,
  ensureKnowledgeBaseSeeded,
  extractTextFromPdfBase64,
  ingestKnowledgeDocument,
  listKnowledgeDocuments,
  searchKnowledgeBase,
  type RagSourceChunk,
} from './src/services/rag.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
const defaultJsonParser = express.json({ limit: '1mb' });
app.use((req, res, next) => {
  if (
    req.path === '/api/voice/transcribe' ||
    req.path === '/api/rag/ingest-file' ||
    req.path === '/api/product-quality/analyze'
  ) {
    next();
    return;
  }
  defaultJsonParser(req, res, next);
});

const ALLOWED_LANGUAGES = new Set(['en', 'te']);
const ALLOWED_RECORD_TYPES = new Set(['income', 'expense', 'savings']);
const ALLOWED_PLAN_STATUS = new Set(['pending', 'in_progress', 'completed']);

function resolveLang(req: express.Request | AuthRequest, fallback?: string | null): 'en' | 'te' {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const raw =
    body.language ??
    (body.scriptMode === 'te' ? 'te' : body.scriptMode === 'en' ? 'en' : undefined) ??
    (typeof req.query?.language === 'string' ? req.query.language : undefined) ??
    fallback;
  return raw === 'te' ? 'te' : 'en';
}

function tErr(lang: 'en' | 'te', en: string, te: string): string {
  return lang === 'te' ? te : en;
}

function localizeFinancialEngineError(lang: 'en' | 'te', message: string): string {
  if (lang !== 'te') return message;
  const lower = message.toLowerCase();
  if (lower.includes('duplicate')) {
    return 'ఇదే తేదీ, విభాగం మరియు మొత్తంతో మరో లెక్క ఇప్పటికే ఉంది.';
  }
  if (lower.includes('negative')) {
    return 'ఆదాయం లేదా ఖర్చు మొత్తం సున్నా కంటే తక్కువగా (నెగటివ్) ఉండకూడదు.';
  }
  if (lower.includes('working days')) {
    return 'నెలలో పని రోజులు 1 నుండి 31 మధ్య పూర్తి సంఖ్యగా ఉండాలి.';
  }
  if (lower.includes('yyyy-mm')) {
    return 'నెల ఫార్మాట్ YYYY-MM రూపంలో ఉండాలి.';
  }
  if (lower.includes('date')) {
    return 'దయచేసి సరైన తేదీని (YYYY-MM-DD) ఎంచుకోండి.';
  }
  if (lower.includes('amount')) {
    return 'దయచేసి సరైన మొత్తాన్ని (సున్నా కంటే ఎక్కువ) నమోదు చేయండి.';
  }
  if (lower.includes('category')) {
    return 'దయచేసి విభాగం పేరు నమోదు చేయండి.';
  }
  return message;
}

const authRateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

function authRateLimit(req: express.Request, res: express.Response, next: express.NextFunction) {
  const key = `${req.ip || 'unknown'}:${req.path}`;
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxAttempts = 60;
  const bucket = authRateLimitBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    authRateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
    next();
    return;
  }
  if (bucket.count >= maxAttempts) {
    res.status(429).json({ error: 'Too many authentication attempts. Please wait a few minutes and try again.' });
    return;
  }
  bucket.count += 1;
  next();
}

function isHttpsRequest(req: express.Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim().toLowerCase();
  const origin = String(req.headers.origin ?? '').toLowerCase();
  return req.secure || proto === 'https' || origin.startsWith('https://');
}

function setRefreshCookie(req: express.Request, res: express.Response, rawToken: string) {
  const maxAgeSec = Math.floor(REFRESH_TOKEN_TTL_MS / 1000);
  const parts = [
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'HttpOnly',
    'Path=/api/auth',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearRefreshCookie(req: express.Request, res: express.Response) {
  const parts = [
    `${REFRESH_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/api/auth',
    'Max-Age=0',
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function getAllowedHosts(req: express.Request): Set<string> {
  const hosts = new Set<string>();
  const forwardedHost = String(req.headers['x-forwarded-host'] ?? '').split(',')[0].trim();
  if (forwardedHost) hosts.add(forwardedHost);
  const host = String(req.headers.host ?? '').trim();
  if (host) hosts.add(host);
  if (process.env.APP_URL) {
    try {
      hosts.add(new URL(process.env.APP_URL).host);
    } catch {
      // Ignore invalid APP_URL
    }
  }
  return hosts;
}

function verifyCookieCsrf(req: express.Request): boolean {
  const origin = req.headers.origin;
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (getAllowedHosts(req).has(originHost)) return true;
      return false;
    } catch {
      return false;
    }
  }
  // Allow explicit non-navigation AJAX header when no Origin header is sent (same-origin / CLI)
  return req.headers['x-requested-with'] === 'XMLHttpRequest';
}

async function issueEmailSession(
  req: express.Request,
  res: express.Response,
  user: {
    id: number;
    uid: string;
    email: string;
    displayName: string | null;
    authProvider: string;
  },
) {
  const refreshToken = generateOpaqueToken();
  const tokenHash = hashOpaqueToken(refreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);
  await createAuthSession(user.id, tokenHash, expiresAt);
  setRefreshCookie(req, res, refreshToken);
  return signAccessToken(user);
}

async function resolveUser(req: AuthRequest) {
  if (req.user?.dbUserId) {
    const existing = await getUserById(req.user.dbUserId);
    if (existing) return existing;
  }
  const uid = req.user!.uid;
  const email = req.user!.email ?? '';
  const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
  const { user } = await getOrCreateUser(uid, email, name, {
    emailVerified: Boolean(req.user!.email_verified),
    authProvider: 'google',
  });
  return user;
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Unified Authentication Endpoints (Email/Password + Google Sync + JWT Refresh/Logout/Reset)
app.post('/api/auth/register', authRateLimit, async (req, res) => {
  try {
    const { fullName, email, password, confirmPassword } = req.body ?? {};
    const cleanName = String(fullName ?? '').trim();
    const cleanEmail = normalizeEmail(email);

    if (!cleanName || !cleanEmail || typeof password !== 'string' || typeof confirmPassword !== 'string') {
      res.status(400).json({ error: 'All fields (Full Name, Email, Password, Confirm Password) are required.' });
      return;
    }
    if (cleanName.length < 2 || cleanName.length > 100) {
      res.status(400).json({ error: 'Full Name must be between 2 and 100 characters.' });
      return;
    }
    if (!isValidEmail(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const passwordError = validatePasswordStrength(password);
    if (passwordError) {
      res.status(400).json({ error: passwordError });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Password and Confirm Password do not match.' });
      return;
    }

    const existing = await getUserByEmail(cleanEmail);
    if (existing) {
      res.status(409).json({
        error: 'An account with this email already exists. Please log in or use Continue with Google.',
      });
      return;
    }

    const passwordHash = await hashPassword(password);
    const created = await createEmailUser({
      uid: `local_${crypto.randomUUID()}`,
      email: cleanEmail,
      displayName: cleanName,
      passwordHash,
    });

    const accessToken = await issueEmailSession(req, res, created);
    res.status(201).json({
      message: 'Account created successfully.',
      accessToken,
      user: sanitizeUser(created),
    });
  } catch (error) {
    console.error('POST /api/auth/register failed:', error);
    res.status(500).json({ error: 'Unable to create your account right now. Please try again.' });
  }
});

app.post('/api/auth/login', authRateLimit, async (req, res) => {
  try {
    const { email, password } = req.body ?? {};
    const cleanEmail = normalizeEmail(email);

    if (!cleanEmail || typeof password !== 'string' || password.length === 0) {
      res.status(400).json({ error: 'Please enter both your email address and password.' });
      return;
    }
    if (!isValidEmail(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const user = await getUserByEmail(cleanEmail);
    const passwordOk = await verifyPassword(password, user?.passwordHash ?? null);

    if (!user || !user.passwordHash || !passwordOk) {
      res.status(401).json({
        error: 'Invalid email or password. If you signed up with Google, please use Continue with Google.',
      });
      return;
    }

    const accessToken = await issueEmailSession(req, res, user);
    res.json({
      accessToken,
      user: sanitizeUser(user),
    });
  } catch (error) {
    console.error('POST /api/auth/login failed:', error);
    res.status(500).json({ error: 'Unable to sign in right now. Please try again.' });
  }
});

app.post('/api/auth/google', authRateLimit, async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const headerToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : '';
    const bodyToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    const idToken = headerToken || bodyToken;

    if (!idToken) {
      res.status(401).json({ error: 'Missing Google ID token.' });
      return;
    }

    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.email) {
      res.status(400).json({ error: 'Google account did not provide an email address.' });
      return;
    }

    const { user, isNewUser } = await getOrCreateUser(
      decoded.uid,
      decoded.email,
      typeof decoded.name === 'string' ? decoded.name : undefined,
      { emailVerified: Boolean(decoded.email_verified), authProvider: 'google' },
    );
    const businessProfile = await getBusinessProfileByUserId(user.id);
    res.json({
      user: sanitizeUser(user),
      businessProfile,
      isNewUser,
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'ACCOUNT_EMAIL_CONFLICT') {
      res.status(409).json({
        error: 'An account with this email already exists. Please verify your email or log in with password.',
      });
      return;
    }
    console.error('POST /api/auth/google failed:', error);
    res.status(401).json({ error: 'Invalid or expired Google sign-in token.' });
  }
});

// Silent session check for initial app boot (avoids 401 console error when logged out)
app.get('/api/auth/session', async (req, res) => {
  if (!verifyCookieCsrf(req)) {
    res.json({ authenticated: false, accessToken: null, user: null });
    return;
  }
  try {
    const cookies = parseCookies(req.headers.cookie);
    const rawRefresh = cookies[REFRESH_COOKIE_NAME];
    if (!rawRefresh) {
      res.json({ authenticated: false, accessToken: null, user: null });
      return;
    }

    const tokenHash = hashOpaqueToken(rawRefresh);
    const session = await findValidAuthSession(tokenHash);
    if (!session) {
      clearRefreshCookie(req, res);
      res.json({ authenticated: false, accessToken: null, user: null });
      return;
    }

    const user = await getUserById(session.userId);
    if (!user) {
      await revokeAuthSessionByHash(tokenHash);
      clearRefreshCookie(req, res);
      res.json({ authenticated: false, accessToken: null, user: null });
      return;
    }

    // Rotate refresh token on restore
    await revokeAuthSessionByHash(tokenHash);
    const accessToken = await issueEmailSession(req, res, user);
    res.json({
      authenticated: true,
      accessToken,
      user: sanitizeUser(user),
    });
  } catch (error) {
    console.error('GET /api/auth/session failed:', error);
    res.json({ authenticated: false, accessToken: null, user: null });
  }
});

app.post('/api/auth/refresh', async (req, res) => {
  if (!verifyCookieCsrf(req)) {
    res.status(403).json({ error: 'Cross-site refresh request blocked.' });
    return;
  }
  try {
    const cookies = parseCookies(req.headers.cookie);
    const rawRefresh = cookies[REFRESH_COOKIE_NAME];
    if (!rawRefresh) {
      res.status(401).json({ error: 'No active session cookie found.' });
      return;
    }

    const tokenHash = hashOpaqueToken(rawRefresh);
    const session = await findValidAuthSession(tokenHash);
    if (!session) {
      clearRefreshCookie(req, res);
      res.status(401).json({ error: 'Refresh session expired or revoked.' });
      return;
    }

    const user = await getUserById(session.userId);
    if (!user) {
      await revokeAuthSessionByHash(tokenHash);
      clearRefreshCookie(req, res);
      res.status(401).json({ error: 'Account not found.' });
      return;
    }

    // Rotate refresh token on every use
    await revokeAuthSessionByHash(tokenHash);
    const accessToken = await issueEmailSession(req, res, user);
    res.json({
      accessToken,
      user: sanitizeUser(user),
    });
  } catch (error) {
    console.error('POST /api/auth/refresh failed:', error);
    res.status(500).json({ error: 'Failed to refresh session.' });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const rawRefresh = cookies[REFRESH_COOKIE_NAME];
    if (rawRefresh) {
      await revokeAuthSessionByHash(hashOpaqueToken(rawRefresh));
    }
    clearRefreshCookie(req, res);
    res.json({ loggedOut: true });
  } catch (error) {
    console.error('POST /api/auth/logout failed:', error);
    clearRefreshCookie(req, res);
    res.json({ loggedOut: true });
  }
});

app.post('/api/auth/forgot-password', authRateLimit, async (req, res) => {
  try {
    const cleanEmail = normalizeEmail(req.body?.email);
    if (!isValidEmail(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const user = await getUserByEmail(cleanEmail);
    let devResetToken: string | undefined;

    if (user) {
      const rawToken = generateOpaqueToken();
      const tokenHash = hashOpaqueToken(rawToken);
      const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
      await createPasswordResetToken(user.id, tokenHash, expiresAt);

      if (process.env.NODE_ENV !== 'production') {
        devResetToken = rawToken;
        console.info(`[auth/forgot-password] One-time reset token created for ${cleanEmail} (expires in 30m)`);
      }
    }

    res.json({
      message:
        'If an account exists for this email address, a one-time password reset token has been generated (valid for 30 minutes).',
      ...(devResetToken ? { devResetToken } : {}),
    });
  } catch (error) {
    console.error('POST /api/auth/forgot-password failed:', error);
    res.status(500).json({ error: 'Unable to process password reset request right now.' });
  }
});

app.post('/api/auth/reset-password', authRateLimit, async (req, res) => {
  try {
    const { token, password, confirmPassword } = req.body ?? {};
    const cleanToken = String(token ?? '').trim();
    if (!cleanToken) {
      res.status(400).json({ error: 'Reset token is required.' });
      return;
    }
    if (typeof password !== 'string' || typeof confirmPassword !== 'string') {
      res.status(400).json({ error: 'New password and confirmation are required.' });
      return;
    }
    const passwordError = validatePasswordStrength(password);
    if (passwordError) {
      res.status(400).json({ error: passwordError });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'New password and confirmation do not match.' });
      return;
    }

    const newHash = await hashPassword(password);
    const updatedUser = await consumePasswordResetToken(hashOpaqueToken(cleanToken), newHash);
    if (!updatedUser) {
      res.status(400).json({ error: 'Invalid, expired, or already used password reset token.' });
      return;
    }

    clearRefreshCookie(req, res);
    res.json({ message: 'Your password has been reset. Please log in with your new password.' });
  } catch (error) {
    console.error('POST /api/auth/reset-password failed:', error);
    res.status(500).json({ error: 'Unable to reset password right now.' });
  }
});

// User profile & settings
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const businessProfile = await getBusinessProfileByUserId(user.id);
    res.json({ user: sanitizeUser(user), businessProfile });
  } catch (error) {
    console.error('GET /api/me failed:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load account.' });
  }
});

app.patch('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { preferredLanguage, voiceConsentGranted, displayName } = req.body ?? {};
    const updates: { preferredLanguage?: string; voiceConsentGranted?: boolean; displayName?: string } = {};
    if (typeof preferredLanguage === 'string' && ALLOWED_LANGUAGES.has(preferredLanguage)) {
      updates.preferredLanguage = preferredLanguage;
    }
    if (typeof voiceConsentGranted === 'boolean') {
      updates.voiceConsentGranted = voiceConsentGranted;
    }
    if (typeof displayName === 'string' && displayName.trim().length > 0) {
      updates.displayName = displayName.trim().slice(0, 80);
    }
    const updated = await updateUserSettings(user.id, updates);
    res.json({ user: sanitizeUser(updated) });
  } catch (error) {
    console.error('PATCH /api/me failed:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update settings.' });
  }
});

// Business profile
app.get('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const profile = await getBusinessProfileByUserId(user.id);
    res.json({ profile });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to fetch business profile.' });
  }
});

app.put('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const body = req.body ?? {};
    const entrepreneurName = String(body.entrepreneurName ?? '').trim();
    const village = String(body.village ?? '').trim();
    const district = String(body.district ?? '').trim();
    const state = String(body.state ?? 'Andhra Pradesh').trim() || 'Andhra Pradesh';
    const businessName = String(body.businessName ?? '').trim();
    const category = String(body.category ?? '').trim();
    const goals = String(body.goals ?? '').trim();

    const lang = resolveLang(req, user.preferredLanguage);
    if (!entrepreneurName || !village || !district || !businessName || !category || !goals) {
      res.status(400).json({
        error: tErr(
          lang,
          'Please fill in all required business profile fields.',
          'దయచేసి వ్యాపార ప్రొఫైల్‌లో అవసరమైన అన్ని వివరాలు నింపండి.',
        ),
      });
      return;
    }

    const experienceYears = Math.max(0, Math.min(70, Number(body.experienceYears) || 0));
    const startingBudget = Math.max(0, Number(body.startingBudget) || 0);
    const employeeCount = Math.max(1, Math.min(500, Number(body.employeeCount) || 1));
    const monthlyTargetRevenue = Math.max(0, Number(body.monthlyTargetRevenue) || 0);
    const monthlySavingsGoal = Math.max(0, Number(body.monthlySavingsGoal) || 0);

    const profile = await upsertBusinessProfile(user.id, {
      entrepreneurName: entrepreneurName.slice(0, 120),
      village: village.slice(0, 120),
      district: district.slice(0, 120),
      state: state.slice(0, 80),
      businessName: businessName.slice(0, 150),
      category: category.slice(0, 100),
      experienceYears,
      startingBudget,
      employeeCount,
      monthlyTargetRevenue,
      monthlySavingsGoal,
      goals: goals.slice(0, 1000),
      isDemo: false,
    });
    res.json({ profile });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to save business profile.' });
  }
});

// Explicit Demo Mode controls
app.post('/api/demo/load', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const result = await loadDemoWorkspaceForUser(user.id);
    res.json({ loaded: true, ...result });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load demo mode.' });
  }
});

app.post('/api/demo/clear', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    await clearUserFinancialData(user.id);
    res.json({ cleared: true });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to clear workspace data.' });
  }
});

// Financial Management (100% deterministic Python Decimal backend engine)
function parseWorkingDaysParam(raw: unknown, fallback: number): number {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 1 || num > 31) {
    throw new FinancialValidationError('Expected working days must be a whole number between 1 and 31.');
  }
  return num;
}

function parseTargetMonthParam(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\d{4}-\d{2}$/.test(trimmed)) {
    throw new FinancialValidationError('Month must use YYYY-MM format.');
  }
  return trimmed;
}

app.get('/api/financials', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const [profile, records] = await Promise.all([
      getBusinessProfileByUserId(user.id),
      getFinancialRecordsForUser(user.id),
    ]);
    const defaultWorkingDays = profile?.expectedWorkingDays ?? 26;
    const expectedWorkingDays = parseWorkingDaysParam(req.query.workingDays, defaultWorkingDays);
    const targetMonth = parseTargetMonthParam(req.query.month);
    const summary = await computeFinancialSummary(records, {
      expectedWorkingDays,
      targetMonth,
    });
    res.json({ records, summary, expectedWorkingDays });
  } catch (error) {
    const lang = resolveLang(req);
    if (error instanceof FinancialValidationError) {
      res.status(400).json({ error: localizeFinancialEngineError(lang, error.message) });
      return;
    }
    res.status(500).json({
      error:
        error instanceof Error
          ? error.message
          : tErr(lang, 'Failed to fetch financials.', 'ఆర్థిక లెక్కలు లోడ్ చేయలేకపోయాము.'),
    });
  }
});

app.patch('/api/financials/working-days', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const expectedWorkingDays = parseWorkingDaysParam(req.body?.expectedWorkingDays, 26);
    const targetMonth = parseTargetMonthParam(req.body?.month);
    await updateBusinessWorkingDays(user.id, expectedWorkingDays);
    const records = await getFinancialRecordsForUser(user.id);
    const summary = await computeFinancialSummary(records, {
      expectedWorkingDays,
      targetMonth,
    });
    res.json({ expectedWorkingDays, summary });
  } catch (error) {
    const lang = resolveLang(req);
    if (error instanceof FinancialValidationError) {
      res.status(400).json({ error: localizeFinancialEngineError(lang, error.message) });
      return;
    }
    res.status(500).json({
      error:
        error instanceof Error
          ? error.message
          : tErr(lang, 'Failed to update working days.', 'పని రోజులను సేవ్ చేయలేకపోయాము.'),
    });
  }
});

app.post('/api/financials', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const [profile, existingRecords] = await Promise.all([
      getBusinessProfileByUserId(user.id),
      getFinancialRecordsForUser(user.id),
    ]);
    const { recordType, category, amount, description, recordDate, workingDays, month } = req.body ?? {};

    const validated = await validateTransactionWithPython(
      {
        recordType: String(recordType ?? ''),
        category: String(category ?? ''),
        amount: amount === undefined || amount === null ? '' : String(amount),
        description: String(description ?? ''),
        recordDate: String(recordDate ?? ''),
      },
      existingRecords.map((r) => ({
        id: r.id,
        recordType: r.recordType,
        category: r.category,
        amount: r.amountDecimal ?? String(r.amount),
        description: r.description,
        recordDate: r.recordDate,
      })),
      { allowZeroAmount: false },
    );

    const record = await createFinancialRecord(user.id, {
      businessId: profile?.id ?? null,
      recordType: validated.recordType,
      category: validated.category,
      amount: validated.amount,
      description: validated.description,
      recordDate: validated.recordDate,
    });

    const records = await getFinancialRecordsForUser(user.id);
    const expectedWorkingDays = parseWorkingDaysParam(workingDays, profile?.expectedWorkingDays ?? 26);
    const targetMonth = parseTargetMonthParam(month);
    const summary = await computeFinancialSummary(records, {
      expectedWorkingDays,
      targetMonth,
    });

    res.status(201).json({ record, records, summary });
  } catch (error) {
    const lang = resolveLang(req);
    if (error instanceof FinancialValidationError) {
      const isDuplicate = error.message.toLowerCase().includes('duplicate');
      res.status(isDuplicate ? 409 : 400).json({ error: localizeFinancialEngineError(lang, error.message) });
      return;
    }
    res.status(500).json({
      error:
        error instanceof Error
          ? error.message
          : tErr(lang, 'Failed to add financial record.', 'కొత్త ఆర్థిక లెక్క నమోదు కాలేదు.'),
    });
  }
});

async function handleUpdateFinancialRecord(req: AuthRequest, res: express.Response) {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params.id);
    const lang = resolveLang(req, user.preferredLanguage);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: tErr(lang, 'Invalid record ID.', 'తప్పు రికార్డ్ ID.') });
      return;
    }
    const existing = await getFinancialRecordById(user.id, id);
    if (!existing) {
      res.status(404).json({
        error: tErr(lang, 'Financial record not found.', 'ఆర్థిక రికార్డ్ కనిపించలేదు.'),
      });
      return;
    }

    const [profile, existingRecords] = await Promise.all([
      getBusinessProfileByUserId(user.id),
      getFinancialRecordsForUser(user.id),
    ]);

    const body = req.body ?? {};
    const validated = await validateTransactionWithPython(
      {
        recordType: String(body.recordType ?? existing.recordType),
        category: String(body.category ?? existing.category),
        amount:
          body.amount === undefined || body.amount === null
            ? existing.amountDecimal ?? String(existing.amount)
            : String(body.amount),
        description: String(body.description ?? existing.description),
        recordDate: String(body.recordDate ?? existing.recordDate),
      },
      existingRecords.map((r) => ({
        id: r.id,
        recordType: r.recordType,
        category: r.category,
        amount: r.amountDecimal ?? String(r.amount),
        description: r.description,
        recordDate: r.recordDate,
      })),
      { excludeId: id, allowZeroAmount: false },
    );

    const updated = await updateFinancialRecord(user.id, id, {
      recordType: validated.recordType,
      category: validated.category,
      amount: validated.amount,
      description: validated.description,
      recordDate: validated.recordDate,
    });

    const records = await getFinancialRecordsForUser(user.id);
    const expectedWorkingDays = parseWorkingDaysParam(body.workingDays, profile?.expectedWorkingDays ?? 26);
    const targetMonth = parseTargetMonthParam(body.month);
    const summary = await computeFinancialSummary(records, {
      expectedWorkingDays,
      targetMonth,
    });

    res.json({ record: updated, records, summary });
  } catch (error) {
    const lang = resolveLang(req);
    if (error instanceof FinancialValidationError) {
      const isDuplicate = error.message.toLowerCase().includes('duplicate');
      res.status(isDuplicate ? 409 : 400).json({ error: localizeFinancialEngineError(lang, error.message) });
      return;
    }
    res.status(500).json({
      error:
        error instanceof Error
          ? error.message
          : tErr(lang, 'Failed to update financial record.', 'ఆర్థిక రికార్డ్ మార్చలేకపోయాము.'),
    });
  }
}

app.put('/api/financials/:id', requireAuth, handleUpdateFinancialRecord);
app.patch('/api/financials/:id', requireAuth, handleUpdateFinancialRecord);

app.delete('/api/financials/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params.id);
    const lang = resolveLang(req, user.preferredLanguage);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: tErr(lang, 'Invalid record ID.', 'తప్పు రికార్డ్ ID.') });
      return;
    }
    const deleted = await deleteFinancialRecord(user.id, id);
    if (!deleted) {
      res.status(404).json({
        error: tErr(lang, 'Financial record not found.', 'ఆర్థిక రికార్డ్ కనిపించలేదు.'),
      });
      return;
    }
    const [profile, records] = await Promise.all([
      getBusinessProfileByUserId(user.id),
      getFinancialRecordsForUser(user.id),
    ]);
    const expectedWorkingDays = parseWorkingDaysParam(
      req.query.workingDays,
      profile?.expectedWorkingDays ?? 26,
    );
    const targetMonth = parseTargetMonthParam(req.query.month);
    const summary = await computeFinancialSummary(records, {
      expectedWorkingDays,
      targetMonth,
    });
    res.json({ deleted: true, records, summary });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete record.' });
  }
});

// Read-only AI explanation of deterministic Python-calculated financial summary
app.post('/api/financials/explain', requireAuth, async (req: AuthRequest, res) => {
  let lockKey: string | null = null;
  try {
    const user = await resolveUser(req);
    const { workingDays, month } = req.body ?? {};
    const lang = resolveLang(req, user.preferredLanguage);

    lockKey = `${user.id}:financial-explain`;
    if (activeAiRequests.has(lockKey)) {
      res.status(429).json({
        error:
          lang === 'te'
            ? 'మునుపటి వివరణ ఇంకా సిద్ధమవుతోంది. దయచేసి కొద్దిసేపు ఆగండి.'
            : 'Your previous financial explanation is still being generated. Please wait.',
      });
      return;
    }
    activeAiRequests.add(lockKey);

    const [profile, records] = await Promise.all([
      getBusinessProfileByUserId(user.id),
      getFinancialRecordsForUser(user.id),
    ]);
    const expectedWorkingDays = parseWorkingDaysParam(workingDays, profile?.expectedWorkingDays ?? 26);
    const targetMonth = parseTargetMonthParam(month);
    const summary = await computeFinancialSummary(records, {
      expectedWorkingDays,
      targetMonth,
    });

    if (!summary.hasFinancialRecords) {
      res.status(400).json({
        error:
          lang === 'te'
            ? 'వివరణ ఇవ్వడానికి ముందుగా కనీసం ఒక ఆదాయం లేదా ఖర్చు నమోదు చేయండి.'
            : 'Please add at least one income or expense record before requesting an explanation.',
      });
      return;
    }

    const explanation = await explainFinancialAnalysis({
      summary: summary as unknown as Record<string, unknown>,
      profile,
      language: lang,
    });

    res.json({ summary, explanation, language: lang });
  } catch (error) {
    if (error instanceof FinancialValidationError) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.status(mapGeminiHttpStatus(error)).json({ error: extractGeminiErrorMessage(error) });
  } finally {
    if (lockKey) activeAiRequests.delete(lockKey);
  }
});

// Prevent duplicate concurrent Gemini calls from the same user/module.
const activeAiRequests = new Set<string>();

function mapGeminiHttpStatus(error: unknown): number {
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  if (msg.includes('429') || msg.includes('resource_exhausted')) return 429;
  if (msg.includes('503') || msg.includes('unavailable') || msg.includes('high demand') || msg.includes('overloaded')) {
    return 503;
  }
  if (msg.includes('timed out') || msg.includes('timeout')) return 504;
  return 502;
}

// Helper to emit SSE stage events for real-time AI Analysis Visualizer
function sendSseEvent(res: express.Response, payload: unknown) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

// Module 2 + Module 11: AI Business Advisor with real workflow stage streaming
app.post('/api/ai/advisor/stream', requireAuth, async (req: AuthRequest, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  let lockKey: string | null = null;
  try {
    const user = await resolveUser(req);
    lockKey = `${user.id}:advisor`;
    if (activeAiRequests.has(lockKey)) {
      sendSseEvent(res, {
        type: 'error',
        stage: 1,
        message: 'An AI Business Advisor request is already running. Please wait for it to finish.',
      });
      res.end();
      return;
    }
    activeAiRequests.add(lockKey);

    const {
      question,
      focusArea = 'General Business Growth',
      threadId: incomingThreadId,
      stage: incomingStage,
    } = req.body ?? {};
    const cleanQuestion = String(question ?? '').trim();
    const uiLang = resolveLang(req, user.preferredLanguage);
    const langDetection = detectQuestionLanguage(cleanQuestion, uiLang);
    // When Telugu mode is selected in the UI, ALWAYS respond in Telugu (never flip back to English).
    const detectedLang: 'en' | 'te' = uiLang === 'te' ? 'te' : langDetection.language;
    const threadId =
      typeof incomingThreadId === 'string' && incomingThreadId.trim().length >= 4
        ? incomingThreadId.trim().slice(0, 80)
        : `thread-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

    if (cleanQuestion.length < 3) {
      sendSseEvent(res, {
        type: 'error',
        stage: 1,
        message: tErr(
          uiLang,
          'Please enter a clear question (at least 3 characters).',
          'దయచేసి స్పష్టమైన ప్రశ్న రాయండి (కనీసం 3 అక్షరాలు).',
        ),
      });
      res.end();
      return;
    }

    // Stage 1: User Input Received (preserve original language verbatim)
    const isTeAdvisor = detectedLang === 'te';
    sendSseEvent(res, {
      type: 'stage',
      stage: 1,
      status: 'completed',
      summary: isTeAdvisor
        ? `మీ ప్రశ్న తెలుగులో అందింది (${cleanQuestion.length} అక్షరాలు).`
        : langDetection.isMixed
          ? `Question received in Telugu with English business terms (${cleanQuestion.length} chars) — response will match Telugu.`
          : `Question received in English (${cleanQuestion.length} chars) under ${focusArea} — saved verbatim.`,
    });

    // Stage 2: Business Data Collected
    sendSseEvent(res, {
      type: 'stage',
      stage: 2,
      status: 'running',
      summary: isTeAdvisor
        ? 'మీ వ్యాపార ప్రొఫైల్ మరియు ఆర్థిక లెక్కలను తీసుకుంటున్నాము...'
        : 'Fetching saved business profile and ledger records from PostgreSQL...',
    });
    const [profile, records] = await Promise.all([
      getBusinessProfileByUserId(user.id),
      getFinancialRecordsForUser(user.id),
    ]);
    sendSseEvent(res, {
      type: 'stage',
      stage: 2,
      status: 'completed',
      summary: isTeAdvisor
        ? profile
          ? `${profile.businessName} ప్రొఫైల్ మరియు ${records.length} ఆర్థిక లెక్కలు లోడ్ అయ్యాయి.`
          : `ఇంకా వ్యాపార ప్రొఫైల్ లేదు; ${records.length} ఆర్థిక లెక్కలు కనిపించాయి.`
        : profile
          ? `Loaded profile for ${profile.businessName} (${profile.category} · ${profile.village}, ${profile.district}) and ${records.length} financial record(s).`
          : `No business profile saved yet; found ${records.length} financial record(s).`,
    });

    // Stage 3: Data Validation
    sendSseEvent(res, {
      type: 'stage',
      stage: 3,
      status: 'running',
      summary: isTeAdvisor
        ? 'ప్రొఫైల్ మరియు ఆర్థిక వివరాలను తనిఖీ చేస్తున్నాము...'
        : 'Checking profile completeness and financial record availability...',
    });
    const missingProfileFields = getMissingProfileFields(profile);
    const validationIssues: string[] = [];
    if (!profile) {
      validationIssues.push(
        isTeAdvisor
          ? 'వ్యాపార ప్రొఫైల్ సేవ్ కాలేదు (సాధారణ సలహా మోడ్)'
          : 'Business profile not saved (general guidance mode)',
      );
    } else if (missingProfileFields.length > 0) {
      validationIssues.push(
        isTeAdvisor
          ? 'కొన్ని ప్రొఫైల్ వివరాలు ఇంకా నింపలేదు'
          : `Missing profile fields: ${missingProfileFields.join(', ')}`,
      );
    }
    if (records.length === 0) {
      validationIssues.push(
        isTeAdvisor
          ? 'ఇంకా ఆర్థిక లెక్కలు నమోదు కాలేదు'
          : 'No financial ledger records yet (not treated as ₹0 income)',
      );
    }
    sendSseEvent(res, {
      type: 'stage',
      stage: 3,
      status: 'completed',
      summary:
        validationIssues.length === 0
          ? isTeAdvisor
            ? 'వ్యాపార ప్రొఫైల్ మరియు ఆర్థిక లెక్కలు సరిగ్గా ఉన్నాయి.'
            : 'Business profile and financial records verified cleanly.'
          : isTeAdvisor
            ? `గమనిక: ${validationIssues.join('; ')}.`
            : `Checks completed with notes: ${validationIssues.join('; ')}.`,
    });

    // Stage 4: Financial Analysis (never treat missing records as ₹0 income)
    sendSseEvent(res, {
      type: 'stage',
      stage: 4,
      status: 'running',
      summary: isTeAdvisor
        ? 'లాభం = మొత్తం ఆదాయం - మొత్తం ఖర్చులు లెక్కిస్తున్నాము...'
        : 'Computing Profit = Total Income - Total Expenses...',
    });
    const financials = await computeFinancialSummary(records);
    const hasFinancialRecords = financials.hasFinancialRecords;
    sendSseEvent(res, {
      type: 'stage',
      stage: 4,
      status: 'completed',
      summary: isTeAdvisor
        ? hasFinancialRecords
          ? `ఆదాయం ₹${financials.totalIncome.toLocaleString('en-IN')} · ఖర్చులు ₹${financials.totalExpenses.toLocaleString('en-IN')} · నికర ${financials.isProfit ? 'లాభం' : 'నష్టం'} ₹${Math.abs(financials.netProfitOrLoss).toLocaleString('en-IN')} (${financials.recordCount} లెక్కలు)`
          : 'ఇంకా ఆర్థిక లెక్కలు నమోదు చేయలేదు.'
        : hasFinancialRecords
          ? `Income ₹${financials.totalIncome.toLocaleString('en-IN')} · Expenses ₹${financials.totalExpenses.toLocaleString('en-IN')} · Net ${financials.isProfit ? 'Profit' : 'Loss'} ₹${Math.abs(financials.netProfitOrLoss).toLocaleString('en-IN')} (${financials.recordCount} records)`
          : 'Financial records unavailable — no entries logged yet (not treated as ₹0 income or profit).',
    });

    // Stage 5: Possible Problem Identification
    sendSseEvent(res, {
      type: 'stage',
      stage: 5,
      status: 'running',
      summary: isTeAdvisor
        ? 'ఎక్కువ ఖర్చులు మరియు ఆదాయ లోటును పరిశీలిస్తున్నాము...'
        : 'Scanning expense concentration and revenue target gap...',
    });
    const topExpense = financials.expenseBreakdown[0];
    const problemSummary = isTeAdvisor
      ? !hasFinancialRecords
        ? 'ఆర్థిక లెక్కలు లేనందున నష్ట తనిఖీని దాటేశాము.'
        : !financials.isProfit
          ? `నికర నష్టం ₹${Math.abs(financials.netProfitOrLoss).toLocaleString('en-IN')} కనిపించింది.`
          : topExpense
            ? `ఎక్కువ ఖర్చు: ₹${topExpense.amount.toLocaleString('en-IN')}.`
            : 'ఆదాయం నమోదైంది, కానీ ఇంకా ఖర్చులు నమోదు కాలేదు.'
      : !hasFinancialRecords
        ? 'Skipped numeric loss check because no financial records are logged yet.'
        : !financials.isProfit
          ? `Net deficit detected (₹${Math.abs(financials.netProfitOrLoss).toLocaleString('en-IN')}); top expense category: ${topExpense?.category ?? 'N/A'}.`
          : topExpense
            ? `Largest recorded cost center is ${topExpense.category} (₹${topExpense.amount.toLocaleString('en-IN')}).`
            : 'Income recorded without expense entries yet; net margin cannot be fully judged until costs are logged.';
    sendSseEvent(res, { type: 'stage', stage: 5, status: 'completed', summary: problemSummary });

    // Stage 6: Knowledge Base Retrieval + Category-aware Official Schemes
    sendSseEvent(res, {
      type: 'stage',
      stage: 6,
      status: 'running',
      summary: isTeAdvisor
        ? 'సంబంధిత వ్యాపార సమాచారం మరియు ప్రభుత్వ పథకాలను వెతుకుతున్నాము...'
        : 'Searching HopeSync knowledge base and official scheme catalog...',
    });
    const allSchemes = await getAllSchemes();
    const matchedSchemes = matchRelevantSchemes(allSchemes, profile, cleanQuestion);
    const ragQuery = `${cleanQuestion} ${profile?.category ?? ''} ${focusArea}`.trim();
    let ragSources: RagSourceChunk[] = [];
    try {
      ragSources = await searchKnowledgeBase(ragQuery, { userId: user.id, topK: 4 });
    } catch (ragErr) {
      console.warn('[rag] Semantic search skipped due to transient error:', ragErr);
    }
    sendSseEvent(res, {
      type: 'stage',
      stage: 6,
      status: 'completed',
      summary: isTeAdvisor
        ? `${ragSources.length} సమాచార పత్రాలు మరియు ${matchedSchemes.length} ప్రభుత్వ పథకాలు దొరికాయి.`
        : `Retrieved ${ragSources.length} verified knowledge chunk(s) & ${matchedSchemes.length} official scheme(s).`,
    });

    // Load recent conversation history if this is a follow-up question
    const priorMessages = await getAdvisorMessagesForThread(user.id, threadId);
    const conversationHistory = priorMessages.slice(-6).map((m) => ({
      role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
      content: m.content,
    }));

    const activeStage =
      incomingStage === 'start' || incomingStage === 'running' || incomingStage === 'loss'
        ? incomingStage
        : profile?.businessStage ?? null;

    // Stage 7: AI Recommendation Generation
    sendSseEvent(res, {
      type: 'stage',
      stage: 7,
      status: 'running',
      summary: isTeAdvisor
        ? 'మీ కోసం సులభమైన తెలుగులో వ్యాపార సలహా తయారు చేస్తున్నాము...'
        : 'Generating grounded English advisory guidance...',
    });
    const previousFeedback = await getRecentFeedbackContext(user.id);
    const advicePromise = generateBusinessAdvice({
      question: cleanQuestion,
      focusArea: String(focusArea),
      language: detectedLang,
      hasMixedTeluguEnglish: langDetection.isMixed,
      stage: activeStage,
      profile,
      missingProfileFields,
      financials,
      matchedSchemes,
      ragSources,
      conversationHistory,
      previousFeedback,
    });

    const locPromise =
      detectedLang === 'te' && (ragSources.length > 0 || matchedSchemes.length > 0)
        ? localizeRagSourcesAndSchemes({
            ragSources,
            matchedSchemes,
            targetLanguage: 'te',
          }).catch((err) => {
            console.warn('[i18n] Advisor RAG/scheme localization fallback:', err);
            return {
              ragSources,
              matchedSchemes: matchedSchemes.map((s) => ({ ...s, name: s.nameTe || s.name })),
            };
          })
        : Promise.resolve({ ragSources, matchedSchemes });

    const [advice, localized] = await Promise.all([advicePromise, locPromise]);
    const finalRagSources = localized.ragSources;
    const finalSchemes = localized.matchedSchemes;

    const dataContext = {
      hasProfile: Boolean(profile),
      businessProfileId: profile?.id ?? null,
      businessName: profile?.businessName ?? null,
      businessCategory: profile?.category ?? null,
      businessStage: activeStage,
      missingProfileFields,
      hasFinancialRecords,
      recordCount: financials.recordCount,
      totalIncome: hasFinancialRecords ? financials.totalIncome : null,
      totalExpenses: hasFinancialRecords ? financials.totalExpenses : null,
      netProfitOrLoss: hasFinancialRecords ? financials.netProfitOrLoss : null,
      isProfit: hasFinancialRecords ? financials.isProfit : null,
      detectedLanguage: detectedLang,
      uiLanguage: uiLang,
      hasMixedTeluguEnglish: langDetection.isMixed,
      ragChunksRetrieved: finalRagSources.length,
    };

    const storedPayload = {
      ...advice,
      verifiedSchemes: finalSchemes,
      ragSources: finalRagSources,
      dataContext,
      threadId,
    };

    // Save follow-up messages for persistent conversation thread
    await saveAdvisorMessage(user.id, {
      threadId,
      role: 'user',
      language: detectedLang,
      content: cleanQuestion,
      stage: activeStage,
    });
    await saveAdvisorMessage(user.id, {
      threadId,
      role: 'assistant',
      language: detectedLang,
      content: `${advice.headline}\n\n${advice.directAnswer}`,
      sourcesJson: JSON.stringify({ ragSources: finalRagSources, verifiedSchemes: finalSchemes }),
      stage: activeStage,
    });

    const historyRecord = await saveAiRecommendationRecord(user.id, {
      moduleType: 'advisor',
      language: detectedLang,
      prompt: cleanQuestion, // Always save exact original question verbatim
      summary: advice.headline,
      businessProfileId: profile?.id ?? null,
      businessNameSnapshot: profile?.businessName || null,
      responseJson: JSON.stringify(storedPayload),
    });

    sendSseEvent(res, {
      type: 'stage',
      stage: 7,
      status: 'completed',
      summary: isTeAdvisor
        ? 'తెలుగు వ్యాపార సలహా మీ చరిత్రలో సేవ్ అయింది.'
        : 'Guidance saved to your private history.',
    });

    // Stage 8: Final Result Display
    sendSseEvent(res, {
      type: 'result',
      stage: 8,
      status: 'completed',
      summary: isTeAdvisor ? 'విశ్లేషణ పూర్తయింది.' : 'Analysis complete and ready.',
      data: {
        advice,
        financials,
        matchedSchemes: finalSchemes,
        ragSources: finalRagSources,
        dataContext,
        historyRecord,
        threadId,
      },
    });
    res.end();
  } catch (error) {
    console.error('AI advisor stream error:', error);
    sendSseEvent(res, {
      type: 'error',
      stage: 7,
      message: extractGeminiErrorMessage(error),
    });
    res.end();
  } finally {
    if (lockKey) activeAiRequests.delete(lockKey);
  }
});

// Module 4 + Module 11: AI Loss Recovery Assistant with real SSE stage tracking
app.post('/api/ai/loss-recovery/stream', requireAuth, async (req: AuthRequest, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  let lockKey: string | null = null;
  try {
    const user = await resolveUser(req);
    lockKey = `${user.id}:loss-recovery`;
    if (activeAiRequests.has(lockKey)) {
      sendSseEvent(res, {
        type: 'error',
        stage: 1,
        message: 'A Loss Recovery analysis is already running. Please wait for it to finish.',
      });
      res.end();
      return;
    }
    activeAiRequests.add(lockKey);

    const { userNotes = '' } = req.body ?? {};
    const lang = resolveLang(req, user.preferredLanguage);
    const isTeLoss = lang === 'te';

    sendSseEvent(res, {
      type: 'stage',
      stage: 1,
      status: 'completed',
      summary: isTeLoss
        ? 'నష్ట పునరుద్ధరణ సమీక్ష మొదలైంది (తెలుగు).'
        : 'Loss recovery review started (English).',
    });

    sendSseEvent(res, {
      type: 'stage',
      stage: 2,
      status: 'running',
      summary: isTeLoss
        ? 'మీ ప్రొఫైల్ మరియు ఆదాయ/ఖర్చుల లెక్కలను సేకరిస్తున్నాము...'
        : 'Collecting profile and full income/expense ledger...',
    });
    const [profile, records] = await Promise.all([
      getBusinessProfileByUserId(user.id),
      getFinancialRecordsForUser(user.id),
    ]);
    sendSseEvent(res, {
      type: 'stage',
      stage: 2,
      status: 'completed',
      summary: isTeLoss
        ? `${records.length} ఆర్థిక లెక్కలు సేకరించబడ్డాయి.`
        : `Collected ${records.length} financial records${profile ? ` for ${profile.businessName}` : ''}.`,
    });

    sendSseEvent(res, {
      type: 'stage',
      stage: 3,
      status: 'running',
      summary: isTeLoss
        ? 'ఆదాయం, ఖర్చులు మరియు తేదీలను తనిఖీ చేస్తున్నాము...'
        : 'Verifying income, expense, and date consistency...',
    });
    if (records.length === 0) {
      sendSseEvent(res, {
        type: 'error',
        stage: 3,
        message: tErr(
          lang,
          'Please log at least one income or expense record (or load Demo Mode) before running Loss Recovery analysis.',
          'నష్ట పునరుద్ధరణ విశ్లేషణ కోసం ముందుగా కనీసం ఒక ఆదాయం లేదా ఖర్చు నమోదు చేయండి.',
        ),
      });
      res.end();
      return;
    }
    sendSseEvent(res, {
      type: 'stage',
      stage: 3,
      status: 'completed',
      summary: isTeLoss
        ? `${records.length} ఆర్థిక లెక్కలు ధృవీకరించబడ్డాయి.`
        : `${records.length} ledger records validated.`,
    });

    sendSseEvent(res, {
      type: 'stage',
      stage: 4,
      status: 'running',
      summary: isTeLoss
        ? 'లాభం = మొత్తం ఆదాయం - మొత్తం ఖర్చులు లెక్కిస్తున్నాము...'
        : 'Calculating Profit = Total Income - Total Expenses...',
    });
    const financials = await computeFinancialSummary(records);
    sendSseEvent(res, {
      type: 'stage',
      stage: 4,
      status: 'completed',
      summary: isTeLoss
        ? `నికర స్థితి: ${financials.isProfit ? 'లాభం' : 'నష్టం'} ₹${Math.abs(financials.netProfitOrLoss).toLocaleString('en-IN')}.`
        : `Net position: ${financials.status ?? (financials.isProfit ? 'PROFIT' : 'LOSS')} of ₹${Math.abs(financials.netProfitOrLoss).toLocaleString('en-IN')} (${financials.profitMarginPct === null ? 'N/A' : `${financials.profitMarginPct}%`} margin).`,
    });

    sendSseEvent(res, {
      type: 'stage',
      stage: 5,
      status: 'running',
      summary: isTeLoss
        ? 'ఎక్కువ ఖర్చు విభాగాలను గుర్తిస్తున్నాము...'
        : 'Pinpointing top expense categories and monthly dips...',
    });
    const topCosts = financials.expenseBreakdown.slice(0, 2).map((e) => `${e.category} (₹${e.amount.toLocaleString('en-IN')})`).join(', ');
    sendSseEvent(res, {
      type: 'stage',
      stage: 5,
      status: 'completed',
      summary: isTeLoss
        ? topCosts
          ? `ప్రధాన ఖర్చులు గుర్తించబడ్డాయి.`
          : 'ఇంకా ఖర్చులు నమోదు చేయలేదు.'
        : topCosts
          ? `Primary cost drivers: ${topCosts}.`
          : 'No expense items logged yet.',
    });

    sendSseEvent(res, {
      type: 'stage',
      stage: 6,
      status: 'running',
      summary: isTeLoss
        ? 'స్థానిక మార్కెట్ ధరలు మరియు పోలిక వివరాలను తీసుకుంటున్నాము...'
        : 'Retrieving local sector benchmarks and pricing checklists...',
    });
    const marketRefs = await getMarketReferences();
    sendSseEvent(res, {
      type: 'stage',
      stage: 6,
      status: 'completed',
      summary: isTeLoss
        ? `${marketRefs.length} స్థానిక మార్కెట్ నమూనాలు లోడ్ అయ్యాయి.`
        : `Loaded ${marketRefs.length} regional reference baselines for supplier & pricing context.`,
    });

    sendSseEvent(res, {
      type: 'stage',
      stage: 7,
      status: 'running',
      summary: isTeLoss
        ? 'మీ కోసం 30 రోజుల పునరుద్ధరణ ప్రణాళిక తయారు చేస్తున్నాము...'
        : 'Building personalized 30-day recovery & cost plan via Gemini...',
    });
    const previousFeedback = await getRecentFeedbackContext(user.id);
    const analysis = await generateLossRecoveryAnalysis({
      language: lang,
      userNotes: String(userNotes ?? '').slice(0, 600),
      profile,
      financials,
      previousFeedback,
    });

    const periodLabel =
      financials.monthlySeries.length > 0
        ? `${financials.monthlySeries[0].month} to ${financials.monthlySeries[financials.monthlySeries.length - 1].month}`
        : 'Current Period';

    await saveLossAnalysisAndPlans(
      user.id,
      {
        periodLabel,
        totalIncome: financials.totalIncome,
        totalExpenses: financials.totalExpenses,
        netProfitOrLoss: financials.netProfitOrLoss,
        identifiedDrivers: analysis.possibleLossDrivers,
        expenseReductionIdeas: analysis.expenseReductionSuggestions,
        demandBoostIdeas: analysis.demandAndMarketingSuggestions,
        pricingSupplierReview: analysis.pricingAndSupplierReview,
      },
      analysis.thirtyDayPlan,
    );

    sendSseEvent(res, {
      type: 'stage',
      stage: 7,
      status: 'completed',
      summary: isTeLoss
        ? '30 రోజుల మెరుగుదల ప్రణాళిక సేవ్ చేయబడింది.'
        : '30-day improvement plan saved to your tracker.',
    });

    sendSseEvent(res, {
      type: 'result',
      stage: 8,
      status: 'completed',
      summary: isTeLoss ? 'నష్ట పునరుద్ధరణ ప్రణాళిక సిద్ధమైంది.' : 'Loss recovery plan ready.',
      data: { analysis, financials },
    });
    res.end();
  } catch (error) {
    console.error('Loss recovery stream error:', error);
    sendSseEvent(res, {
      type: 'error',
      stage: 7,
      message: extractGeminiErrorMessage(error),
    });
    res.end();
  } finally {
    if (lockKey) activeAiRequests.delete(lockKey);
  }
});

app.get('/api/loss-recovery', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const [lossRecords, plans] = await Promise.all([
      getLossRecordsForUser(user.id),
      getImprovementPlansForUser(user.id),
    ]);
    res.json({ lossRecords, plans });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load recovery data.' });
  }
});

app.patch('/api/improvement-plans/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const planId = Number(req.params.id);
    const status = String(req.body?.status ?? '');
    if (!Number.isInteger(planId) || planId <= 0 || !ALLOWED_PLAN_STATUS.has(status)) {
      res.status(400).json({ error: 'Invalid plan ID or status.' });
      return;
    }
    const updated = await updateImprovementPlanStatus(
      user.id,
      planId,
      status as 'pending' | 'in_progress' | 'completed',
    );
    if (!updated) {
      res.status(404).json({ error: 'Plan item not found.' });
      return;
    }
    res.json({ plan: updated });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update plan status.' });
  }
});

app.get('/api/ai/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const history = await getAiRecommendationsForUser(user.id);
    res.json({ history });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load AI history.' });
  }
});

// Module 5: Hyper-local market insights (verified baselines + optional Gemini search grounding)
app.get('/api/market', async (_req, res) => {
  try {
    const references = await getMarketReferences();
    res.json({ references });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to fetch market references.' });
  }
});

app.post('/api/market/search', requireAuth, async (req: AuthRequest, res) => {
  let lockKey: string | null = null;
  try {
    const user = await resolveUser(req);
    const { village, district, state = 'Andhra Pradesh', category } = req.body ?? {};
    const lang = resolveLang(req, user.preferredLanguage);
    const cleanDistrict = String(district ?? '').trim();
    const cleanCategory = String(category ?? '').trim();
    if (!cleanDistrict || !cleanCategory) {
      res.status(400).json({
        error: tErr(
          lang,
          'District and business category are required.',
          'జిల్లా మరియు వ్యాపార విభాగం తప్పనిసరిగా ఎంచుకోవాలి.',
        ),
      });
      return;
    }
    lockKey = `${user.id}:market`;
    if (activeAiRequests.has(lockKey)) {
      res.status(429).json({
        error: tErr(
          lang,
          'A market brief search is already running. Please wait a moment.',
          'మార్కెట్ సమాచారం ఇప్పటికే వెతుకుతున్నాము. దయచేసి కొద్దిసేపు ఆగండి.',
        ),
      });
      return;
    }
    activeAiRequests.add(lockKey);

    const result = await generateGroundedLocalMarketBrief({
      village: String(village ?? cleanDistrict).trim(),
      district: cleanDistrict,
      state: String(state).trim() || 'Andhra Pradesh',
      category: cleanCategory,
      language: lang,
    });
    res.json(result);
  } catch (error) {
    res.status(mapGeminiHttpStatus(error)).json({ error: extractGeminiErrorMessage(error) });
  } finally {
    if (lockKey) activeAiRequests.delete(lockKey);
  }
});

// Module 6 & 7: Government schemes & Loan guidance (publicly readable reference catalogs)
app.get('/api/schemes', async (_req, res) => {
  try {
    const schemes = await getAllSchemes();
    res.json({ schemes });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to fetch schemes.' });
  }
});

app.post('/api/schemes/eligibility', async (req, res) => {
  try {
    const {
      stage = 'start',
      category = '',
      state = 'Andhra Pradesh',
      fundingNeededInr = 0,
      isArtisan = false,
      isWomanOrScSt = false,
      isRural = true,
    } = req.body ?? {};
    const validStage = stage === 'running' || stage === 'loss' ? stage : 'start';
    const schemes = await getAllSchemes();
    const matches = evaluateSchemeEligibility(schemes, {
      stage: validStage,
      category: String(category ?? '').trim(),
      state: String(state ?? '').trim() || 'Andhra Pradesh',
      fundingNeededInr: Math.max(0, Number(fundingNeededInr) || 0),
      isArtisan: Boolean(isArtisan),
      isWomanOrScSt: Boolean(isWomanOrScSt),
      isRural: Boolean(isRural),
    });
    res.json({
      matches,
      disclaimer:
        'Eligibility matches are guidance only based on general scheme criteria. Official approval and eligibility are decided solely by the concerned bank or government authority.',
      disclaimerTe:
        'ఈ పథకాల మ్యాచింగ్ మార్గదర్శనం మాత్రమే. అధికారిక అర్హత మరియు రుణ మంజూరును సంబంధిత బ్యాంకు లేదా ప్రభుత్వ శాఖ మాత్రమే నిర్ణయిస్తాయి.',
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to check eligibility.' });
  }
});

app.get('/api/loans', async (_req, res) => {
  try {
    const loans = await getAllLoans();
    res.json({ loans });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to fetch loan products.' });
  }
});

// Module 8: Voice Assistant (transcribed Telugu/English -> Gemini response)
app.post('/api/voice/ask', requireAuth, async (req: AuthRequest, res) => {
  let lockKey: string | null = null;
  try {
    const user = await resolveUser(req);
    const { transcript } = req.body ?? {};
    const lang = resolveLang(req, user.preferredLanguage);
    const cleanTranscript = String(transcript ?? '').trim();
    if (cleanTranscript.length < 2) {
      res.status(400).json({
        error: tErr(
          lang,
          'Please speak or type a question before submitting.',
          'దయచేసి పంపే ముందు మాట్లాడండి లేదా మీ ప్రశ్నను టైప్ చేయండి.',
        ),
      });
      return;
    }
    lockKey = `${user.id}:voice-ask`;
    if (activeAiRequests.has(lockKey)) {
      res.status(429).json({
        error: tErr(
          lang,
          'Your previous voice question is still being processed. Please wait.',
          'మీ మునుపటి వాయిస్ ప్రశ్నకు సమాధానం సిద్ధమవుతోంది. దయచేసి కొద్దిసేపు ఆగండి.',
        ),
      });
      return;
    }
    activeAiRequests.add(lockKey);
    const [profile, records] = await Promise.all([
      getBusinessProfileByUserId(user.id),
      getFinancialRecordsForUser(user.id),
    ]);
    const financials = await computeFinancialSummary(records);
    const previousFeedback = await getRecentFeedbackContext(user.id);
    const reply = await generateVoiceAssistantReply({
      transcript: cleanTranscript,
      language: lang,
      profile,
      financials,
      previousFeedback,
    });
    const savedRec = await saveAiRecommendationRecord(user.id, {
      moduleType: 'voice',
      language: lang,
      prompt: cleanTranscript,
      summary: reply.spokenReply,
      responseJson: JSON.stringify(reply),
    });
    res.json({ ...reply, recommendationId: savedRec?.id ?? null });
  } catch (error) {
    res.status(mapGeminiHttpStatus(error)).json({ error: extractGeminiErrorMessage(error) });
  } finally {
    if (lockKey) activeAiRequests.delete(lockKey);
  }
});

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/aac',
  'audio/m4a',
  'audio/x-m4a',
]);

app.post(
  '/api/voice/transcribe',
  requireAuth,
  express.json({ limit: '10mb' }),
  async (req: AuthRequest, res) => {
    try {
      const user = await resolveUser(req);
      const { audioBase64, mimeType } = req.body ?? {};
      const lang = resolveLang(req, user.preferredLanguage);
      if (typeof audioBase64 !== 'string' || audioBase64.length < 100) {
        res.status(400).json({
          error: tErr(
            lang,
            'Recorded audio was empty or too short. Please speak clearly and try again.',
            'రికార్డ్ చేసిన ఆడియో ఖాళీగా లేదా చాలా చిన్నగా ఉంది. దయచేసి స్పష్టంగా మాట్లాడి మళ్ళీ ప్రయత్నించండి.',
          ),
        });
        return;
      }
      if (audioBase64.length > 9_000_000) {
        res.status(413).json({
          error: tErr(
            lang,
            'Audio clip is too large. Please keep recordings under 60 seconds.',
            'ఆడియో ఫైల్ చాలా పెద్దదిగా ఉంది. దయచేసి 60 సెకన్లలోపు రికార్డ్ చేయండి.',
          ),
        });
        return;
      }
      const normalizedMime = String(mimeType ?? 'audio/webm')
        .split(';')[0]
        .trim()
        .toLowerCase();
      const safeMime = ALLOWED_AUDIO_MIME_TYPES.has(normalizedMime) ? normalizedMime : 'audio/webm';

      console.info(
        `[voice/transcribe] mime=${safeMime} base64Len=${audioBase64.length} lang=${lang}`,
      );

      const transcript = await transcribeAudio({
        audioBase64,
        mimeType: safeMime,
        language: lang,
      });
      res.json({ transcript, mimeType: safeMime });
    } catch (error) {
      console.error('Voice transcribe error:', error);
      res.status(mapGeminiHttpStatus(error)).json({ error: extractGeminiErrorMessage(error) });
    }
  },
);

// Text-to-Speech endpoint powered by Gemini TTS (natural te-IN / en-IN WAV audio)
app.post('/api/voice/tts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { text } = req.body ?? {};
    const lang = resolveLang(req, user.preferredLanguage);
    const cleanText = String(text ?? '').trim();
    if (!cleanText) {
      res.status(400).json({
        error: tErr(lang, 'Please provide text to speak.', 'వినడానికి టెక్స్ట్ లేదు.'),
      });
      return;
    }
    const result = await synthesizeSpeech({ text: cleanText, language: lang });
    res.json({ ...result, language: lang });
  } catch (error) {
    console.error('Voice TTS error:', error);
    res.status(mapGeminiHttpStatus(error)).json({ error: extractGeminiErrorMessage(error) });
  }
});

// Convert Express body-parser errors (e.g. 413 Payload Too Large, invalid JSON) to JSON responses
app.use(
  (
    err: { type?: string; status?: number; statusCode?: number; message?: string } | undefined,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    if (!err) {
      next();
      return;
    }
    const status = err.status ?? err.statusCode;
    if (req.path.startsWith('/api/')) {
      if (err.type === 'entity.too.large' || status === 413) {
        const msg =
          req.path === '/api/product-quality/analyze'
            ? 'Product photo is too large. Please upload an image under 5 MB.'
            : req.path === '/api/rag/ingest-file'
              ? 'Document is too large. Please upload a smaller file.'
              : 'Audio clip or request payload is too large. Please keep recordings under 60 seconds.';
        res.status(413).json({ error: msg });
        return;
      }
      if (err.type === 'entity.parse.failed' || status === 400) {
        res.status(400).json({ error: 'Invalid request payload format.' });
        return;
      }
      res.status(typeof status === 'number' && status >= 400 ? status : 500).json({
        error: err.message || 'Unexpected server error.',
      });
      return;
    }
    next(err);
  },
);

// Module 10: Entrepreneur Development Assistant (11 skills + quizzes + constructive scenario feedback)
app.get('/api/skills/catalog', async (_req, res) => {
  try {
    await ensureCatalogSeeded();
    const { db } = await import('./src/db/index.ts');
    const { entrepreneurSkills } = await import('./src/db/schema.ts');
    const rows = await db.select().from(entrepreneurSkills);
    res.json({
      skills: rows.map((s) => ({
        ...s,
        quizOptions: JSON.parse(s.quizOptions) as string[],
        userProgress: { skillKey: s.skillKey, completedChallenges: 0, quizScore: 0, notes: '' },
      })),
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load skill catalog.' });
  }
});

app.get('/api/skills', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const skills = await getAllSkillsWithUserProgress(user.id);
    res.json({ skills });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load skills.' });
  }
});

app.post('/api/skills/practice', requireAuth, async (req: AuthRequest, res) => {
  let lockKey: string | null = null;
  try {
    const user = await resolveUser(req);
    const {
      skillKey,
      completedChallenge = false,
      quizScore = 0,
      scenarioResponse = '',
      skillTitle = '',
      scenarioPrompt = '',
    } = req.body ?? {};
    const lang = resolveLang(req, user.preferredLanguage);

    if (!skillKey || typeof skillKey !== 'string') {
      res.status(400).json({
        error: tErr(lang, 'Skill key is required.', 'నైపుణ్యం ఎంచుకోవాలి.'),
      });
      return;
    }

    let feedback: { encouragement: string; practicalTips: string[] } | null = null;
    if (typeof scenarioResponse === 'string' && scenarioResponse.trim().length >= 5) {
      lockKey = `${user.id}:skills-feedback`;
      if (activeAiRequests.has(lockKey)) {
        res.status(429).json({
          error: tErr(
            lang,
            'Coach feedback is already being generated. Please wait a moment.',
            'సలహా ఇప్పటికే తయారవుతోంది. దయచేసి కొద్దిసేపు ఆగండి.',
          ),
        });
        return;
      }
      activeAiRequests.add(lockKey);

      feedback = await generateConstructiveSkillFeedback({
        skillTitle: String(skillTitle || skillKey),
        scenarioPrompt: String(scenarioPrompt || ''),
        userResponse: scenarioResponse.trim().slice(0, 600),
        language: lang,
      });
    }

    const progress = await saveUserLearningProgress(
      user.id,
      skillKey,
      completedChallenge ? 1 : 0,
      Math.max(0, Math.min(100, Number(quizScore) || 0)),
      typeof scenarioResponse === 'string' ? scenarioResponse.trim().slice(0, 500) : '',
    );

    res.json({ progress, feedback });
  } catch (error) {
    res.status(mapGeminiHttpStatus(error)).json({ error: extractGeminiErrorMessage(error) });
  } finally {
    if (lockKey) activeAiRequests.delete(lockKey);
  }
});

// =========================================================================
// HopeSync Business Stage, Saved Plans, Dedicated Recovery, and RAG APIs
// =========================================================================

app.put('/api/stage', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const stage = String(req.body?.stage ?? '');
    if (stage !== 'start' && stage !== 'running' && stage !== 'loss') {
      res.status(400).json({ error: 'Business stage must be start, running, or loss.' });
      return;
    }
    const profile = await updateUserBusinessStage(user.id, stage);
    res.json({ profile, stage });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to save business stage.' });
  }
});

app.get('/api/plans', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const plans = await getSavedBusinessPlansForUser(user.id);
    res.json({ plans });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load saved business plans.' });
  }
});

app.post('/api/plans', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { title, businessType, location, investmentInr, summary, contentJson, stage = 'start' } = req.body ?? {};
    if (!String(title ?? '').trim() || !String(businessType ?? '').trim()) {
      res.status(400).json({ error: 'Plan title and business type are required.' });
      return;
    }
    const profile = await getBusinessProfileByUserId(user.id);
    const plan = await createSavedBusinessPlan(user.id, {
      businessProfileId: profile?.id ?? null,
      stage: String(stage),
      title: String(title),
      businessType: String(businessType),
      location: String(location || profile?.district || 'Rural India'),
      investmentInr: Number(investmentInr) || 0,
      summary: String(summary || ''),
      contentJson: typeof contentJson === 'string' ? contentJson : JSON.stringify(contentJson ?? {}),
    });
    res.status(201).json({ plan });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to save business plan.' });
  }
});

app.delete('/api/plans/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const planId = Number(req.params.id);
    if (!Number.isInteger(planId) || planId <= 0) {
      res.status(400).json({ error: 'Invalid plan ID.' });
      return;
    }
    const deleted = await deleteSavedBusinessPlan(user.id, planId);
    if (!deleted) {
      res.status(404).json({ error: 'Saved business plan not found.' });
      return;
    }
    res.json({ deleted: true, id: planId });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete saved plan.' });
  }
});

function splitLocationInput(raw: string): { village: string; district: string } {
  const parts = raw
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return { village: parts[0].slice(0, 120), district: parts[parts.length - 1].slice(0, 120) };
  }
  const single = (parts[0] || '').slice(0, 120);
  return { village: single, district: single };
}

async function handleSaveStageStartProfile(req: AuthRequest, res: express.Response) {
  try {
    const user = await resolveUser(req);
    const body = req.body ?? {};
    const lang = resolveLang(req, user.preferredLanguage);
    const cleanName = String(body.businessName ?? '').trim();
    const cleanType = String(body.businessType ?? body.category ?? '').trim();
    const cleanLoc = String(body.location ?? '').trim();
    const rawInvestment = body.investmentBudgetInr ?? body.startingBudget ?? 0;
    const rawExpectedRev = body.expectedMonthlyRevenueInr ?? body.monthlyTargetRevenue ?? 0;
    const investment = Number(rawInvestment);
    const expectedRev = Number(rawExpectedRev);
    const cleanGoals = String(body.businessIdea ?? body.goals ?? '').trim();
    const cleanSkills = String(body.skillsOrExperience ?? '').trim();

    if (!cleanName || !cleanType || !cleanLoc) {
      res.status(400).json({
        error: tErr(
          lang,
          'Please enter business name, category, and village/district location.',
          'దయచేసి వ్యాపారం పేరు, వర్గం మరియు ఊరు/జిల్లా వివరాలు నమోదు చేయండి.',
        ),
      });
      return;
    }
    if (!Number.isFinite(investment) || investment < 0) {
      res.status(400).json({
        error: tErr(
          lang,
          'Startup investment must be a valid non-negative number.',
          'ప్రారంభ పెట్టుబడి 0 లేదా అంతకంటే ఎక్కువ సరైన సంఖ్య అయి ఉండాలి.',
        ),
      });
      return;
    }
    if (!Number.isFinite(expectedRev) || expectedRev < 0) {
      res.status(400).json({
        error: tErr(
          lang,
          'Expected monthly revenue must be a valid non-negative number.',
          'అంచనా నెలవారీ ఆదాయం 0 లేదా అంతకంటే ఎక్కువ సరైన సంఖ్య అయి ఉండాలి.',
        ),
      });
      return;
    }

    const existing = await getBusinessProfileByUserId(user.id);
    const { village, district } = splitLocationInput(cleanLoc);
    const profile = await upsertBusinessProfile(user.id, {
      entrepreneurName: existing?.entrepreneurName || user.displayName || '',
      village,
      district,
      state: existing?.state || 'Andhra Pradesh',
      businessName: cleanName.slice(0, 150),
      category: cleanType.slice(0, 100),
      businessStage:
        existing?.businessStage === 'start' ||
        existing?.businessStage === 'running' ||
        existing?.businessStage === 'loss'
          ? existing.businessStage
          : 'start',
      experienceYears: existing?.experienceYears ?? 0,
      startingBudget: Math.round(investment),
      employeeCount: existing?.employeeCount ?? 1,
      monthlyTargetRevenue: Math.round(expectedRev),
      monthlySavingsGoal: existing?.monthlySavingsGoal ?? 0,
      expectedWorkingDays: existing?.expectedWorkingDays ?? 26,
      goals: (cleanGoals || cleanSkills || existing?.goals || '').slice(0, 1000),
      isDemo: false,
    });

    res.json({ profile });
  } catch (error) {
    const lang = resolveLang(req);
    res.status(500).json({
      error:
        error instanceof Error
          ? error.message
          : tErr(lang, 'Failed to save startup details.', 'ప్రారంభ వ్యాపార వివరాలు సేవ్ చేయలేకపోయాము.'),
    });
  }
}

app.put('/api/stage/start/profile', requireAuth, handleSaveStageStartProfile);
app.post('/api/stage/start/profile', requireAuth, handleSaveStageStartProfile);

app.post('/api/stage/start/analyze', requireAuth, async (req: AuthRequest, res) => {
  let lockKey: string | null = null;
  try {
    const user = await resolveUser(req);
    const {
      businessName = '',
      businessIdea,
      businessType,
      location,
      investmentBudgetInr = 0,
      expectedMonthlyRevenueInr = 0,
      skillsOrExperience = '',
    } = req.body ?? {};
    const uiLang = resolveLang(req, user.preferredLanguage);
    const cleanName = String(businessName ?? '').trim();
    const cleanIdea = String(businessIdea ?? '').trim();
    const cleanType = String(businessType ?? '').trim();
    const cleanLoc = String(location ?? '').trim();
    if (cleanIdea.length < 5 || !cleanType || !cleanLoc) {
      res.status(400).json({
        error: tErr(
          uiLang,
          'Please describe your business idea, category, and village/district location.',
          'దయచేసి మీ వ్యాపార ఆలోచన, విభాగం మరియు ఊరు/జిల్లా వివరాలు నమోదు చేయండి.',
        ),
      });
      return;
    }
    const budget = Math.max(0, Math.round(Number(investmentBudgetInr) || 0));
    const expectedRev = Math.max(0, Math.round(Number(expectedMonthlyRevenueInr) || 0));

    lockKey = `${user.id}:stage-start`;
    if (activeAiRequests.has(lockKey)) {
      res.status(429).json({
        error: tErr(
          uiLang,
          'A business plan analysis is already running. Please wait a moment.',
          'వ్యాపార ప్రణాళిక ఇప్పటికే సిద్ధమవుతోంది. దయచేసి కొద్దిసేపు ఆగండి.',
        ),
      });
      return;
    }
    activeAiRequests.add(lockKey);

    const langDetection = detectQuestionLanguage(cleanIdea, uiLang);
    const lang: 'en' | 'te' = uiLang === 'te' ? 'te' : langDetection.language;

    // Persist Stage 1 startup planning details to business_profiles (NEVER create financial_records!)
    const existingProfile = await getBusinessProfileByUserId(user.id);
    const { village, district } = splitLocationInput(cleanLoc);
    const savedProfile = await upsertBusinessProfile(user.id, {
      entrepreneurName: existingProfile?.entrepreneurName || user.displayName || '',
      village,
      district,
      state: existingProfile?.state || 'Andhra Pradesh',
      businessName: (cleanName || existingProfile?.businessName || cleanType).slice(0, 150),
      category: cleanType.slice(0, 100),
      businessStage:
        existingProfile?.businessStage === 'start' ||
        existingProfile?.businessStage === 'running' ||
        existingProfile?.businessStage === 'loss'
          ? existingProfile.businessStage
          : 'start',
      experienceYears: existingProfile?.experienceYears ?? 0,
      startingBudget: budget,
      employeeCount: existingProfile?.employeeCount ?? 1,
      monthlyTargetRevenue:
        expectedMonthlyRevenueInr !== undefined && expectedMonthlyRevenueInr !== ''
          ? expectedRev
          : (existingProfile?.monthlyTargetRevenue ?? 0),
      monthlySavingsGoal: existingProfile?.monthlySavingsGoal ?? 0,
      expectedWorkingDays: existingProfile?.expectedWorkingDays ?? 26,
      goals: cleanIdea.slice(0, 1000),
      isDemo: false,
    });

    const allSchemes = await getAllSchemes();
    const matchedSchemes = matchRelevantSchemes(
      allSchemes,
      {
        businessName: savedProfile.businessName,
        entrepreneurName: savedProfile.entrepreneurName,
        village: savedProfile.village,
        district: savedProfile.district,
        state: savedProfile.state,
        category: savedProfile.category,
        experienceYears: savedProfile.experienceYears,
        startingBudget: savedProfile.startingBudget,
        employeeCount: savedProfile.employeeCount,
        monthlyTargetRevenue: savedProfile.monthlyTargetRevenue,
        monthlySavingsGoal: savedProfile.monthlySavingsGoal,
        goals: savedProfile.goals,
        isDemo: false,
      },
      `${cleanIdea} new business start scheme`,
    );

    let ragSources: RagSourceChunk[] = [];
    try {
      ragSources = await searchKnowledgeBase(`starting a new ${cleanType} rural business ${cleanIdea} investment risks`, {
        userId: user.id,
        topK: 4,
      });
    } catch (err) {
      console.warn('[rag] Stage 1 search fallback:', err);
    }

    let finalSchemes = matchedSchemes;
    let finalRagSources = ragSources;
    const planPromise = generateStartBusinessAnalysis({
      businessIdea: cleanIdea,
      businessType: cleanType,
      location: cleanLoc,
      investmentBudgetInr: budget,
      skillsOrExperience: String(skillsOrExperience ?? '').slice(0, 400),
      language: lang,
      ragSources,
      matchedSchemes,
    });

    const locPromise =
      lang === 'te' && (ragSources.length > 0 || matchedSchemes.length > 0)
        ? localizeRagSourcesAndSchemes({
            ragSources,
            matchedSchemes,
            targetLanguage: 'te',
          }).catch((err) => {
            console.warn('[i18n] Stage 1 RAG/scheme localization fallback:', err);
            return {
              ragSources,
              matchedSchemes: matchedSchemes.map((s) => ({
                ...s,
                name: s.nameTe || s.name,
              })),
            };
          })
        : Promise.resolve({ ragSources, matchedSchemes });

    const [plan, localized] = await Promise.all([planPromise, locPromise]);
    finalRagSources = localized.ragSources;
    finalSchemes = localized.matchedSchemes;

    await saveAiRecommendationRecord(user.id, {
      moduleType: 'start_plan',
      language: lang,
      prompt: cleanIdea,
      summary: plan.planTitle,
      responseJson: JSON.stringify({ ...plan, matchedSchemes: finalSchemes, ragSources: finalRagSources }),
    });

    res.json({
      plan,
      matchedSchemes: finalSchemes,
      ragSources: finalRagSources,
      profile: savedProfile,
      language: lang,
    });
  } catch (error) {
    res.status(mapGeminiHttpStatus(error)).json({ error: extractGeminiErrorMessage(error) });
  } finally {
    if (lockKey) activeAiRequests.delete(lockKey);
  }
});

app.post('/api/stage/start/translate', requireAuth, async (req: AuthRequest, res) => {
  let lockKey: string | null = null;
  try {
    const user = await resolveUser(req);
    const { plan, matchedSchemes = [], ragSources = [], targetLanguage = 'te' } = req.body ?? {};
    const targetLang: 'en' | 'te' = targetLanguage === 'te' ? 'te' : 'en';
    if (!plan || typeof plan !== 'object' || !plan.planTitle) {
      res.status(400).json({ error: 'A valid launch plan payload is required to translate.' });
      return;
    }

    lockKey = `${user.id}:stage-start-translate`;
    if (activeAiRequests.has(lockKey)) {
      res.status(429).json({ error: 'Translation is already in progress. Please wait a moment.' });
      return;
    }
    activeAiRequests.add(lockKey);

    const translated = await translateStartBundle({
      plan,
      matchedSchemes: Array.isArray(matchedSchemes) ? matchedSchemes : [],
      ragSources: Array.isArray(ragSources) ? ragSources : [],
      targetLanguage: targetLang,
    });

    res.json({
      plan: translated.plan,
      matchedSchemes: translated.matchedSchemes,
      ragSources: translated.ragSources,
      language: targetLang,
    });
  } catch (error) {
    res.status(mapGeminiHttpStatus(error)).json({ error: extractGeminiErrorMessage(error) });
  } finally {
    if (lockKey) activeAiRequests.delete(lockKey);
  }
});

app.post('/api/stage/loss/analyze', requireAuth, async (req: AuthRequest, res) => {
  let lockKey: string | null = null;
  try {
    const user = await resolveUser(req);
    const {
      businessCategory,
      monthlyRevenue,
      monthlyExpenses,
      financialChallenges,
      customerDemand,
      existingProblems,
      saveToChecklist = true,
    } = req.body ?? {};
    const uiLang = resolveLang(req, user.preferredLanguage);
    const cleanCat = String(businessCategory ?? '').trim();
    const rev = Number(monthlyRevenue);
    const exp = Number(monthlyExpenses);
    if (!cleanCat || !Number.isFinite(rev) || rev < 0 || !Number.isFinite(exp) || exp < 0) {
      res.status(400).json({
        error: tErr(
          uiLang,
          'Business category, monthly revenue, and monthly expenses are required (non-negative numbers).',
          'వ్యాపార విభాగం, నెలవారీ ఆదాయం మరియు నెలవారీ ఖర్చులు (0 లేదా అంతకంటే ఎక్కువ) తప్పనిసరిగా నమోదు చేయండి.',
        ),
      });
      return;
    }

    lockKey = `${user.id}:stage-loss`;
    if (activeAiRequests.has(lockKey)) {
      res.status(429).json({
        error: tErr(
          uiLang,
          'A recovery plan is already being generated. Please wait.',
          'పునరుద్ధరణ ప్రణాళిక ఇప్పటికే సిద్ధమవుతోంది. దయచేసి కొద్దిసేపు ఆగండి.',
        ),
      });
      return;
    }
    activeAiRequests.add(lockKey);

    const combinedText = `${financialChallenges ?? ''} ${existingProblems ?? ''} ${customerDemand ?? ''}`;
    const lang: 'en' | 'te' =
      uiLang === 'te'
        ? 'te'
        : detectQuestionLanguage(combinedText, 'en').language;

    let ragSources: RagSourceChunk[] = [];
    try {
      ragSources = await searchKnowledgeBase(
        `business loss recovery cost reduction customer retention ${cleanCat} ${combinedText}`,
        { userId: user.id, topK: 4 },
      );
    } catch (err) {
      console.warn('[rag] Stage 3 search fallback:', err);
    }

    const recoveryPromise = generateDedicatedLossRecovery({
      businessCategory: cleanCat,
      monthlyRevenue: Math.round(rev),
      monthlyExpenses: Math.round(exp),
      financialChallenges: String(financialChallenges ?? '').trim() || 'Not specified',
      customerDemand: String(customerDemand ?? '').trim() || 'Not specified',
      existingProblems: String(existingProblems ?? '').trim() || 'Not specified',
      language: lang,
      ragSources,
    });

    const ragLocPromise =
      lang === 'te' && ragSources.length > 0
        ? localizeRagSourcesAndSchemes({
            ragSources,
            matchedSchemes: [],
            targetLanguage: 'te',
          }).catch((err) => {
            console.warn('[i18n] Stage 3 RAG localization fallback:', err);
            return { ragSources, matchedSchemes: [] };
          })
        : Promise.resolve({ ragSources, matchedSchemes: [] });

    const [recovery, ragLocalized] = await Promise.all([recoveryPromise, ragLocPromise]);
    const finalRagSources = ragLocalized.ragSources;

    if (saveToChecklist) {
      await saveLossAnalysisAndPlans(
        user.id,
        {
          periodLabel: `Stage 3 Recovery Assessment (${cleanCat})`,
          totalIncome: Math.round(rev),
          totalExpenses: Math.round(exp),
          netProfitOrLoss: Math.round(rev - exp),
          identifiedDrivers: [recovery.problemIdentification, ...recovery.riskAssessment],
          expenseReductionIdeas: recovery.costManagementPlan,
          demandBoostIdeas: recovery.customerImprovementStrategy,
          pricingSupplierReview: recovery.expenseAnalysis,
        },
        recovery.stepByStepRecoveryPlan,
      );
    }

    res.json({
      recovery,
      ragSources: finalRagSources,
      calculated: {
        monthlyRevenue: Math.round(rev),
        monthlyExpenses: Math.round(exp),
        netProfitOrLoss: Math.round(rev - exp),
        isLoss: rev - exp < 0,
      },
      language: lang,
    });
  } catch (error) {
    res.status(mapGeminiHttpStatus(error)).json({ error: extractGeminiErrorMessage(error) });
  } finally {
    if (lockKey) activeAiRequests.delete(lockKey);
  }
});

// Deterministic Business Tools: Future Predictor, What-If Simulator & Health Score
app.post('/api/tools/future-predictor', requireAuth, async (req: AuthRequest, res) => {
  try {
    const {
      initialInvestment,
      expectedMonthlyRevenue,
      monthlyExpenses,
      fixedCostSharePct,
      businessCategory = '',
      location = '',
      customerDemand = 'medium',
    } = req.body ?? {};
    const inv = Number(initialInvestment);
    const rev = Number(expectedMonthlyRevenue);
    const exp = Number(monthlyExpenses);
    if (!Number.isFinite(inv) || inv < 0 || !Number.isFinite(rev) || rev < 0 || !Number.isFinite(exp) || exp < 0) {
      res.status(400).json({ error: 'Initial investment, monthly revenue, and monthly expenses must be non-negative numbers.' });
      return;
    }
    const demand = customerDemand === 'low' || customerDemand === 'high' ? customerDemand : 'medium';
    const result = calculateFutureProjection({
      initialInvestment: inv,
      expectedMonthlyRevenue: rev,
      monthlyExpenses: exp,
      fixedCostSharePct: Number(fixedCostSharePct) || 40,
      businessCategory: String(businessCategory ?? '').trim(),
      location: String(location ?? '').trim(),
      customerDemand: demand,
    });
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to compute business projection.' });
  }
});

app.post('/api/tools/what-if', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body ?? {};
    const baseRev = Number(body.monthlyRevenue);
    const baseFixed = Number(body.fixedExpenses);
    const baseVar = Number(body.variableExpenses);
    if (!Number.isFinite(baseRev) || baseRev < 0 || !Number.isFinite(baseFixed) || baseFixed < 0 || !Number.isFinite(baseVar) || baseVar < 0) {
      res.status(400).json({ error: 'Monthly revenue, fixed expenses, and variable expenses must be non-negative numbers.' });
      return;
    }
    const result = calculateWhatIfScenario({
      monthlyRevenue: baseRev,
      fixedExpenses: baseFixed,
      variableExpenses: baseVar,
      availableCash: Number(body.availableCash) || 0,
      salesChangePct: Number(body.salesChangePct) || 0,
      rentOrFixedChangeInr: Number(body.rentOrFixedChangeInr) || 0,
      variableExpenseChangePct: Number(body.variableExpenseChangePct) || 0,
      newProductRevenueInr: Number(body.newProductRevenueInr) || 0,
      newProductCostInr: Number(body.newProductCostInr) || 0,
    });
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to run What-If simulation.' });
  }
});

app.get('/api/tools/health-score', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const [profile, finRecords] = await Promise.all([
      getBusinessProfileByUserId(user.id),
      getFinancialRecordsForUser(user.id),
    ]);
    const summary = await computeFinancialSummary(finRecords);
    const health = calculateBusinessHealthScore({
      profile: profile ?? null,
      summary,
    });
    res.json({ health, recordCount: summary.recordCount });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to calculate business health score.' });
  }
});

// Unique Feature: HopeSync Sahayak (Rural AI Assistant — English, Telugu Script, Roman Telugu)
app.post('/api/sahayak/ask', requireAuth, async (req: AuthRequest, res) => {
  let lockKey: string | null = null;
  try {
    const user = await resolveUser(req);
    const { question, topic = 'general', scriptMode } = req.body ?? {};
    const resolvedPref = resolveLang(req, user.preferredLanguage);
    const mode: SahayakScriptMode =
      scriptMode === 'te' || scriptMode === 'te-roman' || scriptMode === 'en'
        ? scriptMode
        : resolvedPref;
    const isTeMode = mode === 'te';
    const cleanQuestion = String(question ?? '').trim();
    if (cleanQuestion.length < 3) {
      res.status(400).json({
        error: isTeMode
          ? 'దయచేసి కనీసం 3 అక్షరాలతో మీ ప్రశ్న రాయండి.'
          : 'Please ask a question (at least 3 characters).',
      });
      return;
    }

    lockKey = `${user.id}:sahayak`;
    if (activeAiRequests.has(lockKey)) {
      res.status(429).json({
        error: isTeMode
          ? 'HopeSync సహాయక్ మీ మునుపటి సమాధానాన్ని సిద్ధం చేస్తోంది. దయచేసి కొద్దిసేపు ఆగండి.'
          : 'HopeSync Sahayak is still preparing your previous answer. Please wait.',
      });
      return;
    }
    activeAiRequests.add(lockKey);

    const [profile, finRecords, allSchemes] = await Promise.all([
      getBusinessProfileByUserId(user.id),
      getFinancialRecordsForUser(user.id),
      getAllSchemes(),
    ]);
    const summary = await computeFinancialSummary(finRecords);

    const profileContext = profile
      ? {
          businessName: profile.businessName || null,
          category: profile.category || null,
          stage: profile.businessStage || null,
          village: profile.village || null,
          district: profile.district || null,
          state: profile.state || null,
          startingBudgetINR: profile.startingBudget > 0 ? profile.startingBudget : null,
          experienceYears: profile.experienceYears > 0 ? profile.experienceYears : null,
        }
      : null;

    const financialContext =
      summary.recordCount > 0
        ? {
            recordCount: summary.recordCount,
            totalIncomeINR: summary.totalIncome,
            totalExpensesINR: summary.totalExpenses,
            totalSavingsINR: summary.totalSavings,
            netProfitOrLossINR: summary.netProfitOrLoss,
            isProfit: summary.isProfit,
            profitMarginPct: summary.profitMarginPct,
          }
        : null;

    const matchedSchemes = matchRelevantSchemes(allSchemes, profile, `${topic} ${cleanQuestion}`);

    let ragSources: RagSourceChunk[] = [];
    try {
      ragSources = await searchKnowledgeBase(`${topic} ${cleanQuestion}`, {
        userId: user.id,
        topK: 4,
      });
    } catch (err) {
      console.warn('[rag] Sahayak search fallback:', err);
    }

    const previousFeedback = await getRecentFeedbackContext(user.id);
    const answerPromise = generateSahayakResponse({
      question: cleanQuestion,
      topic: String(topic ?? 'general').slice(0, 60),
      scriptMode: mode,
      profileContext,
      financialContext,
      ragSources,
      matchedSchemes,
      previousFeedback,
    });

    const locPromise =
      mode === 'te' && (ragSources.length > 0 || matchedSchemes.length > 0)
        ? localizeRagSourcesAndSchemes({
            ragSources,
            matchedSchemes,
            targetLanguage: 'te',
          }).catch((err) => {
            console.warn('[i18n] Sahayak RAG/scheme localization fallback:', err);
            return {
              ragSources,
              matchedSchemes: matchedSchemes.map((s) => ({ ...s, name: s.nameTe || s.name })),
            };
          })
        : Promise.resolve({ ragSources, matchedSchemes });

    const [reply, localized] = await Promise.all([answerPromise, locPromise]);

    const savedRec = await saveAiRecommendationRecord(user.id, {
      moduleType: 'sahayak',
      language: mode === 'te' ? 'te' : 'en',
      prompt: cleanQuestion,
      summary: reply.directAnswer.slice(0, 180),
      responseJson: JSON.stringify({
        scriptMode: mode,
        topic,
        reply,
        matchedSchemes: localized.matchedSchemes,
        ragSources: localized.ragSources,
      }),
    });

    res.json({
      reply,
      matchedSchemes: localized.matchedSchemes,
      ragSources: localized.ragSources,
      scriptMode: mode,
      recommendationId: savedRec?.id ?? null,
    });
  } catch (error) {
    res.status(mapGeminiHttpStatus(error)).json({ error: extractGeminiErrorMessage(error) });
  } finally {
    if (lockKey) activeAiRequests.delete(lockKey);
  }
});

// Entrepreneur Guidance Feedback (STRICTLY entrepreneur-only & JWT-scoped by user.id)
const ALLOWED_HELPFUL_CHOICES = new Set(['yes', 'no', 'partially']);
const ALLOWED_IMPLEMENTED_CHOICES = new Set(['yes', 'no', 'in_progress']);
const ALLOWED_FEEDBACK_MODULES = new Set([
  'advisor',
  'loss_recovery',
  'sahayak',
  'voice',
  'start_plan',
  'product_quality',
  'financial_explain',
]);

app.get('/api/guidance-feedback', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const feedback = await getGuidanceFeedbackForUser(user.id);
    const stats = computeGuidanceFeedbackStats(feedback);
    res.json({ feedback, stats });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load guidance feedback.' });
  }
});

app.post('/api/guidance-feedback', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const {
      recommendationId,
      moduleType = 'advisor',
      guidanceSummary,
      wasHelpful,
      implementedStatus,
      notImplementedReason,
      resultAchieved,
      difficultyFaced,
      additionalGuidanceNeeded,
    } = req.body ?? {};
    const lang = resolveLang(req, user.preferredLanguage);

    const cleanModule = String(moduleType).trim();
    if (!ALLOWED_FEEDBACK_MODULES.has(cleanModule)) {
      res.status(400).json({
        error: tErr(lang, 'Invalid guidance module type.', 'సలహా విభాగం సరిగ్గా లేదు.'),
      });
      return;
    }
    const cleanHelpful = String(wasHelpful ?? '').trim();
    if (!ALLOWED_HELPFUL_CHOICES.has(cleanHelpful)) {
      res.status(400).json({
        error: tErr(
          lang,
          'Please select whether the guidance was helpful (yes, no, or partially).',
          'ఈ సలహా మీకు ఉపయోగపడిందో లేదో (అవును / కాదు / కొంతవరకు) ఎంచుకోండి.',
        ),
      });
      return;
    }
    const cleanImpl = String(implementedStatus ?? '').trim();
    if (!ALLOWED_IMPLEMENTED_CHOICES.has(cleanImpl)) {
      res.status(400).json({
        error: tErr(
          lang,
          'Please select implementation status (yes, no, or in_progress).',
          'ఈ సూచనను పాటించారో లేదో (అవును / కాదు / ప్రయత్నిస్తున్నాను) ఎంచుకోండి.',
        ),
      });
      return;
    }

    let validRecId: number | null = null;
    if (recommendationId !== undefined && recommendationId !== null && recommendationId !== '') {
      const recIdNum = Number(recommendationId);
      if (!Number.isInteger(recIdNum) || recIdNum <= 0) {
        res.status(400).json({ error: tErr(lang, 'Invalid recommendationId.', 'తప్పు సలహా ID.') });
        return;
      }
      const ownedRec = await getAiRecommendationByIdForUser(user.id, recIdNum);
      if (!ownedRec) {
        res.status(404).json({
          error: tErr(
            lang,
            'Referenced AI recommendation not found for your account.',
            'ఆ AI సలహా మీ ఖాతాలో కనిపించలేదు.',
          ),
        });
        return;
      }
      validRecId = ownedRec.id;
    }

    const cleanSummary = String(guidanceSummary ?? '').trim().slice(0, 300);
    if (!cleanSummary) {
      res.status(400).json({
        error: tErr(
          lang,
          'A short summary of the AI guidance is required.',
          'AI సలహా గురించి చిన్న సారాంశం అవసరం.',
        ),
      });
      return;
    }

    const created = await createGuidanceFeedback(user.id, {
      recommendationId: validRecId,
      moduleType: cleanModule,
      guidanceSummary: cleanSummary,
      wasHelpful: cleanHelpful as 'yes' | 'no' | 'partially',
      implementedStatus: cleanImpl as 'yes' | 'no' | 'in_progress',
      notImplementedReason:
        cleanImpl === 'no' && notImplementedReason ? String(notImplementedReason).trim().slice(0, 600) : null,
      resultAchieved: resultAchieved ? String(resultAchieved).trim().slice(0, 600) : null,
      difficultyFaced: difficultyFaced ? String(difficultyFaced).trim().slice(0, 600) : null,
      additionalGuidanceNeeded: additionalGuidanceNeeded
        ? String(additionalGuidanceNeeded).trim().slice(0, 600)
        : null,
      language: lang,
    });

    const feedback = await getGuidanceFeedbackForUser(user.id);
    const stats = computeGuidanceFeedbackStats(feedback);
    res.status(201).json({ item: created, feedback, stats });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to save guidance feedback.' });
  }
});

async function handleUpdateFeedback(req: AuthRequest, res: express.Response) {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid feedback ID.' });
      return;
    }
    const body = req.body ?? {};
    const updates: {
      wasHelpful?: 'yes' | 'no' | 'partially';
      implementedStatus?: 'yes' | 'no' | 'in_progress';
      notImplementedReason?: string | null;
      resultAchieved?: string | null;
      difficultyFaced?: string | null;
      additionalGuidanceNeeded?: string | null;
    } = {};

    if (body.wasHelpful !== undefined) {
      const val = String(body.wasHelpful).trim();
      if (!ALLOWED_HELPFUL_CHOICES.has(val)) {
        res.status(400).json({ error: 'Invalid wasHelpful value.' });
        return;
      }
      updates.wasHelpful = val as 'yes' | 'no' | 'partially';
    }
    if (body.implementedStatus !== undefined) {
      const val = String(body.implementedStatus).trim();
      if (!ALLOWED_IMPLEMENTED_CHOICES.has(val)) {
        res.status(400).json({ error: 'Invalid implementedStatus value.' });
        return;
      }
      updates.implementedStatus = val as 'yes' | 'no' | 'in_progress';
    }
    if (body.notImplementedReason !== undefined) {
      updates.notImplementedReason = body.notImplementedReason
        ? String(body.notImplementedReason).trim().slice(0, 600)
        : null;
    }
    if (body.resultAchieved !== undefined) {
      updates.resultAchieved = body.resultAchieved ? String(body.resultAchieved).trim().slice(0, 600) : null;
    }
    if (body.difficultyFaced !== undefined) {
      updates.difficultyFaced = body.difficultyFaced ? String(body.difficultyFaced).trim().slice(0, 600) : null;
    }
    if (body.additionalGuidanceNeeded !== undefined) {
      updates.additionalGuidanceNeeded = body.additionalGuidanceNeeded
        ? String(body.additionalGuidanceNeeded).trim().slice(0, 600)
        : null;
    }

    const updated = await updateGuidanceFeedback(user.id, id, updates);
    if (!updated) {
      res.status(404).json({ error: 'Feedback entry not found.' });
      return;
    }
    const feedback = await getGuidanceFeedbackForUser(user.id);
    const stats = computeGuidanceFeedbackStats(feedback);
    res.json({ item: updated, feedback, stats });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update feedback.' });
  }
}

app.put('/api/guidance-feedback/:id', requireAuth, handleUpdateFeedback);
app.patch('/api/guidance-feedback/:id', requireAuth, handleUpdateFeedback);

app.delete('/api/guidance-feedback/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid feedback ID.' });
      return;
    }
    const deleted = await deleteGuidanceFeedback(user.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Feedback entry not found.' });
      return;
    }
    const feedback = await getGuidanceFeedbackForUser(user.id);
    const stats = computeGuidanceFeedbackStats(feedback);
    res.json({ deleted: true, feedback, stats });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete feedback.' });
  }
});

// AI Product Quality & Profit Analyzer (user-scoped PostgreSQL + Gemini Multimodal + deterministic math)
const ALLOWED_PRODUCT_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

app.get('/api/product-quality', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const rows = await getProductQualityAnalysesForUser(user.id);
    const monthlySummaries = computeMonthlyProductSummaries(rows);
    const totals = rows.reduce(
      (acc, r) => {
        acc.totalRevenue += r.totalRevenueInr;
        acc.totalExpenses += r.totalExpensesInr;
        acc.totalUnsoldInventory += r.unsoldInventoryValueInr;
        acc.totalUnitsSold += r.unitsSold;
        acc.qualitySum += r.qualityScore;
        return acc;
      },
      { totalRevenue: 0, totalExpenses: 0, totalUnsoldInventory: 0, totalUnitsSold: 0, qualitySum: 0 },
    );
    const totalProfitOrLoss = totals.totalRevenue - totals.totalExpenses;
    res.json({
      records: rows.map((r) => {
        let analysis = null;
        try {
          analysis = JSON.parse(r.analysisJson);
        } catch {
          analysis = null;
        }
        return {
          ...r,
          profitMarginPct: Number(r.profitMarginPct) || 0,
          createdAt: r.createdAt ? r.createdAt.toISOString() : null,
          analysis,
        };
      }),
      monthlySummaries,
      totals: {
        totalRevenueInr: totals.totalRevenue,
        totalExpensesInr: totals.totalExpenses,
        netProfitOrLossInr: totalProfitOrLoss,
        isProfit: totalProfitOrLoss >= 0,
        unsoldInventoryValueInr: totals.totalUnsoldInventory,
        totalUnitsSold: totals.totalUnitsSold,
        avgQualityScore: rows.length > 0 ? Math.round(totals.qualitySum / rows.length) : null,
        recordCount: rows.length,
      },
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load product quality analyses.' });
  }
});

app.post(
  '/api/product-quality/analyze',
  requireAuth,
  express.json({ limit: '10mb' }),
  async (req: AuthRequest, res) => {
    let lockKey: string | null = null;
    try {
      const user = await resolveUser(req);
      const body = req.body ?? {};
      const productName = String(body.productName ?? '').trim();
      const businessCategory = String(body.businessCategory ?? 'Tailoring & Apparel').trim() || 'Tailoring & Apparel';
      const analysisMonth = String(body.analysisMonth ?? '').trim();
      const stitchingQuality = String(body.stitchingQuality ?? '').trim();
      const fittingQuality = String(body.fittingQuality ?? '').trim();
      const clothQuality = String(body.clothQuality ?? '').trim();
      const finishingQuality = String(body.finishingQuality ?? '').trim();
      const customerFeedback = String(body.customerFeedback ?? '').trim();
      const lang = resolveLang(req, user.preferredLanguage);

      if (productName.length < 2) {
        res.status(400).json({
          error: tErr(
            lang,
            'Please enter a valid product name (at least 2 characters).',
            'దయచేసి సరైన వస్తువు పేరు నమోదు చేయండి (కనీసం 2 అక్షరాలు).',
          ),
        });
        return;
      }
      if (!MONTH_PATTERN.test(analysisMonth)) {
        res.status(400).json({
          error: tErr(
            lang,
            'Please select a valid analysis month (YYYY-MM).',
            'దయచేసి సరైన నెల ఎంచుకోండి (YYYY-MM).',
          ),
        });
        return;
      }
      if (!stitchingQuality || !fittingQuality || !clothQuality || !finishingQuality) {
        res.status(400).json({
          error: tErr(
            lang,
            'Please fill in stitching, fitting, cloth quality, and finishing details.',
            'దయచేసి కుట్టు, ఫిట్టింగ్, బట్ట నాణ్యత మరియు ఫినిషింగ్ వివరాలు నింపండి.',
          ),
        });
        return;
      }

      const rawSold = Number(body.unitsSold);
      const rawUnsold = body.unitsUnsold === '' || body.unitsUnsold === undefined || body.unitsUnsold === null ? 0 : Number(body.unitsUnsold);
      const rawPrice = Number(body.sellingPriceInr);
      const rawMaterial = Number(body.materialCostPerUnitInr);
      const rawLabour = Number(body.labourCostPerUnitInr);
      const rawOther = body.otherExpensesInr === '' || body.otherExpensesInr === undefined || body.otherExpensesInr === null ? 0 : Number(body.otherExpensesInr);

      const numericChecks = [
        { name: lang === 'te' ? 'అమ్మిన వస్తువులు' : 'Products sold', val: rawSold },
        { name: lang === 'te' ? 'అమ్మని స్టాక్' : 'Unsold inventory units', val: rawUnsold },
        { name: lang === 'te' ? 'అమ్మే ధర' : 'Selling price', val: rawPrice },
        { name: lang === 'te' ? 'సరుకు ఖర్చు' : 'Material cost per unit', val: rawMaterial },
        { name: lang === 'te' ? 'కూలి ఖర్చు' : 'Labour cost per unit', val: rawLabour },
        { name: lang === 'te' ? 'ఇతర ఖర్చులు' : 'Other expenses', val: rawOther },
      ];
      for (const check of numericChecks) {
        if (!Number.isFinite(check.val) || check.val < 0) {
          res.status(400).json({
            error:
              lang === 'te'
                ? `${check.name} విలువ 0 లేదా అంతకంటే ఎక్కువ సరైన సంఖ్య అయి ఉండాలి.`
                : `${check.name} must be a valid non-negative number.`,
          });
          return;
        }
      }

      let safeImageBase64: string | null = null;
      let safeImageMime: string | null = null;
      let safeImageName: string | null = null;
      if (body.imageBase64 !== undefined && body.imageBase64 !== null && String(body.imageBase64).trim() !== '') {
        const rawB64 = String(body.imageBase64).trim().replace(/^data:[^;]+;base64,/, '');
        const rawMime = String(body.imageMimeType ?? '').split(';')[0].trim().toLowerCase();
        if (!ALLOWED_PRODUCT_IMAGE_MIMES.has(rawMime)) {
          res.status(400).json({
            error: tErr(
              lang,
              'Only JPEG, PNG, or WebP product photos are supported.',
              'JPEG, PNG లేదా WebP ఫోటోలను మాత్రమే అప్‌లోడ్ చేయగలరు.',
            ),
          });
          return;
        }
        if (rawB64.length > 6_800_000) {
          res.status(413).json({
            error: tErr(
              lang,
              'Product image is too large. Please upload an image under 5 MB.',
              'ఫోటో చాలా పెద్దదిగా ఉంది. దయచేసి 5 MB లోపు ఫోటో అప్‌లోడ్ చేయండి.',
            ),
          });
          return;
        }
        if (rawB64.length < 100) {
          res.status(400).json({
            error: tErr(
              lang,
              'Uploaded image data appears empty or corrupted.',
              'అప్‌లోడ్ చేసిన ఫోటో సరిగ్గా లేదు. దయచేసి మరో ఫోటో ప్రయత్నించండి.',
            ),
          });
          return;
        }
        safeImageBase64 = rawB64;
        safeImageMime = rawMime;
        safeImageName = String(body.imageFileName ?? 'product-photo').slice(0, 120);
      }

      lockKey = `${user.id}:product-quality`;
      if (activeAiRequests.has(lockKey)) {
        res.status(429).json({
          error: tErr(
            lang,
            'A product quality analysis is already running. Please wait a moment.',
            'వస్తువు నాణ్యత విశ్లేషణ ఇప్పటికే జరుగుతోంది. దయచేసి కొద్దిసేపు ఆగండి.',
          ),
        });
        return;
      }
      activeAiRequests.add(lockKey);

      const metrics = computeProductProfitMetrics({
        unitsSold: rawSold,
        unitsUnsold: rawUnsold,
        sellingPriceInr: rawPrice,
        materialCostPerUnitInr: rawMaterial,
        labourCostPerUnitInr: rawLabour,
        otherExpensesInr: rawOther,
      });

      const analysis = await analyzeProductQualityAndProfit({
        productName,
        businessCategory,
        analysisMonth,
        stitchingQuality,
        fittingQuality,
        clothQuality,
        finishingQuality,
        customerFeedback,
        imageBase64: safeImageBase64,
        imageMimeType: safeImageMime,
        metrics,
        language: lang,
      });

      const saved = await createProductQualityAnalysis(user.id, {
        productName: productName.slice(0, 140),
        businessCategory: businessCategory.slice(0, 100),
        analysisMonth,
        stitchingQuality: stitchingQuality.slice(0, 500),
        fittingQuality: fittingQuality.slice(0, 500),
        clothQuality: clothQuality.slice(0, 500),
        finishingQuality: finishingQuality.slice(0, 500),
        customerFeedback: customerFeedback.slice(0, 1000),
        imageAnalyzed: analysis.imageAnalysisStatus === 'analyzed',
        imageFileName: safeImageName,
        unitsSold: metrics.unitsSold,
        unitsUnsold: metrics.unitsUnsold,
        sellingPriceInr: metrics.sellingPriceInr,
        materialCostPerUnitInr: metrics.materialCostPerUnitInr,
        labourCostPerUnitInr: metrics.labourCostPerUnitInr,
        otherExpensesInr: metrics.otherExpensesInr,
        totalRevenueInr: metrics.totalRevenueInr,
        totalExpensesInr: metrics.totalExpensesInr,
        unsoldInventoryValueInr: metrics.unsoldInventoryValueInr,
        netProfitOrLossInr: metrics.netProfitOrLossInr,
        profitMarginPct: String(metrics.profitMarginPct),
        qualityScore: analysis.qualityScore,
        qualityRating: analysis.qualityRating,
        language: lang,
        analysisJson: JSON.stringify(analysis),
      });

      const allRows = await getProductQualityAnalysesForUser(user.id);
      const monthlySummaries = computeMonthlyProductSummaries(allRows);

      res.status(201).json({
        record: {
          ...saved,
          profitMarginPct: metrics.profitMarginPct,
          createdAt: saved.createdAt ? saved.createdAt.toISOString() : null,
          analysis,
        },
        metrics,
        monthlySummaries,
      });
    } catch (error) {
      res.status(mapGeminiHttpStatus(error)).json({ error: extractGeminiErrorMessage(error) });
    } finally {
      if (lockKey) activeAiRequests.delete(lockKey);
    }
  },
);

app.delete('/api/product-quality/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid record ID.' });
      return;
    }
    const deleted = await deleteProductQualityAnalysis(user.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Record not found.' });
      return;
    }
    res.json({ deleted: true, id });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete record.' });
  }
});

// Advisor Follow-Up Conversation Threads
app.get('/api/advisor/threads', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const threads = await getRecentAdvisorThreads(user.id);
    res.json({ threads });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load threads.' });
  }
});

app.get('/api/advisor/threads/:threadId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const messages = await getAdvisorMessagesForThread(user.id, String(req.params.threadId));
    res.json({ messages });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load thread messages.' });
  }
});

// Real pgvector RAG Knowledge Base APIs
app.get('/api/rag/documents', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    await ensureKnowledgeBaseSeeded();
    const documents = await listKnowledgeDocuments(user.id);
    res.json({ documents, categories: KB_CATEGORIES });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to list knowledge documents.' });
  }
});

app.post('/api/rag/search', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { query, category = null, topK = 4 } = req.body ?? {};
    const cleanQuery = String(query ?? '').trim();
    if (cleanQuery.length < 2) {
      res.status(400).json({ error: 'Search query must be at least 2 characters.' });
      return;
    }
    const results = await searchKnowledgeBase(cleanQuery, {
      userId: user.id,
      category: category ? String(category) : null,
      topK: Number(topK) || 4,
    });
    res.json({ results, query: cleanQuery });
  } catch (error) {
    res.status(mapGeminiHttpStatus(error)).json({ error: extractGeminiErrorMessage(error) });
  }
});

app.post('/api/rag/ingest', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { title, category, sourceName, sourceUrl, content } = req.body ?? {};
    const safeCategory = KB_CATEGORIES.includes(category) ? category : 'Rural Business Development';
    const result = await ingestKnowledgeDocument({
      title: String(title ?? ''),
      category: safeCategory,
      sourceName: String(sourceName ?? user.displayName ?? 'Uploaded Reference'),
      sourceUrl: String(sourceUrl ?? ''),
      docType: 'uploaded_text',
      uploadedByUserId: user.id,
      lastVerified: new Date().toISOString().slice(0, 10),
      rawContent: String(content ?? ''),
    });
    res.status(201).json(result);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to ingest document.' });
  }
});

app.post(
  '/api/rag/ingest-file',
  requireAuth,
  express.json({ limit: '8mb' }),
  async (req: AuthRequest, res) => {
    try {
      const user = await resolveUser(req);
      const { fileName, mimeType, dataBase64, category, sourceName, sourceUrl } = req.body ?? {};
      const cleanName = String(fileName ?? '').trim();
      if (!cleanName || typeof dataBase64 !== 'string' || dataBase64.length < 20) {
        res.status(400).json({ error: 'A valid .txt, .md, .csv, or .pdf file is required.' });
        return;
      }
      if (dataBase64.length > 6_500_000) {
        res.status(413).json({ error: 'File is too large. Please upload a document under 4 MB.' });
        return;
      }

      const lowerName = cleanName.toLowerCase();
      const lowerMime = String(mimeType ?? '').toLowerCase();
      let extractedText = '';
      let docType: 'uploaded_text' | 'uploaded_pdf' = 'uploaded_text';

      if (lowerMime.includes('pdf') || lowerName.endsWith('.pdf')) {
        docType = 'uploaded_pdf';
        extractedText = await extractTextFromPdfBase64(dataBase64);
      } else if (
        lowerMime.startsWith('text/') ||
        lowerName.endsWith('.txt') ||
        lowerName.endsWith('.md') ||
        lowerName.endsWith('.csv')
      ) {
        extractedText = Buffer.from(dataBase64, 'base64').toString('utf8');
      } else {
        res.status(400).json({ error: 'Supported file formats: .txt, .md, .csv, and .pdf.' });
        return;
      }

      if (extractedText.trim().length < 40) {
        res.status(400).json({ error: 'Could not extract enough readable text (minimum 40 characters).' });
        return;
      }

      const safeCategory = KB_CATEGORIES.includes(category) ? category : 'Rural Business Development';
      const title = cleanName.replace(/\.(pdf|txt|md|csv)$/i, '');
      const result = await ingestKnowledgeDocument({
        title,
        category: safeCategory,
        sourceName: String(sourceName || `Uploaded file: ${cleanName}`),
        sourceUrl: String(sourceUrl || ''),
        docType,
        uploadedByUserId: user.id,
        lastVerified: new Date().toISOString().slice(0, 10),
        rawContent: extractedText,
      });

      res.status(201).json({ ...result, title, extractedChars: extractedText.length });
    } catch (error) {
      res.status(mapGeminiHttpStatus(error)).json({ error: extractGeminiErrorMessage(error) });
    }
  },
);

app.delete('/api/rag/documents/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const docId = Number(req.params.id);
    if (!Number.isInteger(docId) || docId <= 0) {
      res.status(400).json({ error: 'Invalid document ID.' });
      return;
    }
    const deleted = await deleteUserKnowledgeDocument(user.id, docId);
    if (!deleted) {
      res.status(404).json({ error: 'User-uploaded document not found.' });
      return;
    }
    res.json({ deleted: true, id: docId });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete document.' });
  }
});

app.use(
  (
    err: { type?: string; status?: number; statusCode?: number; message?: string } | undefined,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    if (!err) {
      next();
      return;
    }
    const status = err.status ?? err.statusCode;
    if (req.path.startsWith('/api/')) {
      if (err.type === 'entity.too.large' || status === 413) {
        const msg =
          req.path === '/api/product-quality/analyze'
            ? 'Product photo is too large. Please upload an image under 5 MB.'
            : req.path === '/api/rag/ingest-file'
              ? 'Document is too large. Please upload a smaller file.'
              : 'Audio clip or request payload is too large. Please keep recordings under 60 seconds.';
        res.status(413).json({ error: msg });
        return;
      }
      if (err.type === 'entity.parse.failed' || status === 400) {
        res.status(400).json({ error: 'Invalid request payload format.' });
        return;
      }
      res.status(typeof status === 'number' && status >= 400 ? status : 500).json({
        error: err.message || 'Unexpected server error.',
      });
      return;
    }
    next(err);
  },
);

async function startServer() {
  await ensureCatalogSeeded().catch((err) => {
    console.error('Initial catalog seed deferred:', err);
  });
  // Seed pgvector knowledge base in the background so port 3000 accepts connections immediately
  void ensureKnowledgeBaseSeeded().catch((err) => {
    console.error('Background RAG KB seed error:', err);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(3000, '0.0.0.0', () => {
    console.log('HopeSync server listening on http://0.0.0.0:3000');
  });
}

startServer();
