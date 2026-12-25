import { useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  FileText,
  Landmark,
  Loader2,
  Mail,
  MapPin,
  Menu,
  Phone,
  ShieldCheck,
  Sprout,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { ImageWithFallback } from '../components/ImageWithFallback.tsx';
import { requestPasswordReset, resetPasswordWithToken } from '../lib/authClient.ts';
import { parseGoogleAuthError } from '../lib/firebase.ts';
import { UI_TEXT } from '../lib/i18n.ts';
import type { AppPage, LanguageCode } from '../types/app.ts';

interface LandingAndAuthPagesProps {
  page: 'home' | 'login' | 'register';
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  onNavigate: (page: AppPage) => void;
  onGoogleSignIn: () => Promise<void>;
  onEmailLogin: (params: { email: string; password: string }) => Promise<void>;
  onEmailRegister: (params: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
  }) => Promise<string>;
  onStartDemoPreview: () => void;
  isAuthenticated: boolean;
}

function getPasswordChecks(pw: string, language: LanguageCode) {
  const isTe = language === 'te';
  return [
    { label: isTe ? 'కనీసం 8 అక్షరాలు' : 'At least 8 characters', ok: pw.length >= 8 },
    { label: isTe ? 'పెద్ద అక్షరం (A–Z)' : 'Uppercase letter (A–Z)', ok: /[A-Z]/.test(pw) },
    { label: isTe ? 'చిన్న అక్షరం (a–z)' : 'Lowercase letter (a–z)', ok: /[a-z]/.test(pw) },
    { label: isTe ? 'సంఖ్య (0–9)' : 'Number (0–9)', ok: /[0-9]/.test(pw) },
    {
      label: isTe ? 'ప్రత్యేక అక్షరం (@, #, !, $...)' : 'Special character (@, #, !, $...)',
      ok: /[^A-Za-z0-9]/.test(pw),
    },
  ];
}

function HopeSyncWordmark() {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
      <span className="w-7 h-7 rounded-md bg-[#14532D] text-white inline-flex items-center justify-center shrink-0">
        <Sprout className="w-4 h-4" strokeWidth={2} />
      </span>
      <span className="font-display text-lg font-bold tracking-tight text-[#111827]">
        HopeSync
      </span>
    </span>
  );
}

export function LandingAndAuthPages({
  page,
  language,
  onLanguageChange,
  onNavigate,
  onGoogleSignIn,
  onEmailLogin,
  onEmailRegister,
  onStartDemoPreview,
  isAuthenticated,
}: LandingAndAuthPagesProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);
  const submitInFlightRef = useRef(false);

  // Email Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);

  // Registration state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPw, setShowRegPw] = useState(false);
  const [showRegConfirmPw, setShowRegConfirmPw] = useState(false);
  const [showRegPasswordHints, setShowRegPasswordHints] = useState(false);

  // Forgot / Reset Password state
  const [forgotMode, setForgotMode] = useState<'none' | 'request' | 'reset'>('none');
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [devPreviewToken, setDevPreviewToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [newConfirmPassword, setNewConfirmPassword] = useState('');
  const [showResetPasswordHints, setShowResetPasswordHints] = useState(false);

  // Contact form state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSent, setContactSent] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  const t = UI_TEXT[language];
  const isTe = language === 'te';
  const regPasswordChecks = getPasswordChecks(regPassword, language);
  const allRegChecksPass = regPasswordChecks.every((c) => c.ok);
  const newPasswordChecks = getPasswordChecks(newPassword, language);

  const clearAlerts = () => {
    setAuthError(null);
    setAuthSuccess(null);
  };

  const scrollToSection = (sectionId: string) => {
    setMobileMenuOpen(false);
    if (page !== 'home') {
      onNavigate('home');
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 120);
      return;
    }
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleGoogleAuth = async () => {
    if (submitInFlightRef.current || googleLoading || authLoading) return;
    clearAlerts();
    submitInFlightRef.current = true;
    setGoogleLoading(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      const parsed = parseGoogleAuthError(err);
      if (!parsed.ignored && parsed.message) {
        setAuthError(parsed.message);
      }
    } finally {
      submitInFlightRef.current = false;
      setGoogleLoading(false);
    }
  };

  const handleEmailLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitInFlightRef.current || authLoading || googleLoading) return;
    clearAlerts();
    if (!loginEmail.trim() || !loginPassword) {
      setAuthError(
        isTe
          ? 'దయచేసి మీ ఇమెయిల్ చిరునామా మరియు పాస్‌వర్డ్ రెండింటినీ నమోదు చేయండి.'
          : 'Please enter both your email address and password.',
      );
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(loginEmail.trim().toLowerCase())) {
      setAuthError(
        isTe ? 'దయచేసి సరైన ఇమెయిల్ చిరునామాను నమోదు చేయండి.' : 'Please enter a valid email address.',
      );
      return;
    }
    submitInFlightRef.current = true;
    setAuthLoading(true);
    try {
      await onEmailLogin({ email: loginEmail.trim(), password: loginPassword });
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'ఇమెయిల్ లేదా పాస్‌వర్డ్ తప్పుగా ఉంది.'
            : 'Invalid email or password.',
      );
    } finally {
      submitInFlightRef.current = false;
      setAuthLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitInFlightRef.current || authLoading || googleLoading) return;
    clearAlerts();
    if (!regName.trim() || !regEmail.trim() || !regPassword || !regConfirmPassword) {
      setAuthError(isTe ? 'అన్ని ఫీల్డ్‌లను తప్పనిసరిగా పూరించాలి.' : 'All fields are required.');
      return;
    }
    if (regName.trim().length < 2) {
      setAuthError(
        isTe
          ? 'దయచేసి మీ పూర్తి పేరు (కనీసం 2 అక్షరాలు) నమోదు చేయండి.'
          : 'Please enter your full name (at least 2 characters).',
      );
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(regEmail.trim().toLowerCase())) {
      setAuthError(
        isTe ? 'దయచేసి సరైన ఇమెయిల్ చిరునామాను నమోదు చేయండి.' : 'Please enter a valid email address.',
      );
      return;
    }
    if (!allRegChecksPass) {
      setShowRegPasswordHints(true);
      setAuthError(
        isTe
          ? 'దయచేసి అన్ని భద్రతా నిబంధనలను పూర్తి చేసే పాస్‌వర్డ్‌ను ఎంచుకోండి.'
          : 'Please choose a password that meets all security requirements.',
      );
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setAuthError(
        isTe
          ? 'పాస్‌వర్డ్ మరియు నిర్ధారణ పాస్‌వర్డ్ సరిపోలడం లేదు.'
          : 'Password and Confirm Password do not match.',
      );
      return;
    }
    submitInFlightRef.current = true;
    setAuthLoading(true);
    try {
      const message = await onEmailRegister({
        fullName: regName.trim(),
        email: regEmail.trim(),
        password: regPassword,
        confirmPassword: regConfirmPassword,
      });
      setShowRegPasswordHints(false);
      setAuthSuccess(message);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'మీ ఖాతాను సృష్టించలేకపోయాము.'
            : 'Unable to create your account.',
      );
    } finally {
      submitInFlightRef.current = false;
      setAuthLoading(false);
    }
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitInFlightRef.current || authLoading) return;
    clearAlerts();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(resetEmail.trim().toLowerCase())) {
      setAuthError(
        isTe ? 'దయచేసి సరైన ఇమెయిల్ చిరునామాను నమోదు చేయండి.' : 'Please enter a valid email address.',
      );
      return;
    }
    submitInFlightRef.current = true;
    setAuthLoading(true);
    try {
      const result = await requestPasswordReset(resetEmail.trim());
      setAuthSuccess(result.message);
      if (result.devResetToken) {
        setDevPreviewToken(result.devResetToken);
        setResetToken(result.devResetToken);
      } else {
        setDevPreviewToken(null);
      }
      setForgotMode('reset');
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'పాస్‌వర్డ్ రీసెట్ అభ్యర్థించలేకపోయాము.'
            : 'Could not request password reset.',
      );
    } finally {
      submitInFlightRef.current = false;
      setAuthLoading(false);
    }
  };

  const handleResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitInFlightRef.current || authLoading) return;
    clearAlerts();
    if (!resetToken.trim() || !newPassword || !newConfirmPassword) {
      setAuthError(
        isTe
          ? 'రీసెట్ టోకెన్, కొత్త పాస్‌వర్డ్ మరియు నిర్ధారణ పాస్‌వర్డ్ అన్నీ అవసరం.'
          : 'Reset token, new password, and confirm password are all required.',
      );
      return;
    }
    if (!newPasswordChecks.every((c) => c.ok)) {
      setShowResetPasswordHints(true);
      setAuthError(
        isTe
          ? 'కొత్త పాస్‌వర్డ్ అన్ని భద్రతా నిబంధనలను పూర్తి చేయాలి.'
          : 'New password must meet all security requirements.',
      );
      return;
    }
    if (newPassword !== newConfirmPassword) {
      setAuthError(
        isTe
          ? 'కొత్త పాస్‌వర్డ్ మరియు నిర్ధారణ పాస్‌వర్డ్ సరిపోలడం లేదు.'
          : 'New password and confirmation do not match.',
      );
      return;
    }
    submitInFlightRef.current = true;
    setAuthLoading(true);
    try {
      const result = await resetPasswordWithToken({
        token: resetToken.trim(),
        password: newPassword,
        confirmPassword: newConfirmPassword,
      });
      setAuthSuccess(result.message);
      setLoginEmail(resetEmail.trim());
      setLoginPassword('');
      setNewPassword('');
      setNewConfirmPassword('');
      setResetToken('');
      setDevPreviewToken(null);
      setShowResetPasswordHints(false);
      setForgotMode('none');
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : isTe
            ? 'పాస్‌వర్డ్ మార్చలేకపోయాము.'
            : 'Could not reset password.',
      );
    } finally {
      submitInFlightRef.current = false;
      setAuthLoading(false);
    }
  };

  const handleContactSubmit = (e: FormEvent) => {
    e.preventDefault();
    setContactError(null);
    if (!contactName.trim() || !contactEmail.trim() || !contactMessage.trim()) {
      setContactError(
        isTe
          ? 'దయచేసి మీ పేరు, ఇమెయిల్ మరియు సందేశాన్ని నమోదు చేయండి.'
          : 'Please fill in your name, email address, and message.',
      );
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contactEmail.trim().toLowerCase())) {
      setContactError(
        isTe
          ? 'దయచేసి సరైన ఇమెయిల్ చిరునామాను నమోదు చేయండి.'
          : 'Please enter a valid email address.',
      );
      return;
    }
    setContactSent(true);
    setContactName('');
    setContactEmail('');
    setContactMessage('');
  };

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-[#1F2937] flex flex-col">
      {/* Clean Top Navigation (Landing Page Only) */}
      {page === 'home' && (
      <header className="bg-white border-b border-[#E2E8E5] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14532D] rounded"
          >
            <HopeSyncWordmark />
          </button>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#4B5563]">
            <button
              type="button"
              onClick={() => scrollToSection('hero')}
              className="hover:text-[#14532D] transition-colors whitespace-nowrap shrink-0"
            >
              {isTe ? 'హోమ్' : 'Home'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('about')}
              className="hover:text-[#14532D] transition-colors whitespace-nowrap shrink-0"
            >
              {isTe ? 'మా గురించి' : 'About'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="hover:text-[#14532D] transition-colors whitespace-nowrap shrink-0"
            >
              {isTe ? 'ఎలా పనిచేస్తుంది' : 'How It Works'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className="hover:text-[#14532D] transition-colors whitespace-nowrap shrink-0"
            >
              {isTe ? 'ఫీచర్లు' : 'Features'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('contact')}
              className="hover:text-[#14532D] transition-colors whitespace-nowrap shrink-0"
            >
              {isTe ? 'సంప్రదించండి' : 'Contact'}
            </button>
          </nav>

          <div className="hidden sm:flex items-center gap-3 shrink-0">
            <div
              className="flex items-center p-0.5 bg-[#F6F8F7] rounded-lg border border-[#E2E8E5]"
              role="group"
              aria-label={isTe ? 'భాష మార్చండి' : 'Language toggle'}
            >
              <button
                type="button"
                onClick={() => onLanguageChange('en')}
                className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  language === 'en'
                    ? 'bg-white text-[#14532D] shadow-sm font-semibold'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => onLanguageChange('te')}
                className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  language === 'te'
                    ? 'bg-white text-[#14532D] shadow-sm font-semibold'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                తెలుగు
              </button>
            </div>
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#14532D] hover:bg-[#0F3F22] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {isTe ? 'డ్యాష్‌బోర్డ్ తెరవండి' : 'Open Dashboard'}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className="px-3.5 py-2 text-sm font-medium text-[#1F2937] hover:text-[#14532D] transition-colors whitespace-nowrap shrink-0"
                >
                  {isTe ? 'సైన్ ఇన్' : 'Sign In'}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('register')}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#14532D] hover:bg-[#0F3F22] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {isTe ? 'ప్రారంభించండి' : 'Get Started'}
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-2 rounded-lg text-[#374151] hover:bg-[#F0FDF4]"
            aria-label={isTe ? 'మెనూ తెరవండి/మూసివేయండి' : 'Toggle menu'}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden bg-white border-t border-[#E2E8E5] px-4 py-4 space-y-2">
            {[
              { id: 'hero', label: isTe ? 'హోమ్' : 'Home' },
              { id: 'about', label: isTe ? 'మా గురించి' : 'About' },
              { id: 'how-it-works', label: isTe ? 'ఎలా పనిచేస్తుంది' : 'How It Works' },
              { id: 'features', label: isTe ? 'ఫీచర్లు' : 'Features' },
              { id: 'contact', label: isTe ? 'సంప్రదించండి' : 'Contact' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="block w-full text-left px-3 py-2 text-sm font-medium text-[#374151] hover:bg-[#F0FDF4] hover:text-[#14532D] rounded-lg"
              >
                {item.label}
              </button>
            ))}
            <div className="flex items-center gap-2 px-3 py-1">
              <button
                type="button"
                onClick={() => onLanguageChange('en')}
                className={`px-3 py-1.5 text-xs rounded-md border ${
                  language === 'en'
                    ? 'bg-[#14532D] text-white border-[#14532D] font-semibold'
                    : 'bg-white text-[#374151] border-[#D1D5DB]'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => onLanguageChange('te')}
                className={`px-3 py-1.5 text-xs rounded-md border ${
                  language === 'te'
                    ? 'bg-[#14532D] text-white border-[#14532D] font-semibold'
                    : 'bg-white text-[#374151] border-[#D1D5DB]'
                }`}
              >
                తెలుగు
              </button>
            </div>
            <div className="pt-2 border-t border-[#E2E8E5] flex items-center gap-2">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigate('dashboard');
                  }}
                  className="flex-1 py-2.5 text-sm font-semibold text-white bg-[#14532D] rounded-lg"
                >
                  {isTe ? 'డ్యాష్‌బోర్డ్ తెరవండి' : 'Open Dashboard'}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onNavigate('login');
                    }}
                    className="flex-1 py-2.5 text-sm font-medium border border-[#D1D5DB] text-[#1F2937] rounded-lg"
                  >
                    {isTe ? 'సైన్ ఇన్' : 'Sign In'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onNavigate('register');
                    }}
                    className="flex-1 py-2.5 text-sm font-semibold text-white bg-[#14532D] rounded-lg"
                  >
                    {isTe ? 'ప్రారంభించండి' : 'Get Started'}
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </header>
      )}

      {/* AUTH PAGES (CLEAN CENTERED SAAS CARD ON WHITE BACKGROUND) */}
      {(page === 'login' || page === 'register') && (
        <main className="flex-1 bg-white flex flex-col items-center justify-center px-4 py-12 sm:py-16">
          <div className={`w-full ${page === 'register' ? 'max-w-[440px]' : 'max-w-[400px]'}`}>
            <div className="bg-white border border-[#E5E7EB] rounded-lg px-6 py-8 sm:px-8 sm:py-9">
              {/* Brand & Heading */}
              <div className="text-center mb-6">
                <div className="inline-flex items-center justify-center w-10 h-10 rounded-md bg-[#14532D] text-white mb-4">
                  <Sprout className="w-5 h-5" strokeWidth={2} />
                </div>
                <h1 className="font-display text-2xl font-semibold tracking-tight text-[#111827]">
                  {page === 'register'
                    ? isTe
                      ? 'మీ ఖాతాను సృష్టించండి'
                      : 'Create your account'
                    : forgotMode === 'request'
                      ? isTe
                        ? 'పాస్‌వర్డ్ రీసెట్ చేయండి'
                        : 'Reset your password'
                      : forgotMode === 'reset'
                        ? isTe
                          ? 'కొత్త పాస్‌వర్డ్‌ను సెట్ చేయండి'
                          : 'Set a new password'
                        : isTe
                          ? 'HopeSync కు స్వాగతం'
                          : 'Welcome to HopeSync'}
                </h1>
                <p className="text-sm text-[#6B7280] mt-1.5">
                  {page === 'register'
                    ? isTe
                      ? 'HopeSync తో మీ వ్యాపార ప్రయాణాన్ని ప్రారంభించండి.'
                      : 'Get started with HopeSync.'
                    : forgotMode === 'request'
                      ? isTe
                        ? 'రీసెట్ కోడ్ పొందడానికి మీ ఇమెయిల్‌ను నమోదు చేయండి.'
                        : 'Enter your email to receive a reset code.'
                      : forgotMode === 'reset'
                        ? isTe
                          ? 'మీ ఖాతాకు బలమైన పాస్‌వర్డ్‌ను ఎంచుకోండి.'
                          : 'Choose a strong password for your account.'
                        : isTe
                          ? 'మీ వ్యాపార ప్రయాణం ఇక్కడి నుండే ప్రారంభమవుతుంది.'
                          : 'Your business journey starts here.'}
                </p>
              </div>

              {/* Alerts */}
              {authError && (
                <div
                  role="alert"
                  className="mb-4 px-3.5 py-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed"
                >
                  {authError}
                </div>
              )}

              {authSuccess && (
                <div
                  role="status"
                  className="mb-4 px-3.5 py-2.5 rounded-md bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#14532D] leading-relaxed"
                >
                  {authSuccess}
                </div>
              )}

              {/* SIGN IN FORM */}
              {page === 'login' && forgotMode === 'none' && (
                <div className="space-y-5">
                  <form onSubmit={handleEmailLoginSubmit} className="space-y-4" noValidate>
                    <div>
                      <label
                        htmlFor="login-email"
                        className="block text-[13px] font-medium text-[#374151] mb-1.5"
                      >
                        {isTe ? 'ఇమెయిల్ చిరునామా' : 'Email Address'}
                      </label>
                      <input
                        id="login-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full h-10 px-3 rounded-md border border-[#D1D5DB] bg-white text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#14532D]/15 focus:border-[#14532D] transition-colors"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="login-password"
                          className="block text-[13px] font-medium text-[#374151]"
                        >
                          {isTe ? 'పాస్‌వర్డ్' : 'Password'}
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            clearAlerts();
                            setResetEmail(loginEmail);
                            setForgotMode('request');
                          }}
                          className="text-xs font-medium text-[#14532D] hover:underline"
                        >
                          {isTe ? 'పాస్‌వర్డ్ మర్చిపోయారా?' : 'Forgot Password?'}
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          id="login-password"
                          type={showLoginPw ? 'text' : 'password'}
                          autoComplete="current-password"
                          required
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder={isTe ? 'మీ పాస్‌వర్డ్‌ను నమోదు చేయండి' : 'Enter your password'}
                          className="w-full h-10 px-3 pr-10 rounded-md border border-[#D1D5DB] bg-white text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#14532D]/15 focus:border-[#14532D] transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPw((v) => !v)}
                          aria-label={
                            showLoginPw
                              ? isTe
                                ? 'పాస్‌వర్డ్ దాచండి'
                                : 'Hide password'
                              : isTe
                                ? 'పాస్‌వర్డ్ చూపండి'
                                : 'Show password'
                          }
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827] p-1"
                        >
                          {showLoginPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={authLoading || googleLoading}
                      className="w-full h-10 px-4 rounded-md bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-60 text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors"
                    >
                      {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>
                        {authLoading
                          ? isTe
                            ? 'సైన్ ఇన్ అవుతోంది...'
                            : 'Signing in...'
                          : isTe
                            ? 'సైన్ ఇన్'
                            : 'Sign In'}
                      </span>
                    </button>
                  </form>

                  <div className="relative flex items-center">
                    <div className="flex-1 border-t border-[#E5E7EB]" />
                    <span className="px-3 text-xs text-[#6B7280]">{isTe ? 'లేదా' : 'or'}</span>
                    <div className="flex-1 border-t border-[#E5E7EB]" />
                  </div>

                  <button
                    type="button"
                    disabled={googleLoading || authLoading}
                    onClick={handleGoogleAuth}
                    className="w-full h-10 px-4 rounded-md border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] disabled:opacity-60 text-[#374151] font-medium text-sm flex items-center justify-center gap-2.5 transition-colors"
                  >
                    {googleLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#4B5563]" />
                    ) : (
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                        />
                        <path
                          fill="#34A853"
                          d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                        />
                      </svg>
                    )}
                    <span>
                      {googleLoading
                        ? isTe
                          ? 'కనెక్ట్ అవుతోంది...'
                          : 'Connecting...'
                        : isTe
                          ? 'Google తో కొనసాగండి'
                          : 'Continue with Google'}
                    </span>
                  </button>

                  <p className="text-center text-[13px] text-[#6B7280] pt-1">
                    {isTe ? 'ఖాతా లేదా? ' : 'Don’t have an account? '}
                    <button
                      type="button"
                      onClick={() => {
                        clearAlerts();
                        setShowRegPasswordHints(false);
                        setShowResetPasswordHints(false);
                        setForgotMode('none');
                        onNavigate('register');
                      }}
                      className="font-semibold text-[#14532D] hover:underline"
                    >
                      {isTe ? 'ఖాతా సృష్టించండి' : 'Create Account'}
                    </button>
                  </p>
                </div>
              )}

              {/* FORGOT PASSWORD */}
              {page === 'login' && forgotMode === 'request' && (
                <form onSubmit={handleForgotSubmit} className="space-y-4" noValidate>
                  <div>
                    <label
                      htmlFor="reset-email"
                      className="block text-[13px] font-medium text-[#374151] mb-1.5"
                    >
                      {isTe ? 'నమోదు చేసిన ఇమెయిల్ చిరునామా' : 'Registered Email Address'}
                    </label>
                    <input
                      id="reset-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-10 px-3 rounded-md border border-[#D1D5DB] bg-white text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#14532D]/15 focus:border-[#14532D]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full h-10 px-4 rounded-md bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-60 text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {authLoading
                        ? isTe
                          ? 'పంపుతోంది...'
                          : 'Sending...'
                        : isTe
                          ? 'పాస్‌వర్డ్ రీసెట్ అభ్యర్థించండి'
                          : 'Request Password Reset'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearAlerts();
                      setForgotMode('none');
                    }}
                    className="w-full py-1.5 text-[13px] font-medium text-[#6B7280] hover:text-[#111827] inline-flex items-center justify-center gap-1.5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{isTe ? 'సైన్ ఇన్‌కు తిరిగి వెళ్ళండి' : 'Back to Sign In'}</span>
                  </button>
                </form>
              )}

              {/* RESET PASSWORD */}
              {page === 'login' && forgotMode === 'reset' && (
                <form onSubmit={handleResetSubmit} className="space-y-4" noValidate>
                  {devPreviewToken && (
                    <div className="p-3 rounded-md bg-[#F0FDF4] border border-[#BBF7D0] text-[11px] text-[#14532D] break-all">
                      <strong className="font-semibold">
                        {isTe ? 'రీసెట్ టోకెన్ (ప్రివ్యూ మోడ్):' : 'Reset token (preview mode):'}
                      </strong>
                      <div className="font-mono-num mt-1 select-all">{devPreviewToken}</div>
                    </div>
                  )}
                  <div>
                    <label
                      htmlFor="reset-token"
                      className="block text-[13px] font-medium text-[#374151] mb-1.5"
                    >
                      {isTe ? 'ఒకసారి ఉపయోగించే రీసెట్ టోకెన్' : 'One-Time Reset Token'}
                    </label>
                    <input
                      id="reset-token"
                      type="text"
                      required
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      className="w-full h-10 px-3 rounded-md border border-[#D1D5DB] text-xs font-mono-num focus:outline-none focus:ring-2 focus:ring-[#14532D]/15 focus:border-[#14532D]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reset-new-pw"
                      className="block text-[13px] font-medium text-[#374151] mb-1.5"
                    >
                      {isTe ? 'కొత్త పాస్‌వర్డ్' : 'New Password'}
                    </label>
                    <input
                      id="reset-new-pw"
                      type="password"
                      autoComplete="new-password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full h-10 px-3 rounded-md border border-[#D1D5DB] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]/15 focus:border-[#14532D]"
                    />
                    {showResetPasswordHints && !newPasswordChecks.every((c) => c.ok) && (
                      <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px]">
                        {newPasswordChecks.map((check) => (
                          <li
                            key={check.label}
                            className={`flex items-center gap-1.5 ${
                              check.ok ? 'text-[#15803D]' : 'text-[#6B7280]'
                            }`}
                          >
                            <CheckCircle2
                              className={`w-3 h-3 shrink-0 ${
                                check.ok ? 'text-[#15803D]' : 'text-[#D1D5DB]'
                              }`}
                            />
                            <span>{check.label}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="reset-confirm-pw"
                      className="block text-[13px] font-medium text-[#374151] mb-1.5"
                    >
                      {isTe ? 'కొత్త పాస్‌వర్డ్ నిర్ధారించండి' : 'Confirm New Password'}
                    </label>
                    <input
                      id="reset-confirm-pw"
                      type="password"
                      autoComplete="new-password"
                      required
                      value={newConfirmPassword}
                      onChange={(e) => setNewConfirmPassword(e.target.value)}
                      className="w-full h-10 px-3 rounded-md border border-[#D1D5DB] text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]/15 focus:border-[#14532D]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full h-10 px-4 rounded-md bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-60 text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {authLoading
                        ? isTe
                          ? 'నవీకరిస్తోంది...'
                          : 'Updating...'
                        : isTe
                          ? 'పాస్‌వర్డ్ నవీకరించండి'
                          : 'Update Password'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearAlerts();
                      setShowResetPasswordHints(false);
                      setForgotMode('none');
                    }}
                    className="w-full py-1.5 text-[13px] font-medium text-[#6B7280] hover:text-[#111827] inline-flex items-center justify-center gap-1.5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{isTe ? 'సైన్ ఇన్‌కు తిరిగి వెళ్ళండి' : 'Back to Sign In'}</span>
                  </button>
                </form>
              )}

              {/* CREATE ACCOUNT FORM */}
              {page === 'register' && (
                <div className="space-y-5">
                  <form onSubmit={handleRegisterSubmit} className="space-y-4" noValidate>
                    <div>
                      <label
                        htmlFor="reg-name"
                        className="block text-[13px] font-medium text-[#374151] mb-1.5"
                      >
                        {isTe ? 'పూర్తి పేరు' : 'Full Name'}
                      </label>
                      <input
                        id="reg-name"
                        type="text"
                        autoComplete="name"
                        required
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder={isTe ? 'మీ పూర్తి పేరును నమోదు చేయండి' : 'Enter your full name'}
                        className="w-full h-10 px-3 rounded-md border border-[#D1D5DB] bg-white text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#14532D]/15 focus:border-[#14532D] transition-colors"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="reg-email"
                        className="block text-[13px] font-medium text-[#374151] mb-1.5"
                      >
                        {isTe ? 'ఇమెయిల్ చిరునామా' : 'Email Address'}
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full h-10 px-3 rounded-md border border-[#D1D5DB] bg-white text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#14532D]/15 focus:border-[#14532D] transition-colors"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="reg-password"
                        className="block text-[13px] font-medium text-[#374151] mb-1.5"
                      >
                        {isTe ? 'పాస్‌వర్డ్' : 'Password'}
                      </label>
                      <div className="relative">
                        <input
                          id="reg-password"
                          type={showRegPw ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder={
                            isTe ? 'సురక్షితమైన పాస్‌వర్డ్‌ను సృష్టించండి' : 'Create a secure password'
                          }
                          className="w-full h-10 px-3 pr-10 rounded-md border border-[#D1D5DB] bg-white text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#14532D]/15 focus:border-[#14532D] transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPw((v) => !v)}
                          aria-label={
                            showRegPw
                              ? isTe
                                ? 'పాస్‌వర్డ్ దాచండి'
                                : 'Hide password'
                              : isTe
                                ? 'పాస్‌వర్డ్ చూపండి'
                                : 'Show password'
                          }
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827] p-1"
                        >
                          {showRegPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {showRegPasswordHints && !allRegChecksPass && (
                        <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px]">
                          {regPasswordChecks.map((check) => (
                            <li
                              key={check.label}
                              className={`flex items-center gap-1.5 ${
                                check.ok ? 'text-[#15803D]' : 'text-[#6B7280]'
                              }`}
                            >
                              <CheckCircle2
                                className={`w-3 h-3 shrink-0 ${
                                  check.ok ? 'text-[#15803D]' : 'text-[#D1D5DB]'
                                }`}
                              />
                              <span>{check.label}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="reg-confirm-password"
                        className="block text-[13px] font-medium text-[#374151] mb-1.5"
                      >
                        {isTe ? 'పాస్‌వర్డ్ నిర్ధారించండి' : 'Confirm Password'}
                      </label>
                      <div className="relative">
                        <input
                          id="reg-confirm-password"
                          type={showRegConfirmPw ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          value={regConfirmPassword}
                          onChange={(e) => setRegConfirmPassword(e.target.value)}
                          placeholder={
                            isTe ? 'మీ పాస్‌వర్డ్‌ను మళ్ళీ నమోదు చేయండి' : 'Re-enter your password'
                          }
                          className="w-full h-10 px-3 pr-10 rounded-md border border-[#D1D5DB] bg-white text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#14532D]/15 focus:border-[#14532D] transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegConfirmPw((v) => !v)}
                          aria-label={
                            showRegConfirmPw
                              ? isTe
                                ? 'నిర్ధారణ పాస్‌వర్డ్ దాచండి'
                                : 'Hide confirm password'
                              : isTe
                                ? 'నిర్ధారణ పాస్‌వర్డ్ చూపండి'
                                : 'Show confirm password'
                          }
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827] p-1"
                        >
                          {showRegConfirmPw ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      {regConfirmPassword && regPassword !== regConfirmPassword && (
                        <p className="text-[11px] text-red-600 mt-1">
                          {isTe ? 'పాస్‌వర్డ్‌లు సరిపోలడం లేదు.' : 'Passwords do not match.'}
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={authLoading || googleLoading}
                      className="w-full h-10 px-4 rounded-md bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-60 text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors"
                    >
                      {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>
                        {authLoading
                          ? isTe
                            ? 'ఖాతా సృష్టిస్తోంది...'
                            : 'Creating Account...'
                          : isTe
                            ? 'ఖాతా సృష్టించండి'
                            : 'Create Account'}
                      </span>
                    </button>
                  </form>

                  <p className="text-center text-[13px] text-[#6B7280] pt-1">
                    {isTe ? 'ఇప్పటికే ఖాతా ఉందా? ' : 'Already have an account? '}
                    <button
                      type="button"
                      onClick={() => {
                        clearAlerts();
                        setShowRegPasswordHints(false);
                        setShowResetPasswordHints(false);
                        setForgotMode('none');
                        onNavigate('login');
                      }}
                      className="font-semibold text-[#14532D] hover:underline"
                    >
                      {isTe ? 'సైన్ ఇన్' : 'Sign In'}
                    </button>
                  </p>
                </div>
              )}
            </div>

            {/* Subtle footer links beneath card */}
            <div className="mt-5 flex items-center justify-between text-xs text-[#6B7280] px-1">
              <button
                type="button"
                onClick={() => {
                  clearAlerts();
                  setShowRegPasswordHints(false);
                  setShowResetPasswordHints(false);
                  setForgotMode('none');
                  onNavigate('home');
                }}
                className="hover:text-[#111827] transition-colors"
              >
                {isTe ? '← హోమ్‌కు తిరిగి వెళ్ళండి' : '← Back to Home'}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onLanguageChange('en')}
                  className={
                    language === 'en' ? 'font-semibold text-[#14532D]' : 'hover:text-[#111827]'
                  }
                >
                  English
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onLanguageChange('te')}
                  className={
                    language === 'te' ? 'font-semibold text-[#14532D]' : 'hover:text-[#111827]'
                  }
                >
                  తెలుగు
                </button>
              </div>
            </div>
          </div>
        </main>
      )}

      {/* LANDING PAGE */}
      {page === 'home' && (
        <main className="flex-1">
          {/* Hero Section */}
          <section id="hero" className="bg-white border-b border-[#E2E8E5]">
            <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6 space-y-5">
                <p className="text-xs font-semibold text-[#14532D] tracking-wide uppercase">
                  {isTe
                    ? 'HopeSync · గ్రామీణ సూక్ష్మ వ్యాపార వేదిక'
                    : 'HopeSync · Rural Micro-Enterprise Platform'}
                </p>

                <h1
                  className="font-display font-bold tracking-tight text-[#111827] leading-[1.12] text-balance"
                  style={{ fontSize: 'clamp(2.2rem, 4vw, 3.4rem)' }}
                >
                  {isTe
                    ? 'ఆత్మవిశ్వాసంతో మీ వ్యాపారాన్ని నిర్మించుకోండి'
                    : 'Build Your Business with Confidence'}
                </h1>

                <p className="text-base sm:text-lg text-[#4B5563] leading-relaxed max-w-xl">
                  {isTe
                    ? 'గ్రామీణ పారిశ్రామికవేత్తలకు ఆచరణాత్మక వ్యాపార మార్గదర్శనం, ఆర్థిక ప్రణాళిక మరియు వృద్ధి అవకాశాలు.'
                    : 'Practical business guidance, financial planning, and growth opportunities for rural entrepreneurs.'}
                </p>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate(isAuthenticated ? 'stage-select' : 'register')}
                    className="px-6 py-3 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <span>{isTe ? 'ప్రారంభించండి' : 'Get Started'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection('features')}
                    className="px-5 py-3 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F0FDF4] hover:border-[#BBF7D0] text-[#1F2937] text-sm font-medium transition-colors whitespace-nowrap"
                  >
                    {isTe ? 'ఫీచర్లను చూడండి' : 'Explore Features'}
                  </button>
                </div>

                <div className="pt-4 border-t border-[#E5E7EB] flex flex-wrap items-center gap-6 text-xs text-[#4B5563]">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#166534]" />
                    {isTe ? 'ఆధారాలతో ధృవీకరించిన మార్గదర్శనం' : 'Source-verified guidance'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#166534]" />
                    {isTe ? 'తెలుగు & English మద్దతు' : 'English & తెలుగు support'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#166534]" />
                    {isTe ? 'గ్రామీణ సూక్ష్మ యూనిట్ల కోసం' : 'Built for village micro-units'}
                  </span>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="rounded-xl overflow-hidden border border-[#E2E8E5] aspect-[16/11] bg-[#F3F4F6]">
                  <ImageWithFallback
                    src="/src/assets/images/hero_rural_enterprise_1797608784820.jpg"
                    alt="Rural woman entrepreneur reviewing shop plans and accounts"
                    className="w-full h-full object-cover"
                    fallbackLabel={isTe ? 'గ్రామీణ చిన్న వ్యాపార వర్క్‌షాప్' : 'Rural micro-enterprise workshop'}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* About HopeSync */}
          <section id="about" className="max-w-7xl mx-auto px-4 sm:px-8 py-14 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5">
                <p className="text-xs font-semibold text-[#14532D] uppercase tracking-wide">
                  {isTe ? 'HopeSync గురించి' : 'About HopeSync'}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111827] mt-2 leading-tight">
                  {isTe
                    ? 'అంచనాలు లేకుండా స్పష్టమైన వ్యాపార ప్రణాళిక'
                    : 'Clear business planning without guesswork'}
                </h2>
              </div>
              <div className="lg:col-span-7 space-y-4 text-[#374151] leading-relaxed">
                <p>
                  {isTe
                    ? 'HopeSync గ్రామీణ దుకాణదారులు, టైలర్లు, పాడి రైతులు, చేతివృత్తుల వారు మరియు కొత్త పారిశ్రామికవేత్తలకు సరళమైన భాషలో ఆచరణాత్మక లెక్కలు మరియు నమ్మదగిన పథకాల సమాచారాన్ని అందిస్తుంది.'
                    : 'HopeSync is built for rural shopkeepers, tailors, dairy producers, artisans, and first-time entrepreneurs who need practical numbers and trustworthy scheme information in plain language.'}
                </p>
                <p>
                  {isTe
                    ? 'సాధారణ సలహాల బదులుగా, మీ నిజమైన వ్యాపార వివరాలు మరియు ఆర్థిక లెక్కలను ప్రభుత్వ పథకాలు, వ్యాపార గైడ్‌లు మరియు నష్ట నివారణ సూచనలతో కలిపి, ప్రతి సలహాకు స్పష్టమైన ఆధారాలు చూపుతుంది.'
                    : 'Instead of generic advice, HopeSync connects your real business profile and financial records with a verified knowledge base of government schemes, small business finance practices, and risk management checklists stored in PostgreSQL with pgvector retrieval. Every recommendation shows the exact reference sources behind it.'}
                </p>
              </div>
            </div>
          </section>

          {/* How HopeSync Works */}
          <section id="how-it-works" className="bg-white border-y border-[#E2E8E5] py-14 lg:py-16">
            <div className="max-w-7xl mx-auto px-4 sm:px-8">
              <div className="max-w-2xl mb-10">
                <p className="text-xs font-semibold text-[#14532D] uppercase tracking-wide">
                  {isTe ? 'ఎలా పనిచేస్తుంది' : 'How It Works'}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111827] mt-2">
                  {isTe
                    ? 'సెటప్ నుండి కార్యాచరణ వరకు నాలుగు సులభ దశలు'
                    : 'Four straightforward steps from setup to action'}
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {(isTe
                  ? [
                      {
                        num: '01',
                        title: 'మీ వ్యాపార దశను ఎంచుకోండి',
                        desc: 'మీరు కొత్త వ్యాపారం ప్రారంభిస్తున్నారా, నడుపుతున్నారా లేదా నష్టాల నుండి కోలుకుంటున్నారా అనేది ఎంచుకోండి.',
                      },
                      {
                        num: '02',
                        title: 'నిజమైన వ్యాపార వివరాలు నమోదు చేయండి',
                        desc: 'మీ వ్యాపార రకం, గ్రామం/మండలం, ప్రారంభ పెట్టుబడి, నెలవారీ అమ్మకాలు మరియు ఖర్చులను నమోదు చేయండి.',
                      },
                      {
                        num: '03',
                        title: 'ఆధారాలతో కూడిన సలహాలు చూడండి',
                        desc: 'తెలుగు లేదా ఇంగ్లీషులో ప్రశ్నలు అడిగి ప్రభుత్వ పథకాలు మరియు ఆర్థిక రిఫరెన్స్‌లను పరిశీలించండి.',
                      },
                      {
                        num: '04',
                        title: 'ప్రణాళికలను సేవ్ చేసి ప్రగతిని చూడండి',
                        desc: 'వ్యాపార ప్రణాళికలను భద్రపరచండి, లాభాల మార్జిన్లు మరియు 30-రోజుల చెక్‌లిస్టులను ట్రాక్ చేయండి.',
                      },
                    ]
                  : [
                      {
                        num: '01',
                        title: 'Select your business stage',
                        desc: 'Choose whether you are starting a new venture, running a steady shop, or recovering from losses.',
                      },
                      {
                        num: '02',
                        title: 'Enter real business details',
                        desc: 'Record your category, village/mandal, starting investment, monthly sales, and expenses.',
                      },
                      {
                        num: '03',
                        title: 'Review cited guidance',
                        desc: 'Ask questions in English or Telugu and inspect retrieved government scheme and finance references.',
                      },
                      {
                        num: '04',
                        title: 'Save plans & track progress',
                        desc: 'Keep business plans, monitor profit margins and daily cash flow, and complete 30-day checklists.',
                      },
                    ]
                ).map((step) => (
                  <div
                    key={step.num}
                    className="border border-[#E2E8E5] rounded-xl p-6 bg-[#F6F8F7] flex flex-col justify-between"
                  >
                    <div>
                      <span className="font-mono-num text-sm font-semibold text-[#14532D]">
                        {step.num}
                      </span>
                      <h3 className="font-display text-base font-bold text-[#111827] mt-3">
                        {step.title}
                      </h3>
                      <p className="text-sm text-[#4B5563] mt-2 leading-relaxed">{step.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Three Business Stages */}
          <section className="max-w-7xl mx-auto px-4 sm:px-8 py-14 lg:py-16">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold text-[#14532D] uppercase tracking-wide">
                  {isTe ? 'మూడు వ్యాపార దశలు' : 'Three Business Stages'}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111827] mt-2">
                  {isTe
                    ? 'మీ వ్యాపార ప్రస్తుత దశకు ప్రత్యేకమైన సాధనాలు'
                    : 'Dedicated tools for wherever your business stands today'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(isAuthenticated ? 'stage-select' : 'register')}
                className="text-sm font-semibold text-[#14532D] hover:underline inline-flex items-center gap-1.5 shrink-0"
              >
                <span>{isTe ? 'మీ దశను ఎంచుకోండి' : 'Choose your stage'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {(isTe
                ? [
                    {
                      stage: 'దశ 01',
                      title: 'వ్యాపారం ప్రారంభించండి',
                      image: '/src/assets/images/stage_start_planning_1798146071331.jpg',
                      alt: 'Two rural entrepreneurs reviewing a new business plan',
                      desc: 'ఆలోచనలను విశ్లేషించండి, ప్రారంభ పెట్టుబడిని ప్రణాళిక చేయండి, అర్హత గల పథకాలను కనుగొని వ్యాపార ప్రణాళికను సేవ్ చేయండి.',
                      points: ['వ్యాపార ఆలోచన విశ్లేషణ', 'ప్రారంభ పెట్టుబడి ప్రణాళిక', 'బిజినెస్ ప్లాన్ జనరేటర్'],
                    },
                    {
                      stage: 'దశ 02',
                      title: 'నడుస్తున్న వ్యాపారం',
                      image: '/src/assets/images/market_village_commerce_1797608782820.jpg',
                      alt: 'Village grocery shop owner managing daily store operations',
                      desc: 'ఆదాయం మరియు ఖర్చులను నమోదు చేయండి, లాభాల మార్జిన్లను గమనించండి మరియు స్థానిక వృద్ధి అవకాశాలను కనుగొనండి.',
                      points: ['ఆదాయం & ఖర్చుల ట్రాకింగ్', 'లాభం & బ్రేక్-ఈవెన్ విశ్లేషణ', 'వృద్ధి సూచనలు'],
                    },
                    {
                      stage: 'దశ 03',
                      title: 'నష్టాల్లో ఉన్న వ్యాపారం',
                      image: '/src/assets/images/stage_recovery_desk_1798146072130.jpg',
                      alt: 'Shop owner carefully reviewing receipts and monthly ledger book',
                      desc: 'ఖర్చుల లీకేజీని గుర్తించడానికి, రిస్క్ అంచనా వేయడానికి మరియు 30-రోజుల పునరుద్ధరణ ప్రణాళిక కోసం ప్రత్యేక సహాయకుడిని ఉపయోగించండి.',
                      points: ['నష్టం & ఖర్చుల నిర్ధారణ', 'ఖర్చుల నియంత్రణ ప్రణాళిక', 'దశలవారీ పునరుద్ధరణ'],
                    },
                  ]
                : [
                    {
                      stage: 'Stage 01',
                      title: 'Start a Business',
                      image: '/src/assets/images/stage_start_planning_1798146071331.jpg',
                      alt: 'Two rural entrepreneurs reviewing a new business plan',
                      desc: 'Evaluate ideas, plan initial investment, identify required resources and risks, match eligible schemes, and save structured business plans.',
                      points: ['Business Idea Analysis', 'Initial Investment Planning', 'Business Plan Generator'],
                    },
                    {
                      stage: 'Stage 02',
                      title: 'Running a Business',
                      image: '/src/assets/images/market_village_commerce_1797608782820.jpg',
                      alt: 'Village grocery shop owner managing daily store operations',
                      desc: 'Track income and expenses, monitor profit margins, analyze local customer demand, and uncover steady growth opportunities.',
                      points: ['Income & Expense Tracking', 'Profit & Break-Even Analysis', 'Growth Suggestions'],
                    },
                    {
                      stage: 'Stage 03',
                      title: 'Business in Loss',
                      image: '/src/assets/images/stage_recovery_desk_1798146072130.jpg',
                      alt: 'Shop owner carefully reviewing receipts and monthly ledger book',
                      desc: 'Use the dedicated Recovery Assistant to diagnose cost leaks, assess risks, retain customers, and follow a structured 30-day recovery plan.',
                      points: ['Loss & Expense Diagnosis', 'Cost Management Plan', 'Step-by-Step Recovery'],
                    },
                  ]
              ).map((card) => (
                <article
                  key={card.stage}
                  className="bg-white border border-[#E2E8E5] rounded-xl overflow-hidden flex flex-col"
                >
                  <div className="aspect-[4/3] overflow-hidden bg-[#F3F4F6]">
                    <ImageWithFallback
                      src={card.image}
                      alt={card.alt}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <p className="font-mono-num text-xs font-semibold text-[#14532D]">
                        {card.stage}
                      </p>
                      <h3 className="font-display text-lg font-bold text-[#111827] mt-1">
                        {card.title}
                      </h3>
                      <p className="text-sm text-[#4B5563] mt-2 leading-relaxed">{card.desc}</p>
                    </div>
                    <ul className="space-y-1.5 pt-3 border-t border-[#E5E7EB] text-xs text-[#374151]">
                      {card.points.map((pt) => (
                        <li key={pt} className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#166534] shrink-0" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* Key Features (Asymmetric Bento Grid) */}
          <section id="features" className="bg-white border-y border-[#E2E8E5] py-14 lg:py-16">
            <div className="max-w-7xl mx-auto px-4 sm:px-8">
              <div className="max-w-2xl mb-10">
                <p className="text-xs font-semibold text-[#14532D] uppercase tracking-wide">
                  {isTe ? 'ప్రధాన ఫీచర్లు' : 'Key Features'}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111827] mt-2">
                  {isTe
                    ? 'రోజువారీ వ్యాపార నిర్ణయాల కోసం ఆచరణాత్మక సాధనాలు'
                    : 'Practical instruments for everyday business decisions'}
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 border border-[#E2E8E5] rounded-xl p-6 bg-[#F0FDF4]">
                  <BookOpen className="w-5 h-5 text-[#14532D] mb-3" />
                  <h3 className="font-display text-lg font-bold text-[#111827]">
                    {isTe
                      ? 'ఆధారాలతో కూడిన AI వ్యాపార సలహాదారు'
                      : 'Source-Cited AI Business Advisor'}
                  </h3>
                  <p className="text-sm text-[#374151] mt-2 leading-relaxed max-w-2xl">
                    {isTe
                      ? 'నమ్మకమైన వ్యాపార గైడ్‌లు, ప్రభుత్వ పథకాలు, ఆర్థిక ప్రణాళిక మరియు మార్కెటింగ్ పుస్తకాల ఆధారంగా పనిచేస్తుంది. తెలుగు లేదా ఇంగ్లీషులో ప్రశ్నలు అడిగి ప్రతి సమాధానానికి సంబంధించిన మూల పత్రాలను చూడవచ్చు.'
                      : 'Powered by semantic search over verified business guides, government schemes, financial planning, and marketing handbooks. Upload your own PDF or text notes, ask follow-up questions in English or Telugu, and inspect every source document referenced in the response.'}
                  </p>
                </div>

                <div className="border border-[#E2E8E5] rounded-xl p-6 bg-white">
                  <BarChart3 className="w-5 h-5 text-[#14532D] mb-3" />
                  <h3 className="font-display text-base font-bold text-[#111827]">
                    {isTe
                      ? 'ఆర్థిక విశ్లేషణ & లెక్కల పుస్తకం'
                      : 'Financial Analysis & Ledger'}
                  </h3>
                  <p className="text-sm text-[#4B5563] mt-2 leading-relaxed">
                    {isTe
                      ? 'మీ రోజువారీ ఆదాయం, ఖర్చులు మరియు పొదుపు వివరాలను నమోదు చేసి నికర లాభం లేదా నష్టాన్ని సులభంగా తెలుసుకోండి.'
                      : 'Track daily income, expenses, and savings in your ledger and clearly monitor net profit or loss.'}
                  </p>
                </div>

                <div className="border border-[#E2E8E5] rounded-xl p-6 bg-white">
                  <Landmark className="w-5 h-5 text-[#14532D] mb-3" />
                  <h3 className="font-display text-base font-bold text-[#111827]">
                    {isTe ? 'ప్రభుత్వ పథకాల సహాయకుడు' : 'Government Scheme Finder'}
                  </h3>
                  <p className="text-sm text-[#4B5563] mt-2 leading-relaxed">
                    {isTe
                      ? 'వర్గం, పెట్టుబడి మరియు ప్రాంతం ఆధారంగా ధృవీకరించబడిన కేంద్ర & ఆంధ్రప్రదేశ్ పథకాలను (MUDRA, PMEGP, PM విశ్వకర్మ, CGTMSE, స్టాండ్-అప్ ఇండియా) ఫిల్టర్ చేయండి.'
                      : 'Filter verified Central and Andhra Pradesh schemes (MUDRA, PMEGP, PM Vishwakarma, CGTMSE, Stand-Up India) by category, investment, and location.'}
                  </p>
                </div>

                <div className="border border-[#E2E8E5] rounded-xl p-6 bg-white">
                  <Compass className="w-5 h-5 text-[#14532D] mb-3" />
                  <h3 className="font-display text-base font-bold text-[#111827]">
                    {isTe ? 'స్థానిక మార్కెట్ విశ్లేషణ' : 'Local Market Insights'}
                  </h3>
                  <p className="text-sm text-[#4B5563] mt-2 leading-relaxed">
                    {isTe
                      ? 'గ్రామం, మండలం, జిల్లా మరియు వ్యాపార రకం ఆధారంగా కస్టమర్ డిమాండ్ మరియు ఆచరణాత్మక మార్కెటింగ్ ఆలోచనలను పరిశీలించండి.'
                      : 'Review customer demand context, competitor landscape, and practical marketing ideas by village, mandal, district, and business type.'}
                  </p>
                </div>

                <div className="border border-[#E2E8E5] rounded-xl p-6 bg-white">
                  <TrendingDown className="w-5 h-5 text-[#14532D] mb-3" />
                  <h3 className="font-display text-base font-bold text-[#111827]">
                    {isTe
                      ? 'ప్రత్యేక నష్ట నివారణ సహాయకుడు'
                      : 'Dedicated Loss Recovery Assistant'}
                  </h3>
                  <p className="text-sm text-[#4B5563] mt-2 leading-relaxed">
                    {isTe
                      ? 'ఆర్థిక సవాళ్లను ఖర్చుల నియంత్రణ, కస్టమర్ నిలుపుదల మరియు 30-రోజుల పునరుద్ధరణ చెక్‌లిస్ట్‌గా మార్చండి.'
                      : 'Turn financial challenges into a structured cost-management, customer retention, and step-by-step 30-day recovery checklist.'}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Benefits for Rural Entrepreneurs */}
          <section className="max-w-7xl mx-auto px-4 sm:px-8 py-14 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6 space-y-6">
                <div>
                  <p className="text-xs font-semibold text-[#14532D] uppercase tracking-wide">
                    {isTe ? 'గ్రామీణ పారిశ్రామికవేత్తలకు ప్రయోజనాలు' : 'Benefits for Rural Entrepreneurs'}
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111827] mt-2">
                    {isTe
                      ? 'కొత్తవారికి సులభంగా, బ్యాంకులకు అనువుగా'
                      : 'Simple enough for first-time users, structured enough for banks'}
                  </h2>
                </div>

                <div className="divide-y divide-[#E2E8E5] border-y border-[#E2E8E5]">
                  {(isTe
                    ? [
                        {
                          icon: ShieldCheck,
                          title: 'నిజాయితీ మరియు ధృవీకరించిన సమాచారం మాత్రమే',
                          text: 'కల్పిత ఆదాయ లక్ష్యాలు లేదా నకిలీ ప్రభుత్వ పథకాలు ఉండవు. అందుబాటులో లేని సమాచారం స్పష్టంగా చూపబడుతుంది.',
                        },
                        {
                          icon: FileText,
                          title: 'బ్యాంక్-సిద్ధ రికార్డులు మరియు సేవ్ చేసిన ప్రణాళికలు',
                          text: 'స్పష్టమైన ఆర్థిక నివేదికలను డౌన్‌లోడ్ చేయండి మరియు వ్యాపార ప్రణాళికలను మీ ప్రైవేట్ ఖాతాలో భద్రపరచుకోండి.',
                        },
                        {
                          icon: TrendingUp,
                          title: 'డెస్క్‌టాప్, టాబ్లెట్ మరియు ఫోన్‌కు అనుకూలం',
                          text: 'తెలుగు సహా స్పష్టమైన ఫాంట్లు మరియు రోజువారీ ఉపయోగం కోసం సరళమైన ఫారమ్‌లు.',
                        },
                      ]
                    : [
                        {
                          icon: ShieldCheck,
                          title: 'Honest, verified information only',
                          text: 'No invented revenue targets, fake government schemes, or hidden estimates. Missing data is always labeled clearly.',
                        },
                        {
                          icon: FileText,
                          title: 'Bank-ready records and saved plans',
                          text: 'Download clean financial summaries and store business plans safely in your private account for future review.',
                        },
                        {
                          icon: TrendingUp,
                          title: 'Built for desktop, tablet, and phone',
                          text: 'Clean layouts, readable fonts (including Telugu), and straightforward forms designed for everyday field use.',
                        },
                      ]
                  ).map((item) => (
                    <div key={item.title} className="py-4 flex items-start gap-3.5">
                      <item.icon className="w-5 h-5 text-[#14532D] mt-0.5 shrink-0" />
                      <div>
                        <h3 className="text-sm font-bold text-[#111827]">{item.title}</h3>
                        <p className="text-sm text-[#4B5563] mt-1 leading-relaxed">{item.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="rounded-xl overflow-hidden border border-[#E2E8E5] aspect-[4/3] bg-[#F3F4F6]">
                  <ImageWithFallback
                    src="/src/assets/images/artisan_handicraft_unit_1797608784466.jpg"
                    alt="Rural artisan entrepreneur working in a small craft unit"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Contact Section */}
          <section id="contact" className="bg-white border-t border-[#E2E8E5] py-14 lg:py-16">
            <div className="max-w-7xl mx-auto px-4 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
              <div className="lg:col-span-5 space-y-4">
                <p className="text-xs font-semibold text-[#14532D] uppercase tracking-wide">
                  {isTe ? 'సంప్రదించండి' : 'Contact'}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#111827]">
                  {isTe ? 'ప్రశ్నలు లేదా భాగస్వామ్య విచారణలు' : 'Questions or partnership inquiries'}
                </h2>
                <p className="text-sm text-[#4B5563] leading-relaxed">
                  {isTe
                    ? 'ఆన్‌బోర్డింగ్ సహాయం, జిల్లా పరిశ్రమల కేంద్రం సహకారం లేదా నాలెడ్జ్ బేస్ సూచనల కోసం మమ్మల్ని సంప్రదించండి.'
                    : 'Reach out for onboarding support, District Industries Centre collaboration, or knowledge base suggestions.'}
                </p>
                <div className="space-y-2.5 pt-2 text-sm text-[#374151]">
                  <p className="flex items-center gap-2.5">
                    <Mail className="w-4 h-4 text-[#14532D]" />
                    <span>support@hopesync.in</span>
                  </p>
                  <p className="flex items-center gap-2.5">
                    <Phone className="w-4 h-4 text-[#14532D]" />
                    <span>
                      {isTe
                        ? '+91 863-000-0194 (సోమ–శని, ఉ. 9 – సా. 6 IST)'
                        : '+91 863-000-0194 (Mon–Sat, 9 AM – 6 PM IST)'}
                    </span>
                  </p>
                  <p className="flex items-center gap-2.5">
                    <MapPin className="w-4 h-4 text-[#14532D]" />
                    <span>
                      {isTe
                        ? 'గుంటూరు & విజయవాడ, ఆంధ్రప్రదేశ్, భారతదేశం'
                        : 'Guntur & Vijayawada, Andhra Pradesh, India'}
                    </span>
                  </p>
                </div>
              </div>

              <div className="lg:col-span-7">
                <form
                  onSubmit={handleContactSubmit}
                  className="bg-[#F6F8F7] border border-[#E2E8E5] rounded-xl p-6 space-y-4"
                  noValidate
                >
                  {contactSent && (
                    <div className="p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#14532D] flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        {isTe
                          ? 'ధన్యవాదాలు. మీ సందేశం HopeSync బృందానికి చేరింది.'
                          : 'Thank you. Your inquiry has been noted by the HopeSync team.'}
                      </span>
                    </div>
                  )}
                  {contactError && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                      {contactError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="contact-name" className="block text-xs font-semibold text-[#374151] mb-1">
                        {isTe ? 'మీ పేరు' : 'Your Name'}
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder={isTe ? 'పూర్తి పేరు' : 'Full name'}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#D1D5DB] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]/20 focus:border-[#14532D]"
                      />
                    </div>
                    <div>
                      <label htmlFor="contact-email" className="block text-xs font-semibold text-[#374151] mb-1">
                        {isTe ? 'ఇమెయిల్ చిరునామా' : 'Email Address'}
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#D1D5DB] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]/20 focus:border-[#14532D]"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="contact-msg" className="block text-xs font-semibold text-[#374151] mb-1">
                      {isTe ? 'సందేశం' : 'Message'}
                    </label>
                    <textarea
                      id="contact-msg"
                      rows={3}
                      value={contactMessage}
                      onChange={(e) => setContactMessage(e.target.value)}
                      placeholder={
                        isTe
                          ? 'మీ గ్రామీణ వ్యాపారం లేదా సంస్థకు మేము ఎలా సహాయపడగలము?'
                          : 'How can we help your rural business or organization?'
                      }
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#D1D5DB] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#14532D]/20 focus:border-[#14532D]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg bg-[#14532D] hover:bg-[#0F3F22] text-white text-sm font-semibold transition-colors"
                  >
                    {isTe ? 'సందేశం పంపండి' : 'Send Message'}
                  </button>
                </form>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* Footer (Landing Page Only) */}
      {page === 'home' && (
      <footer className="bg-[#111827] text-[#D1D5DB] border-t border-[#1F2937]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10 grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-white font-display text-lg font-bold">
              <Sprout className="w-5 h-5 text-[#86EFAC]" />
              <span>HopeSync</span>
            </div>
            <p className="text-xs text-[#9CA3AF] leading-relaxed max-w-xs">
              {isTe
                ? 'గ్రామీణ పారిశ్రామికవేత్తలకు AI తోడ్పాటు. ఆచరణాత్మక వ్యాపార సలహాలు, ఆర్థిక ప్రణాళిక మరియు ధృవీకరించిన ప్రభుత్వ పథకాల మార్గదర్శనం.'
                : 'Empowering Rural Entrepreneurs with AI. Practical business advisory, financial structuring, and verified public scheme guidance.'}
            </p>
          </div>
          <div className="text-xs space-y-2">
            <p className="font-semibold text-white">{isTe ? 'వేదిక' : 'Platform'}</p>
            <div className="flex flex-col items-start gap-1.5 text-[#9CA3AF]">
              <button type="button" onClick={() => scrollToSection('about')} className="hover:text-white">
                {isTe ? 'HopeSync గురించి' : 'About HopeSync'}
              </button>
              <button type="button" onClick={() => scrollToSection('features')} className="hover:text-white">
                {isTe ? 'ప్రధాన ఫీచర్లు' : 'Key Features'}
              </button>
              <button type="button" onClick={() => onNavigate('schemes')} className="hover:text-white">
                {isTe ? 'ప్రభుత్వ పథకాలు' : 'Government Schemes'}
              </button>
              <button type="button" onClick={() => onNavigate('market')} className="hover:text-white">
                {isTe ? 'స్థానిక మార్కెట్ విశ్లేషణ' : 'Market Insights'}
              </button>
            </div>
          </div>
          <div className="text-xs space-y-2">
            <p className="font-semibold text-white">{isTe ? 'సలహా గమనిక' : 'Advisory Notice'}</p>
            <p className="text-[#9CA3AF] leading-relaxed">
              {isTe
                ? 'HopeSync విద్యా మరియు ప్రణాళికా పరమైన మార్గదర్శనం అందిస్తుంది. ఆర్థిక ఫలితాలు మరియు బ్యాంక్ రుణ మంజూరు స్థానిక డిమాండ్, అమలు మరియు అధికారిక బ్యాంకు సమీక్షపై ఆధారపడి ఉంటాయి.'
                : 'HopeSync provides structured educational and planning guidance. Financial outcomes and bank loan approvals depend on local demand, execution, and official lender review.'}
            </p>
          </div>
        </div>
        <div className="border-t border-[#1F2937] px-4 sm:px-8 py-4 text-center text-[11px] text-[#6B7280]">
          {isTe
            ? `© ${new Date().getFullYear()} HopeSync. గ్రామీణ సూక్ష్మ పారిశ్రామికవేత్తల కోసం రూపొందించబడింది.`
            : `© ${new Date().getFullYear()} HopeSync. Built for rural micro-entrepreneurs.`}
        </div>
      </footer>
      )}
    </div>
  );
}
