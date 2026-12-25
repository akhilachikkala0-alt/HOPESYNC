import type { AppPage, LanguageCode } from '../types/app.ts';

export const NAV_LABELS: Record<AppPage, { en: string; te: string }> = {
  home: { en: 'Home', te: 'హోమ్' },
  login: { en: 'Sign In', te: 'లాగిన్' },
  register: { en: 'Create Account', te: 'నమోదు' },
  'stage-select': { en: 'Business Stage', te: 'వ్యాపార దశ' },
  start: { en: 'Start a Business', te: 'వ్యాపారం ప్రారంభించండి' },
  running: { en: 'Running a Business', te: 'నడుస్తున్న వ్యాపారం' },
  loss: { en: 'Recovery Assistant', te: 'నష్ట నివారణ సహాయకుడు' },
  dashboard: { en: 'Dashboard', te: 'డ్యాష్‌బోర్డ్' },
  profile: { en: 'Business Profile', te: 'వ్యాపార వివరాలు' },
  advisor: { en: 'AI Advisor', te: 'AI వ్యాపార సలహాదారు' },
  sahayak: { en: 'HopeSync Sahayak', te: 'HopeSync సహాయక్' },
  financials: { en: 'Financial Analysis', te: 'ఆర్థిక విశ్లేషణ' },
  'product-quality': { en: 'Quality & Profit', te: 'నాణ్యత & లాభం' },
  simulator: { en: 'Predictor & What-If', te: 'అంచనా & వాట్-ఇఫ్' },
  'loss-recovery': { en: 'Loss Recovery', te: 'నష్ట నివారణ' },
  market: { en: 'Market Insights', te: 'స్థానిక మార్కెట్' },
  schemes: { en: 'Govt Schemes', te: 'ప్రభుత్వ పథకాలు' },
  loans: { en: 'Loan Guidance', te: 'రుణ మార్గదర్శనం' },
  voice: { en: 'Voice Assistant', te: 'వాయిస్ సహాయకుడు' },
  skills: { en: 'Skill Builder', te: 'నైపుణ్య అభివృద్ధి' },
  reports: { en: 'Reports & Export', te: 'నివేదికలు' },
  settings: { en: 'Settings', te: 'సెట్టింగులు' },
};

export const UI_TEXT: Record<LanguageCode, Record<string, string>> = {
  en: {
    brand: 'HopeSync',
    tagline: 'Empowering Rural Entrepreneurs with AI.',
    subtitle: 'Hyper-Local Business Advisory & Financial Structuring',
    totalIncome: 'Total Income',
    totalExpenses: 'Total Expenses',
    netProfit: 'Net Profit',
    netLoss: 'Net Loss',
    totalSavings: 'Total Savings',
    demoModeActive: 'Demo Mode Active — Sample rural tailoring business data loaded for evaluation.',
    exitDemo: 'Clear Demo & Start Fresh',
    loadDemo: 'Load Demo Business',
    signOut: 'Sign Out',
    saveProfile: 'Save Business Profile',
    profitFormula: 'Net Profit = Total Revenue − Total Expenses',
  },
  te: {
    brand: 'HopeSync',
    tagline: 'గ్రామీణ పారిశ్రామికవేత్తలకు AI తోడ్పాటు.',
    subtitle: 'గ్రామీణ సూక్ష్మ వ్యాపార సలహా & ఆర్థిక ప్రణాళిక వేదిక',
    totalIncome: 'మొత్తం ఆదాయం',
    totalExpenses: 'మొత్తం ఖర్చులు',
    netProfit: 'నికర లాభం',
    netLoss: 'నికర నష్టం',
    totalSavings: 'మొత్తం పొదుపు',
    demoModeActive: 'డెమో మోడ్ యాక్టివ్ — నమూనా గ్రామీణ టైలరింగ్ వ్యాపార డేటా లోడ్ చేయబడింది.',
    exitDemo: 'డెమో తొలగించి కొత్తగా ప్రారంభించండి',
    loadDemo: 'డెమో వ్యాపారం లోడ్ చేయండి',
    signOut: 'లాగ్ అవుట్',
    saveProfile: 'వ్యాపార వివరాలు సేవ్ చేయండి',
    profitFormula: 'నికర లాభం = మొత్తం ఆదాయం − మొత్తం ఖర్చులు',
  },
};

export const SIDEBAR_GROUP_LABELS: Record<string, { en: string; te: string }> = {
  'Stage Workspace': { en: 'Stage Workspace', te: 'వ్యాపార దశలు' },
  'Overview & Advisory': { en: 'Overview & Advisory', te: 'సమీక్ష & సలహా' },
  'Opportunities & Profile': { en: 'Opportunities & Profile', te: 'అవకాశాలు & ప్రొఫైల్' },
  Account: { en: 'Account', te: 'ఖాతా' },
};

export const STAGE_LABELS: Record<'start' | 'running' | 'loss', { en: string; te: string }> = {
  start: { en: 'Stage 1: Start a Business', te: 'దశ 1: వ్యాపారం ప్రారంభించండి' },
  running: { en: 'Stage 2: Running a Business', te: 'దశ 2: నడుస్తున్న వ్యాపారం' },
  loss: { en: 'Stage 3: Recovery Assistant', te: 'దశ 3: నష్ట నివారణ సహాయకుడు' },
};

export function formatINR(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0';
  const hasDecimals = Math.abs(amount - Math.trunc(amount)) > 0.0001;
  return `₹${amount.toLocaleString('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  })}`;
}

export function formatINRPrecise(amount: number | string | null | undefined): string {
  if (amount === null || amount === undefined) return '—';
  const num = Number(amount);
  if (!Number.isFinite(num)) return '—';
  const sign = num < 0 ? '-' : '';
  return `${sign}₹${Math.abs(num).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const BUSINESS_CATEGORIES_TE: Record<string, string> = {
  'Tailoring & Apparel': 'టైలరింగ్ & వస్త్రాలు',
  'Grocery & Kirana': 'కిరాణా & జనరల్ స్టోర్',
  'Agri-Allied & Dairy': 'వ్యవసాయ అనుబంధ & పాడి పరిశ్రమ',
  'Agri-Allied & Food Processing': 'వ్యవసాయ అనుబంధ & ఆహార ప్రాసెసింగ్',
  'Handicrafts & Handloom': 'హస్తకళలు & చేనేత',
  'Small Manufacturing': 'చిన్న తరహా తయారీ',
  'Food Processing & Bakery': 'ఆహార ప్రాసెసింగ్ & బేకరీ',
  'Local Services': 'స్థానిక సేవలు',
  'Local Services & Small Manufacturing': 'స్థానిక సేవలు & చిన్న తరహా తయారీ',
};

export const AP_DISTRICTS_TE: Record<string, string> = {
  Guntur: 'గుంటూరు',
  'East Godavari': 'తూర్పు గోదావరి',
  'West Godavari': 'పశ్చిమ గోదావరి',
  Krishna: 'కృష్ణా',
  NTR: 'ఎన్టీఆర్',
  Chittoor: 'చిత్తూరు',
  Tirupati: 'తిరుపతి',
  Visakhapatnam: 'విశాఖపట్నం',
  Kurnool: 'కర్నూలు',
  Anantapur: 'అనంతపురం',
  Nellore: 'నెల్లూరు',
  Prakasam: 'ప్రకాశం',
  Srikakulam: 'శ్రీకాకుళం',
  Vizianagaram: 'విజయనగరం',
  Kadapa: 'కడప',
};

export const FINANCIAL_CATEGORIES_TE: Record<string, string> = {
  'Product Sales': 'ఉత్పత్తుల అమ్మకాలు',
  'Service Fee': 'సేవా రుసుము',
  'Custom Orders': 'ప్రత్యేక ఆర్డర్లు',
  'Custom Stitching': 'ప్రత్యేక కుట్టు ఆర్డర్లు',
  'School Uniforms': 'స్కూల్ యూనిఫారాలు',
  'Ready-made Kids Wear': 'రెడీమేడ్ పిల్లల దుస్తులు',
  Alterations: 'ఆల్టరేషన్లు & రిపేర్లు',
  'Raw Material': 'ముడి సరుకు',
  Inventory: 'సరుకు కొనుగోలు',
  'Rent & Electricity': 'అద్దె & కరెంట్ బిల్లు',
  Wages: 'కూలీ / జీతాలు',
  Transport: 'రవాణా ఖర్చు',
  'Transport & Misc': 'రవాణా & ఇతర ఖర్చులు',
  'Loan EMI': 'రుణ వాయిదా (EMI)',
  Marketing: 'ప్రచారం',
  'Emergency Fund': 'అత్యవసర నిధి',
  'Emergency Reserve': 'అత్యవసర పొదుపు',
  'Equipment Goal': 'పరికరాల పొదుపు',
  'Equipment Reserve': 'పరికరాల పొదుపు నిధి',
  'Festival Buffer': 'పండుగ నిల్వ',
  'Other Income': 'ఇతర ఆదాయం',
  'Other Expense': 'ఇతర ఖర్చు',
  Other: 'ఇతరములు',
  General: 'సాధారణం',
};

export const PLAN_STATUS_TE: Record<string, string> = {
  pending: 'పెండింగ్‌లో ఉంది',
  in_progress: 'కొనసాగుతోంది',
  completed: 'పూర్తయింది',
};

export const MODULE_TYPE_TE: Record<string, string> = {
  advisor: 'AI వ్యాపార సలహాదారు',
  loss_recovery: 'నష్ట నివారణ',
  sahayak: 'HopeSync సహాయక్',
  voice: 'వాయిస్ సహాయకుడు',
  start_plan: 'వ్యాపార ప్రారంభ ప్రణాళిక',
  product_quality: 'నాణ్యత & లాభం',
  financial_explain: 'ఆర్థిక విశ్లేషణ',
  scheme: 'ప్రభుత్వ పథకాలు',
  market: 'స్థానిక మార్కెట్',
  skill: 'నైపుణ్య అభివృద్ధి',
};

export const RISK_LEVEL_TE: Record<string, string> = {
  low: 'తక్కువ రిస్క్',
  moderate: 'మధ్యస్థ రిస్క్',
  high: 'ఎక్కువ రిస్క్',
};

export const HEALTH_RATING_TE: Record<string, string> = {
  strong: 'బలంగా ఉంది',
  steady: 'స్థిరంగా ఉంది',
  needs_attention: 'శ్రద్ధ అవసరం',
  critical: 'తక్షణ చర్య అవసరం',
  insufficient_data: 'డేటా సరిపోదు',
};

export const SOURCE_CATEGORY_TE: Record<string, string> = {
  'Government Schemes': 'ప్రభుత్వ పథకాలు',
  'Government Scheme': 'ప్రభుత్వ పథకం',
  'Business Management': 'వ్యాపార నిర్వహణ',
  'Financial Literacy': 'ఆర్థిక అవగాహన',
  'Marketing & Sales': 'మార్కెటింగ్ & అమ్మకాలు',
  'Loans & Credit': 'రుణాలు & క్రెడిట్',
  'Rural Entrepreneurship': 'గ్రామీణ వ్యాపార రంగం',
  'Loss Recovery': 'నష్ట నివారణ',
  'User Document': 'మీరు అప్‌లోడ్ చేసిన పత్రం',
  General: 'సాధారణం',
};

export function localizeCategory(category: string | null | undefined, language: LanguageCode): string {
  if (!category) return language === 'te' ? 'సాధారణం' : 'General';
  if (language !== 'te') return category;
  return BUSINESS_CATEGORIES_TE[category] ?? FINANCIAL_CATEGORIES_TE[category] ?? category;
}

export function localizeDistrict(district: string | null | undefined, language: LanguageCode): string {
  if (!district) return '';
  if (language !== 'te') return district;
  return AP_DISTRICTS_TE[district] ?? district;
}

export function localizeFinancialCategory(
  category: string | null | undefined,
  language: LanguageCode,
): string {
  if (!category) return language === 'te' ? 'సాధారణం' : 'General';
  if (language !== 'te') return category;
  return FINANCIAL_CATEGORIES_TE[category] ?? category;
}

export function localizePlanStatus(status: string, language: LanguageCode): string {
  if (language !== 'te') return status.replace('_', ' ');
  return PLAN_STATUS_TE[status] ?? status.replace('_', ' ');
}

export function localizeModuleType(moduleType: string, language: LanguageCode): string {
  if (language !== 'te') return moduleType.replace('_', ' ').toUpperCase();
  return MODULE_TYPE_TE[moduleType] ?? moduleType.replace('_', ' ');
}

export function localizeRiskLevel(level: string, language: LanguageCode): string {
  const key = level.toLowerCase();
  if (language !== 'te') return level.toUpperCase();
  return RISK_LEVEL_TE[key] ?? level.toUpperCase();
}

export function localizeHealthRating(rating: string, language: LanguageCode): string {
  if (language !== 'te') return rating.replace('_', ' ').toUpperCase();
  return HEALTH_RATING_TE[rating] ?? rating.replace('_', ' ');
}

export function localizeSourceCategory(category: string | null | undefined, language: LanguageCode): string {
  if (!category) return language === 'te' ? 'సాధారణం' : 'General';
  if (language !== 'te') return category;
  return SOURCE_CATEGORY_TE[category] ?? category;
}

export function formatDateLocalized(
  value: string | number | Date,
  language: LanguageCode,
  includeTime = false,
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const locale = language === 'te' ? 'te-IN' : 'en-IN';
  return includeTime ? date.toLocaleString(locale) : date.toLocaleDateString(locale);
}

