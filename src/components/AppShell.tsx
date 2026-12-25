import { useState, type ReactNode } from 'react';
import {
  BarChart3,
  BookOpen,
  Briefcase,
  Compass,
  Globe,
  HelpCircle,
  Landmark,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  MessageSquareText,
  Mic,
  Rocket,
  Settings,
  ShieldAlert,
  Sprout,
  Store,
  X,
} from 'lucide-react';
import { NAV_LABELS, SIDEBAR_GROUP_LABELS, UI_TEXT } from '../lib/i18n.ts';
import type { AppPage, AppUser, BusinessProfile, BusinessStage, LanguageCode } from '../types/app.ts';

interface AppShellProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
  user: AppUser | null;
  profile: BusinessProfile | null;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  onSignOut: () => void;
  onClearDemo: () => void;
  isDemoPreview?: boolean;
  onSignInClick?: () => void;
  children: ReactNode;
}

const STAGE_META: Record<BusinessStage, { label: string; labelTe: string; page: AppPage }> = {
  start: { label: 'Stage 1: Start', labelTe: 'దశ 1: ప్రారంభం', page: 'start' },
  running: { label: 'Stage 2: Running', labelTe: 'దశ 2: నిర్వహణ', page: 'running' },
  loss: { label: 'Stage 3: Recovery', labelTe: 'దశ 3: పునరుద్ధరణ', page: 'loss' },
};

const WORKSPACE_SECTIONS: Array<{
  group: string;
  items: Array<{ page: AppPage; icon: typeof LayoutDashboard }>;
}> = [
  {
    group: 'Stage Workspace',
    items: [
      { page: 'stage-select', icon: Layers },
      { page: 'start', icon: Rocket },
      { page: 'running', icon: Store },
      { page: 'loss', icon: LifeBuoy },
    ],
  },
  {
    group: 'Overview & Advisory',
    items: [
      { page: 'dashboard', icon: LayoutDashboard },
      { page: 'sahayak', icon: HelpCircle },
      { page: 'advisor', icon: MessageSquareText },
      { page: 'voice', icon: Mic },
    ],
  },
  {
    group: 'Opportunities & Profile',
    items: [
      { page: 'market', icon: Compass },
      { page: 'schemes', icon: Landmark },
      { page: 'loans', icon: BarChart3 },
      { page: 'skills', icon: BookOpen },
      { page: 'profile', icon: Briefcase },
    ],
  },
  {
    group: 'Account',
    items: [{ page: 'settings', icon: Settings }],
  },
];

export function AppShell({
  currentPage,
  onNavigate,
  user,
  profile,
  language,
  onLanguageChange,
  onSignOut,
  onClearDemo,
  isDemoPreview = false,
  onSignInClick,
  children,
}: AppShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const t = UI_TEXT[language];
  const activeStage = profile?.businessStage ?? null;

  const handleNav = (page: AppPage) => {
    onNavigate(page);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F6F8F7] text-[#1F2937]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#14532D] text-emerald-50 border-r border-[#0F3F22] no-print">
        <div className="px-5 py-5 border-b border-emerald-800/80">
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 rounded"
          >
            <span className="w-8 h-8 rounded-lg bg-white text-[#14532D] flex items-center justify-center shrink-0">
              <Sprout className="w-5 h-5" />
            </span>
            <span className="min-w-0">
              <span className="font-display text-lg font-bold tracking-tight text-white block leading-tight whitespace-nowrap">
                {t.brand}
              </span>
              <span className="text-[11px] text-emerald-200 block truncate">
                {profile?.businessName || (language === 'te' ? 'గ్రామీణ వ్యాపార సలహా' : 'Rural Business Advisory')}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleNav('stage-select')}
            className="mt-3.5 w-full px-3 py-2 rounded-lg bg-[#0F3F22] hover:bg-[#0B3019] border border-emerald-700/70 text-left flex items-center justify-between gap-2 transition-colors"
          >
            <span className="text-[11px] font-medium text-emerald-100 truncate">
              {activeStage
                ? language === 'te'
                  ? STAGE_META[activeStage].labelTe
                  : STAGE_META[activeStage].label
                : language === 'te'
                  ? 'వ్యాపార దశను ఎంచుకోండి'
                  : 'Select Business Stage'}
            </span>
            <span className="text-[10px] font-semibold text-emerald-200 shrink-0 underline">
              {language === 'te' ? 'మార్చండి' : 'Switch'}
            </span>
          </button>
        </div>

        <nav
          className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
          aria-label={language === 'te' ? 'వర్క్‌స్పేస్ మెనూ' : 'Workspace Navigation'}
        >
          {WORKSPACE_SECTIONS.map((sec) => (
            <div key={sec.group}>
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wide text-emerald-300/80 mb-1.5">
                {SIDEBAR_GROUP_LABELS[sec.group]?.[language] ?? sec.group}
              </p>
              <div className="space-y-0.5">
                {sec.items.map(({ page, icon: Icon }) => {
                  const active = currentPage === page;
                  return (
                    <button
                      key={page}
                      type="button"
                      onClick={() => handleNav(page)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors text-left ${
                        active
                          ? 'bg-white text-[#14532D] font-semibold shadow-sm'
                          : 'text-emerald-50/90 hover:bg-[#0F3F22] hover:text-white'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#14532D]' : 'text-emerald-200'}`} />
                      <span className="truncate">{NAV_LABELS[page][language]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-emerald-800/80 space-y-2.5">
          <div className="text-xs text-emerald-200 truncate">
            {isDemoPreview
              ? language === 'te'
                ? 'డెమో ప్రివ్యూ (స్థానిక నమూనా)'
                : 'Demo Preview (Local Sample)'
              : user?.email}
          </div>
          {isDemoPreview && onSignInClick ? (
            <button
              type="button"
              onClick={onSignInClick}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-[#14532D] bg-white hover:bg-emerald-50 transition-colors"
            >
              <span className="whitespace-nowrap">
                {language === 'te' ? 'లైవ్ DB కోసం సైన్ ఇన్' : 'Sign In for Live DB'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignOut}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-emerald-50 bg-[#0F3F22] hover:bg-[#0B3019] border border-emerald-700/60 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="whitespace-nowrap">{t.signOut}</span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-gray-900/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#14532D] text-emerald-50 flex flex-col h-full">
            <div className="flex items-center justify-between px-5 py-4 border-b border-emerald-800">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-md bg-white text-[#14532D] flex items-center justify-center">
                  <Sprout className="w-4 h-4" />
                </span>
                <span className="font-display text-base font-bold text-white">{t.brand}</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 text-emerald-100 hover:text-white"
                aria-label={language === 'te' ? 'మెనూ మూసివేయండి' : 'Close navigation'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
              {WORKSPACE_SECTIONS.map((sec) => (
                <div key={sec.group}>
                  <p className="px-3 text-[11px] font-semibold uppercase tracking-wide text-emerald-300/80 mb-1">
                    {SIDEBAR_GROUP_LABELS[sec.group]?.[language] ?? sec.group}
                  </p>
                  <div className="space-y-0.5">
                    {sec.items.map(({ page, icon: Icon }) => {
                      const active = currentPage === page;
                      return (
                        <button
                          key={page}
                          type="button"
                          onClick={() => handleNav(page)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm text-left ${
                            active
                              ? 'bg-white text-[#14532D] font-semibold'
                              : 'text-emerald-50 hover:bg-[#0F3F22]'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{NAV_LABELS[page][language]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
            <div className="p-4 border-t border-emerald-800">
              {isDemoPreview && onSignInClick ? (
                <button
                  type="button"
                  onClick={onSignInClick}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-sm font-semibold bg-white text-[#14532D]"
                >
                  <span>{NAV_LABELS.login[language]}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-sm bg-[#0F3F22] text-white"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{t.signOut}</span>
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-[#E2E8E5] px-4 sm:px-8 h-16 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-gray-700 hover:bg-gray-100"
              aria-label={language === 'te' ? 'మెనూ తెరవండి' : 'Open navigation'}
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-gray-500 min-w-0">
              <span className="hidden sm:inline">{t.brand}</span>
              <span className="hidden sm:inline text-gray-300">/</span>
              <span className="font-semibold text-[#111827] truncate">
                {NAV_LABELS[currentPage][language]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeStage && (
              <button
                type="button"
                onClick={() => handleNav(STAGE_META[activeStage].page)}
                className="hidden md:inline-flex items-center px-3 py-1.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-semibold text-[#14532D] hover:bg-[#DCFCE7] transition-colors whitespace-nowrap"
              >
                {language === 'te' ? STAGE_META[activeStage].labelTe : STAGE_META[activeStage].label}
              </button>
            )}

            {/* Language segmented control */}
            <div
              className="flex items-center p-1 bg-[#F6F8F7] rounded-lg border border-[#E2E8E5]"
              role="group"
              aria-label={language === 'te' ? 'భాష మార్చండి' : 'Language toggle'}
            >
              <Globe className="w-3.5 h-3.5 text-gray-500 ml-1.5 mr-1 hidden sm:block" />
              <button
                type="button"
                onClick={() => onLanguageChange('en')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  language === 'en'
                    ? 'bg-white text-[#14532D] shadow-sm font-semibold'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => onLanguageChange('te')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  language === 'te'
                    ? 'bg-white text-[#14532D] shadow-sm font-semibold'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                తెలుగు
              </button>
            </div>
          </div>
        </header>

        {(profile?.isDemo || isDemoPreview) && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex items-center gap-2 text-xs sm:text-sm text-amber-900">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                {isDemoPreview
                  ? language === 'te'
                    ? 'డెమో ప్రివ్యూ మోడ్ — నమూనా టైలరింగ్ వ్యాపార డేటా స్థానికంగా లోడ్ చేయబడింది. డేటా సేవ్ చేయడానికి మరియు లైవ్ AI విశ్లేషణ కోసం సైన్ ఇన్ చేయండి.'
                    : 'Demo Preview Mode — Sample tailoring business loaded locally. Sign in to save records to PostgreSQL and run live grounded AI analysis.'
                  : t.demoModeActive}
              </span>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              {isDemoPreview && onSignInClick && (
                <button
                  type="button"
                  onClick={onSignInClick}
                  className="text-xs font-semibold text-[#14532D] underline hover:text-[#0F3F22] whitespace-nowrap"
                >
                  {language === 'te' ? 'లైవ్ AI & DB కోసం సైన్ ఇన్' : 'Sign In for Live AI & DB'}
                </button>
              )}
              <button
                type="button"
                onClick={onClearDemo}
                className="text-xs font-semibold text-amber-900 underline hover:text-amber-700 whitespace-nowrap"
              >
                {isDemoPreview
                  ? language === 'te'
                    ? 'డెమో ప్రివ్యూ ముగించండి'
                    : 'Exit Demo Preview'
                  : t.exitDemo}
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 px-4 sm:px-8 py-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
