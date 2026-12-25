import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter, useLocation, useNavigate } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { Sprout } from 'lucide-react';
import { AppShell } from './components/AppShell.tsx';
import {
  computeLocalSummary,
  DEMO_LOSS_RECORDS,
  DEMO_PLANS,
  DEMO_PROFILE,
  DEMO_RECORDS,
} from './lib/demoPreviewData.ts';
import {
  getAccessToken,
  loginWithEmail,
  logoutEmailSession,
  registerWithEmail,
  restoreEmailSession,
} from './lib/authClient.ts';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import { AdvisorPage } from './pages/AdvisorAndVisualizerPages.tsx';
import { BusinessProfilePage, DashboardPage } from './pages/DashboardAndProfilePages.tsx';
import { FinancialManagementPage, LossRecoveryPage } from './pages/FinancialAndLossPages.tsx';
import {
  LossRecoveryStagePage,
  RunningBusinessPage,
  StageSelectPage,
  StartBusinessPage,
} from './pages/HopeSyncStagePages.tsx';
import { LandingAndAuthPages } from './pages/LandingAndAuthPages.tsx';
import {
  LoanGuidancePage,
  MarketAnalysisPage,
  SchemesPage,
} from './pages/MarketSchemesLoansPages.tsx';
import { ProductQualityPage } from './pages/ProductQualityPage.tsx';
import { SahayakPage } from './pages/SahayakPage.tsx';
import { SimulatorPage } from './pages/SimulatorPage.tsx';
import {
  ReportsPage,
  SettingsPage,
  SkillsPage,
  VoiceAssistantPage,
} from './pages/VoiceSkillsReportsSettingsPages.tsx';
import type {
  AiHistoryItem,
  AppPage,
  AppUser,
  BusinessProfile,
  BusinessStage,
  EntrepreneurSkill,
  FinancialRecord,
  FinancialSummary,
  GovernmentScheme,
  ImprovementPlanItem,
  LanguageCode,
  LoanProduct,
  LossRecord,
  MarketReference,
  SavedBusinessPlan,
} from './types/app.ts';

const EMPTY_SUMMARY: FinancialSummary = {
  totalIncome: 0,
  totalExpenses: 0,
  totalSavings: 0,
  netProfitOrLoss: 0,
  status: 'NO_DATA',
  isProfit: true,
  profitMarginPct: null,
  recordedBusinessDays: 0,
  avgDailyRevenue: null,
  avgDailyExpenses: null,
  recordCount: 0,
  monthlySeries: [],
  expenseBreakdown: [],
};

const PUBLIC_PAGES = new Set<AppPage>(['home', 'login', 'register', 'schemes', 'loans', 'market']);

const PAGE_TO_PATH: Record<AppPage, string> = {
  home: '/',
  login: '/login',
  register: '/register',
  'stage-select': '/stage-select',
  start: '/start',
  running: '/running',
  loss: '/loss',
  dashboard: '/dashboard',
  profile: '/profile',
  advisor: '/advisor',
  sahayak: '/sahayak',
  financials: '/financials',
  'product-quality': '/product-quality',
  simulator: '/simulator',
  'loss-recovery': '/loss-recovery',
  market: '/market',
  schemes: '/schemes',
  loans: '/loans',
  voice: '/voice',
  skills: '/skills',
  reports: '/reports',
  settings: '/settings',
};

const PATH_TO_PAGE: Record<string, AppPage> = Object.entries(PAGE_TO_PATH).reduce(
  (acc, [pg, pth]) => {
    acc[pth] = pg as AppPage;
    return acc;
  },
  {} as Record<string, AppPage>,
);

function HopeSyncRouterApp() {
  const location = useLocation();
  const navigate = useNavigate();
  const page: AppPage = PATH_TO_PAGE[location.pathname] ?? 'home';

  const goToPage = useCallback(
    (nextPage: AppPage, replace = false) => {
      const target = PAGE_TO_PATH[nextPage] ?? '/';
      if (location.pathname !== target) {
        navigate(target, { replace });
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [location.pathname, navigate],
  );

  const [authReady, setAuthReady] = useState(false);
  const [firebaseSignedIn, setFirebaseSignedIn] = useState(false);
  const [emailSignedIn, setEmailSignedIn] = useState(false);
  const isAuthenticated = firebaseSignedIn || emailSignedIn;
  const [demoPreview, setDemoPreview] = useState(false);
  const [language, setLanguage] = useState<LanguageCode>(() => {
    try {
      const saved = window.localStorage.getItem('hopesync_language');
      return saved === 'te' ? 'te' : 'en';
    } catch {
      return 'en';
    }
  });
  const manualLangChosenRef = useRef(false);

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      window.localStorage.setItem('hopesync_language', language);
    } catch {
      // Ignore storage errors
    }
  }, [language]);

  const [user, setUser] = useState<AppUser | null>(null);
  const [profile, setProfile] = useState<BusinessProfile | null>(null);
  const [records, setRecords] = useState<FinancialRecord[]>([]);
  const [summary, setSummary] = useState<FinancialSummary>(EMPTY_SUMMARY);
  const [expectedWorkingDays, setExpectedWorkingDays] = useState<number>(26);
  const [lossRecords, setLossRecords] = useState<LossRecord[]>([]);
  const [plans, setPlans] = useState<ImprovementPlanItem[]>([]);
  const [savedPlans, setSavedPlans] = useState<SavedBusinessPlan[]>([]);
  const [aiHistory, setAiHistory] = useState<AiHistoryItem[]>([]);
  const [skills, setSkills] = useState<EntrepreneurSkill[]>([]);
  const [schemes, setSchemes] = useState<GovernmentScheme[]>([]);
  const [loans, setLoans] = useState<LoanProduct[]>([]);
  const [marketRefs, setMarketRefs] = useState<MarketReference[]>([]);
  const [loadingAction, setLoadingAction] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [advisorLaunchPrompt, setAdvisorLaunchPrompt] = useState<{
    id: number;
    question: string;
    focusArea?: string;
  } | null>(null);

  const loadPublicCatalogs = useCallback(async () => {
    try {
      const [sRes, lRes, mRes, skRes] = await Promise.all([
        fetch('/api/schemes'),
        fetch('/api/loans'),
        fetch('/api/market'),
        fetch('/api/skills/catalog'),
      ]);
      if (sRes.ok) {
        const sData = await sRes.json();
        setSchemes(sData.schemes ?? []);
      }
      if (lRes.ok) {
        const lData = await lRes.json();
        setLoans(lData.loans ?? []);
      }
      if (mRes.ok) {
        const mData = await mRes.json();
        setMarketRefs(mData.references ?? []);
      }
      if (skRes.ok) {
        const skData = await skRes.json();
        setSkills((prev) => (prev.length > 0 ? prev : skData.skills ?? []));
      }
    } catch (err) {
      console.error('Failed to load reference catalogs:', err);
    }
  }, []);

  const loadPrivateWorkspace = useCallback(async (): Promise<BusinessProfile | null> => {
    setWorkspaceLoading(true);
    setWorkspaceError(null);
    try {
      const [meRes, finRes, lossRes, histRes, skillRes, plansRes] = await Promise.all([
        authFetch('/api/me'),
        authFetch('/api/financials'),
        authFetch('/api/loss-recovery'),
        authFetch('/api/ai/history'),
        authFetch('/api/skills'),
        authFetch('/api/plans'),
      ]);
      let loadedProfile: BusinessProfile | null = null;
      if (meRes.ok) {
        const me = await meRes.json();
        setUser(me.user);
        loadedProfile = me.businessProfile ?? null;
        setProfile(loadedProfile);
        if (
          !manualLangChosenRef.current &&
          (me.user?.preferredLanguage === 'te' || me.user?.preferredLanguage === 'en')
        ) {
          setLanguage(me.user.preferredLanguage);
        }
      } else {
        throw new Error(
          language === 'te'
            ? 'మీ ఖాతా వివరాలను ధృవీకరించలేకపోయాము.'
            : 'Could not verify your account workspace.',
        );
      }
      if (finRes.ok) {
        const fin = await finRes.json();
        setRecords(fin.records ?? []);
        setSummary(fin.summary ?? EMPTY_SUMMARY);
        if (typeof fin.expectedWorkingDays === 'number') {
          setExpectedWorkingDays(fin.expectedWorkingDays);
        }
      }
      if (lossRes.ok) {
        const loss = await lossRes.json();
        setLossRecords(loss.lossRecords ?? []);
        setPlans(loss.plans ?? []);
      }
      if (histRes.ok) {
        const hist = await histRes.json();
        setAiHistory(hist.history ?? []);
      }
      if (skillRes.ok) {
        const sk = await skillRes.json();
        setSkills(sk.skills ?? []);
      }
      if (plansRes.ok) {
        const sp = await plansRes.json();
        setSavedPlans(sp.plans ?? []);
      }
      return loadedProfile;
    } catch (err) {
      setWorkspaceError(
        err instanceof Error
          ? err.message
          : language === 'te'
            ? 'ప్రస్తుతం మీ వ్యాపార డేటాను లోడ్ చేయలేకపోతున్నాము.'
            : 'Unable to sync workspace data right now.',
      );
      return null;
    } finally {
      setWorkspaceLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPublicCatalogs();
  }, [loadPublicCatalogs]);

  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      if (fbUser) {
        setFirebaseSignedIn(true);
        setEmailSignedIn(false);
        setDemoPreview(false);
        const loadedProfile = await loadPrivateWorkspace();
        if (active && (location.pathname === '/login' || location.pathname === '/register')) {
          goToPage(loadedProfile?.businessStage ? 'dashboard' : 'stage-select', true);
        }
        if (active) setAuthReady(true);
        return;
      }

      setFirebaseSignedIn(false);
      if (getAccessToken()) {
        if (active) setAuthReady(true);
        return;
      }

      const restored = await restoreEmailSession();
      if (!active) return;
      if (restored) {
        setEmailSignedIn(true);
        setUser(restored.user);
        setDemoPreview(false);
        const loadedProfile = await loadPrivateWorkspace();
        if (active && (location.pathname === '/login' || location.pathname === '/register')) {
          goToPage(loadedProfile?.businessStage ? 'dashboard' : 'stage-select', true);
        }
      } else {
        setEmailSignedIn(false);
        setUser(null);
        setProfile(null);
        setRecords([]);
        setSummary(EMPTY_SUMMARY);
        setLossRecords([]);
        setPlans([]);
        setSavedPlans([]);
        setAiHistory([]);
      }
      if (active) setAuthReady(true);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [loadPrivateWorkspace, goToPage, location.pathname]);

  // Redirect unauthenticated visits on private routes to /login once auth check settles
  useEffect(() => {
    if (authReady && !isAuthenticated && !demoPreview && !PUBLIC_PAGES.has(page)) {
      goToPage('login', true);
    }
  }, [authReady, isAuthenticated, demoPreview, page, goToPage]);

  const startDemoPreview = () => {
    setDemoPreview(true);
    setProfile({ ...DEMO_PROFILE, businessStage: 'running' });
    setRecords(DEMO_RECORDS);
    setSummary(computeLocalSummary(DEMO_RECORDS));
    setPlans(DEMO_PLANS);
    setLossRecords(DEMO_LOSS_RECORDS);
    setSavedPlans([]);
    setWorkspaceError(null);
    goToPage('dashboard');
  };

  const exitDemoPreview = () => {
    setDemoPreview(false);
    setProfile(null);
    setRecords([]);
    setSummary(EMPTY_SUMMARY);
    setPlans([]);
    setSavedPlans([]);
    setLossRecords([]);
    goToPage('home');
  };

  const handleNavigate = (nextPage: AppPage) => {
    if (!isAuthenticated && !demoPreview && !PUBLIC_PAGES.has(nextPage)) {
      goToPage('login');
      return;
    }
    goToPage(nextPage);
  };

  const handleGoogleSignIn = async () => {
    await logoutEmailSession();
    setEmailSignedIn(false);
    const cred = await signInWithGoogle();
    const idToken = await cred.user.getIdToken();
    const syncRes = await fetch('/api/auth/google', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
    });
    if (!syncRes.ok) {
      await logOut();
      const errData = (await syncRes.json().catch(() => ({}))) as { error?: string };
      throw new Error(
        errData.error ||
          (language === 'te'
            ? 'మీ గూగుల్ ఖాతాను కనెక్ట్ చేయలేకపోయాము.'
            : 'Could not sync your Google account.'),
      );
    }
    setFirebaseSignedIn(true);
    setDemoPreview(false);
    const loadedProfile = await loadPrivateWorkspace();
    goToPage(loadedProfile?.businessStage ? 'dashboard' : 'stage-select');
  };

  const handleEmailLogin = async (params: { email: string; password: string }) => {
    if (firebaseSignedIn) {
      await logOut();
      setFirebaseSignedIn(false);
    }
    const result = await loginWithEmail(params);
    setUser(result.user);
    setEmailSignedIn(true);
    setDemoPreview(false);
    const loadedProfile = await loadPrivateWorkspace();
    goToPage(loadedProfile?.businessStage ? 'dashboard' : 'stage-select');
  };

  const handleEmailRegister = async (params: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
  }): Promise<string> => {
    if (firebaseSignedIn) {
      await logOut();
      setFirebaseSignedIn(false);
    }
    const result = await registerWithEmail(params);
    setUser(result.user);
    setEmailSignedIn(true);
    setDemoPreview(false);
    await loadPrivateWorkspace();
    goToPage('stage-select');
    return result.message;
  };

  const handleSignOut = async () => {
    await logoutEmailSession();
    setEmailSignedIn(false);
    if (auth.currentUser) {
      await logOut();
    }
    setFirebaseSignedIn(false);
    setUser(null);
    setProfile(null);
    setRecords([]);
    setSummary(EMPTY_SUMMARY);
    setLossRecords([]);
    setPlans([]);
    setSavedPlans([]);
    setAiHistory([]);
    setDemoPreview(false);
    goToPage('home');
  };

  const handleSelectStage = async (stage: BusinessStage) => {
    if (demoPreview && !isAuthenticated) {
      setProfile((prev) => ({ ...(prev ?? DEMO_PROFILE), businessStage: stage }));
      goToPage(stage);
      return;
    }
    const res = await authFetch('/api/stage', {
      method: 'PUT',
      body: JSON.stringify({ stage }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(
        data.error ||
          (language === 'te'
            ? 'ఎంచుకున్న వ్యాపార దశను సేవ్ చేయలేకపోయాము.'
            : 'Could not save selected stage.'),
      );
    }
    setProfile(data.profile);
    goToPage(stage);
  };

  const handleDeleteSavedPlan = async (id: number) => {
    if (demoPreview && !isAuthenticated) return;
    const res = await authFetch(`/api/plans/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setSavedPlans((prev) => prev.filter((p) => p.id !== id));
    }
  };

  const handleLanguageChange = async (nextLang: LanguageCode) => {
    manualLangChosenRef.current = true;
    setLanguage(nextLang);
    try {
      window.localStorage.setItem('hopesync_language', nextLang);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
    if (isAuthenticated) {
      try {
        const res = await authFetch('/api/me', {
          method: 'PATCH',
          body: JSON.stringify({ preferredLanguage: nextLang }),
        });
        if (res.ok) {
          const data = await res.json();
          setUser(data.user);
        }
      } catch (err) {
        console.error('Language sync failed:', err);
      }
    }
  };

  const handleSaveProfile = async (payload: {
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
  }) => {
    if (demoPreview && !isAuthenticated) {
      setProfile({ ...DEMO_PROFILE, ...payload, isDemo: true });
      return;
    }
    const res = await authFetch('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(
        data.error ||
          (language === 'te' ? 'ప్రొఫైల్ సేవ్ కాలేదు.' : 'Failed to save profile.'),
      );
    }
    setProfile(data.profile);
  };

  const handleLoadDemo = async () => {
    if (demoPreview && !isAuthenticated) {
      startDemoPreview();
      return;
    }
    setLoadingAction(true);
    try {
      const res = await authFetch('/api/demo/load', { method: 'POST' });
      if (res.ok) {
        await loadPrivateWorkspace();
      }
    } finally {
      setLoadingAction(false);
    }
  };

  const handleClearDemo = async () => {
    if (demoPreview && !isAuthenticated) {
      exitDemoPreview();
      return;
    }
    setLoadingAction(true);
    try {
      const res = await authFetch('/api/demo/clear', { method: 'POST' });
      if (res.ok) {
        await loadPrivateWorkspace();
      }
    } finally {
      setLoadingAction(false);
    }
  };

  const handleAddRecord = async (data: {
    recordType: 'income' | 'expense' | 'savings';
    category: string;
    amount: string;
    description: string;
    recordDate: string;
    workingDays?: number;
    month?: string | null;
  }) => {
    if (demoPreview && !isAuthenticated) {
      const numeric = Number(data.amount);
      const next: FinancialRecord = {
        id: Date.now(),
        userId: 0,
        businessId: 0,
        recordType: data.recordType,
        category: data.category,
        amount: numeric,
        amountDecimal: numeric.toFixed(2),
        description: data.description,
        recordDate: data.recordDate,
      };
      const updated = [next, ...records];
      setRecords(updated);
      setSummary(computeLocalSummary(updated));
      return;
    }
    const res = await authFetch('/api/financials', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    const body = await res.json();
    if (!res.ok) {
      throw new Error(
        body.error ||
          (language === 'te'
            ? 'ఆర్థిక నమోదు సేవ్ కాలేదు.'
            : 'Failed to add financial record.'),
      );
    }
    if (Array.isArray(body.records)) setRecords(body.records);
    if (body.summary) setSummary(body.summary);
    else await loadPrivateWorkspace();
  };

  const handleUpdateRecord = async (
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
  ) => {
    if (demoPreview && !isAuthenticated) {
      const numeric = Number(data.amount);
      const updated = records.map((r) =>
        r.id === id
          ? {
              ...r,
              recordType: data.recordType,
              category: data.category,
              amount: numeric,
              amountDecimal: numeric.toFixed(2),
              description: data.description,
              recordDate: data.recordDate,
            }
          : r,
      );
      setRecords(updated);
      setSummary(computeLocalSummary(updated));
      return;
    }
    const res = await authFetch(`/api/financials/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    const body = await res.json();
    if (!res.ok) {
      throw new Error(
        body.error ||
          (language === 'te'
            ? 'ఆర్థిక నమోదు అప్‌డేట్ కాలేదు.'
            : 'Failed to update financial record.'),
      );
    }
    if (Array.isArray(body.records)) setRecords(body.records);
    if (body.summary) setSummary(body.summary);
    else await loadPrivateWorkspace();
  };

  const handleDeleteRecord = async (id: number, workingDays?: number, month?: string | null) => {
    if (demoPreview && !isAuthenticated) {
      const updated = records.filter((r) => r.id !== id);
      setRecords(updated);
      setSummary(computeLocalSummary(updated));
      return;
    }
    const qs = new URLSearchParams();
    if (workingDays) qs.set('workingDays', String(workingDays));
    if (month) qs.set('month', month);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await authFetch(`/api/financials/${id}${suffix}`, { method: 'DELETE' });
    if (res.ok) {
      const body = await res.json().catch(() => null);
      if (Array.isArray(body?.records)) setRecords(body.records);
      if (body?.summary) setSummary(body.summary);
      else await loadPrivateWorkspace();
    }
  };

  const handleChangeWorkingDays = async (workingDays: number, month?: string | null) => {
    setExpectedWorkingDays(workingDays);
    if (demoPreview && !isAuthenticated) return;
    const res = await authFetch('/api/financials/working-days', {
      method: 'PATCH',
      body: JSON.stringify({ expectedWorkingDays: workingDays, month }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(
        body?.error ||
          (language === 'te'
            ? 'పని రోజుల సంఖ్య అప్‌డేట్ కాలేదు.'
            : 'Failed to update expected working days.'),
      );
    }
    if (typeof body?.expectedWorkingDays === 'number') setExpectedWorkingDays(body.expectedWorkingDays);
    if (body?.summary) setSummary(body.summary);
  };

  const handleChangePredictionMonth = async (month: string | null, workingDays: number) => {
    if (demoPreview && !isAuthenticated) return;
    const qs = new URLSearchParams({ workingDays: String(workingDays) });
    if (month) qs.set('month', month);
    const res = await authFetch(`/api/financials?${qs.toString()}`);
    if (res.ok) {
      const body = await res.json().catch(() => null);
      if (body?.summary) setSummary(body.summary);
      if (Array.isArray(body?.records)) setRecords(body.records);
    }
  };

  const handleUpdatePlanStatus = async (
    id: number,
    status: 'pending' | 'in_progress' | 'completed',
  ) => {
    if (demoPreview && !isAuthenticated) {
      setPlans((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
      return;
    }
    const res = await authFetch(`/api/improvement-plans/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setPlans((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
    }
  };

  const handleUpdateVoiceConsent = async (granted: boolean) => {
    if (demoPreview && !isAuthenticated) return;
    const res = await authFetch('/api/me', {
      method: 'PATCH',
      body: JSON.stringify({ voiceConsentGranted: granted }),
    });
    if (res.ok) {
      const data = await res.json();
      setUser(data.user);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F8F7] flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#14532D] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-gray-600 font-medium">
            {language === 'te' ? 'HopeSync లోడ్ అవుతోంది...' : 'Loading HopeSync...'}
          </p>
        </div>
      </div>
    );
  }

  if (page === 'home' || page === 'login' || page === 'register') {
    return (
      <LandingAndAuthPages
        page={page}
        language={language}
        onLanguageChange={handleLanguageChange}
        onNavigate={handleNavigate}
        onGoogleSignIn={handleGoogleSignIn}
        onEmailLogin={handleEmailLogin}
        onEmailRegister={handleEmailRegister}
        onStartDemoPreview={startDemoPreview}
        isAuthenticated={isAuthenticated}
      />
    );
  }

  if (!isAuthenticated && !demoPreview && (page === 'schemes' || page === 'loans' || page === 'market')) {
    return (
      <div className="min-h-screen bg-[#F6F8F7] flex flex-col">
        <header className="bg-white border-b border-[#E2E8E5] sticky top-0 z-30">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
            <button
              type="button"
              onClick={() => handleNavigate('home')}
              className="flex items-center gap-2 font-display text-lg font-bold text-[#14532D] whitespace-nowrap shrink-0"
            >
              <Sprout className="w-5 h-5" />
              <span>HopeSync</span>
            </button>
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-gray-600">
              <button type="button" onClick={() => handleNavigate('home')} className="hover:text-[#14532D]">
                {language === 'te' ? 'హోమ్' : 'Home'}
              </button>
              <button type="button" onClick={() => handleNavigate('schemes')} className="hover:text-[#14532D]">
                {language === 'te' ? 'పథకాలు' : 'Schemes'}
              </button>
              <button type="button" onClick={() => handleNavigate('loans')} className="hover:text-[#14532D]">
                {language === 'te' ? 'రుణాలు' : 'Loans'}
              </button>
              <button type="button" onClick={() => handleNavigate('market')} className="hover:text-[#14532D]">
                {language === 'te' ? 'మార్కెట్' : 'Market'}
              </button>
            </nav>
            <div className="flex items-center gap-2.5 shrink-0">
              <div
                className="flex items-center p-0.5 bg-[#F6F8F7] rounded-lg border border-[#E2E8E5]"
                role="group"
                aria-label={language === 'te' ? 'భాష మార్చండి' : 'Language toggle'}
              >
                <button
                  type="button"
                  onClick={() => handleLanguageChange('en')}
                  className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    language === 'en' ? 'bg-white text-[#14532D] shadow-sm font-semibold' : 'text-gray-600'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => handleLanguageChange('te')}
                  className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    language === 'te' ? 'bg-white text-[#14532D] shadow-sm font-semibold' : 'text-gray-600'
                  }`}
                >
                  తెలుగు
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleNavigate('login')}
                className="px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
              >
                {language === 'te' ? 'లాగిన్' : 'Sign In'}
              </button>
            </div>
          </div>
        </header>
        <main className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-8 flex-1">
          {page === 'schemes' && <SchemesPage language={language} schemes={schemes} />}
          {page === 'loans' && <LoanGuidancePage language={language} loans={loans} />}
          {page === 'market' && (
            <MarketAnalysisPage language={language} profile={null} references={marketRefs} />
          )}
        </main>
      </div>
    );
  }

  return (
    <AppShell
      currentPage={page}
      onNavigate={handleNavigate}
      user={user}
      profile={profile}
      language={language}
      onLanguageChange={handleLanguageChange}
      onSignOut={handleSignOut}
      onClearDemo={handleClearDemo}
      isDemoPreview={demoPreview && !isAuthenticated}
      onSignInClick={() => goToPage('login')}
    >
      {workspaceError && (
        <div className="mb-5 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-center justify-between gap-4">
          <span>{workspaceError}</span>
          <button
            type="button"
            onClick={() => void loadPrivateWorkspace()}
            className="px-3 py-1.5 rounded-lg bg-red-700 text-white text-xs font-semibold shrink-0"
          >
            {language === 'te' ? 'మళ్ళీ ప్రయత్నించండి' : 'Retry Sync'}
          </button>
        </div>
      )}

      {workspaceLoading && !profile && (
        <div className="mb-5 p-4 rounded-xl bg-white border border-[#E2E8E5] text-xs text-gray-600 flex items-center gap-2.5">
          <div className="w-4 h-4 border-2 border-[#14532D] border-t-transparent rounded-full animate-spin" />
          <span>
            {language === 'te'
              ? 'మీ వ్యాపార వివరాలు మరియు ఆర్థిక లెక్కలను లోడ్ చేస్తున్నాము...'
              : 'Syncing your business profile and financial ledger...'}
          </span>
        </div>
      )}

      {page === 'stage-select' && (
        <StageSelectPage
          language={language}
          currentStage={profile?.businessStage ?? null}
          onSelectStage={handleSelectStage}
        />
      )}

      {page === 'start' && (
        <StartBusinessPage
          language={language}
          profile={profile}
          onNavigate={handleNavigate}
          onStartupSaved={async () => {
            await loadPrivateWorkspace();
          }}
          onPlanSaved={async () => {
            await loadPrivateWorkspace();
          }}
          isAuthenticated={isAuthenticated}
        />
      )}

      {page === 'running' && (
        <RunningBusinessPage
          language={language}
          profile={profile}
          records={records}
          summary={summary}
          expectedWorkingDays={expectedWorkingDays}
          plans={plans}
          isAuthenticated={isAuthenticated}
          onAddRecord={handleAddRecord}
          onUpdateRecord={handleUpdateRecord}
          onDeleteRecord={handleDeleteRecord}
          onChangeWorkingDays={handleChangeWorkingDays}
          onChangePredictionMonth={handleChangePredictionMonth}
          onAskAiAboutFinances={(prompt) => {
            setAdvisorLaunchPrompt({
              id: Date.now(),
              question: prompt,
              focusArea: 'Business Improvement Suggestions',
            });
            handleNavigate('advisor');
          }}
          onNavigate={handleNavigate}
        />
      )}

      {page === 'loss' && (
        <LossRecoveryStagePage
          language={language}
          profile={profile}
          summary={summary}
          onNavigate={handleNavigate}
          onRecoverySaved={async () => {
            await loadPrivateWorkspace();
          }}
          isAuthenticated={isAuthenticated}
        />
      )}

      {page === 'dashboard' && (
        <DashboardPage
          language={language}
          user={user}
          profile={profile}
          summary={summary}
          plans={plans}
          savedPlans={savedPlans}
          aiHistory={aiHistory}
          onNavigate={handleNavigate}
          onLoadDemo={handleLoadDemo}
          onDeleteSavedPlan={handleDeleteSavedPlan}
          loadingAction={loadingAction}
        />
      )}

      {page === 'profile' && (
        <BusinessProfilePage
          language={language}
          profile={profile}
          onSaveProfile={handleSaveProfile}
          onLoadDemo={handleLoadDemo}
        />
      )}

      {page === 'financials' && (
        <FinancialManagementPage
          language={language}
          profile={profile}
          records={records}
          summary={summary}
          expectedWorkingDays={expectedWorkingDays}
          onAddRecord={handleAddRecord}
          onUpdateRecord={handleUpdateRecord}
          onDeleteRecord={handleDeleteRecord}
          onChangeWorkingDays={handleChangeWorkingDays}
          onChangePredictionMonth={handleChangePredictionMonth}
        />
      )}

      {page === 'product-quality' && (
        <ProductQualityPage
          language={language}
          profile={profile}
          isAuthenticated={isAuthenticated}
          onNavigate={handleNavigate}
        />
      )}

      {page === 'loss-recovery' && (
        <LossRecoveryPage
          language={language}
          summary={summary}
          lossRecords={lossRecords}
          plans={plans}
          onRefreshRecovery={async () => {
            await loadPrivateWorkspace();
          }}
          onUpdatePlanStatus={handleUpdatePlanStatus}
        />
      )}

      {page === 'advisor' && (
        <AdvisorPage
          language={language}
          profile={profile}
          history={aiHistory}
          onRefreshHistory={async () => {
            await loadPrivateWorkspace();
          }}
          launchPrompt={advisorLaunchPrompt}
          onLaunchPromptConsumed={() => setAdvisorLaunchPrompt(null)}
        />
      )}

      {page === 'sahayak' && (
        <SahayakPage
          language={language}
          isAuthenticated={isAuthenticated}
          onNavigate={handleNavigate}
        />
      )}

      {page === 'simulator' && (
        <SimulatorPage
          language={language}
          profile={profile}
          summary={summary}
          isAuthenticated={isAuthenticated}
          onNavigate={handleNavigate}
        />
      )}

      {page === 'market' && (
        <MarketAnalysisPage language={language} profile={profile} references={marketRefs} />
      )}

      {page === 'schemes' && <SchemesPage language={language} schemes={schemes} />}

      {page === 'loans' && <LoanGuidancePage language={language} loans={loans} />}

      {page === 'voice' && (
        <VoiceAssistantPage
          language={language}
          onLanguageChange={handleLanguageChange}
          user={user}
          onUpdateVoiceConsent={handleUpdateVoiceConsent}
          isAuthenticated={isAuthenticated}
        />
      )}

      {page === 'skills' && (
        <SkillsPage
          language={language}
          skills={skills}
          onRefreshSkills={async () => {
            await loadPrivateWorkspace();
          }}
        />
      )}

      {page === 'reports' && (
        <ReportsPage
          language={language}
          profile={profile}
          records={records}
          summary={summary}
          plans={plans}
          skills={skills}
        />
      )}

      {page === 'settings' && (
        <SettingsPage
          language={language}
          onLanguageChange={handleLanguageChange}
          user={user}
          profile={profile}
          onLoadDemo={handleLoadDemo}
          onClearData={handleClearDemo}
          onUpdateVoiceConsent={handleUpdateVoiceConsent}
        />
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <HopeSyncRouterApp />
    </BrowserRouter>
  );
}
