import type { LanguageCode } from '../types/app.ts';

export const START_BUSINESS_CATEGORIES = [
  'Tailoring & Apparel',
  'Grocery & Kirana',
  'Agri-Allied & Dairy',
  'Handicrafts & Handloom',
  'Small Manufacturing',
  'Food Processing & Bakery',
  'Local Services',
] as const;

export type StartBusinessVoiceField =
  | 'businessName'
  | 'businessType'
  | 'location'
  | 'investmentBudget'
  | 'expectedMonthlyRevenue'
  | 'skillsOrExperience'
  | 'businessIdea';

export type RecoveryVoiceField =
  | 'businessType'
  | 'monthlyRevenue'
  | 'monthlyExpenses'
  | 'financialChallenges'
  | 'customerDemand'
  | 'existingProblems'
  | 'recoveryNotes';

export type VoiceInputField = StartBusinessVoiceField | RecoveryVoiceField;

export function isAmountVoiceField(field: VoiceInputField): boolean {
  return (
    field === 'investmentBudget' ||
    field === 'expectedMonthlyRevenue' ||
    field === 'monthlyRevenue' ||
    field === 'monthlyExpenses'
  );
}

const CATEGORY_KEYWORDS: Array<{ category: (typeof START_BUSINESS_CATEGORIES)[number]; keywords: string[] }> = [
  {
    category: 'Tailoring & Apparel',
    keywords: [
      'tailor', 'tailoring', 'stitch', 'stitching', 'garment', 'apparel', 'boutique', 'cloth', 'clothes', 'blouse', 'uniform', 'saree', 'dress', 'sewing',
      'టైలర్', 'టైలరింగ్', 'కుట్టు', 'దుస్తులు', 'బట్టల', 'బ్లౌజ్', 'బోటిక్', 'యూనిఫాం', 'చీర',
    ],
  },
  {
    category: 'Grocery & Kirana',
    keywords: [
      'grocery', 'kirana', 'provision', 'supermarket', 'general store', 'vegetables', 'fruits', 'rice', 'ration', 'shop', 'store',
      'కిరాణా', 'కిరాణ', 'సరుకులు', 'కూరగాయలు', 'పండ్లు', 'బియ్యం', 'జనరల్ స్టోర్', 'షాప్',
    ],
  },
  {
    category: 'Agri-Allied & Dairy',
    keywords: [
      'dairy', 'milk', 'buffalo', 'cow', 'poultry', 'goat', 'sheep', 'farm', 'farming', 'agri', 'agriculture', 'honey', 'mushroom', 'fishery', 'fish', 'organic',
      'డైరీ', 'పాలు', 'పాల', 'గేదె', 'ఆవు', 'కోళ్ల', 'మేకల', 'వ్యవసాయ', 'చేపల', 'తేనె', 'పుట్టగొడుగుల',
    ],
  },
  {
    category: 'Handicrafts & Handloom',
    keywords: [
      'handicraft', 'handloom', 'loom', 'weaving', 'weaver', 'pottery', 'bamboo', 'craft', 'artisan', 'embroidery', 'bangle', 'jute', 'toy', 'handmade',
      'చేనేత', 'హస్తకళ', 'హస్తకళల', 'మగ్గం', 'కుండల', 'వెదురు', 'జూట్', 'గాజుల', 'బొమ్మల', 'ఎంబ్రాయిడరీ',
    ],
  },
  {
    category: 'Small Manufacturing',
    keywords: [
      'manufacturing', 'factory', 'unit', 'machine', 'brick', 'soap', 'candle', 'detergent', 'paper plate', 'flour mill', 'rice mill', 'oil mill', 'welding', 'agarbatti', 'incense', 'furniture',
      'తయారీ', 'యంత్ర', 'సబ్బు', 'కొవ్వొత్తి', 'పేపర్ ప్లేట్', 'పిండి మిల్లు', 'రైస్ మిల్లు', 'వెల్డింగ్', 'అగర్బత్తి', 'ఫర్నిచర్', 'ఇటుకల',
    ],
  },
  {
    category: 'Food Processing & Bakery',
    keywords: [
      'food', 'bakery', 'tiffin', 'catering', 'pickle', 'pickles', 'papad', 'spice', 'spices', 'masala', 'snack', 'snacks', 'sweet', 'sweets', 'tea', 'coffee', 'juice', 'millet', 'restaurant', 'hotel',
      'ఆహార', 'బేకరీ', 'టిఫిన్', 'క్యాటరింగ్', 'పచ్చళ్లు', 'పచ్చడి', 'అప్పడాలు', 'మసాలా', 'స్వీట్', 'స్వీట్లు', 'టీ', 'కాఫీ', 'జ్యూస్', 'హోటల్', 'చిరుధాన్యాల',
    ],
  },
  {
    category: 'Local Services',
    keywords: [
      'service', 'services', 'salon', 'parlour', 'parlor', 'beauty', 'repair', 'electrician', 'plumber', 'mechanic', 'mobile repair', 'xerox', 'printing', 'computer', 'internet', 'csc', 'laundry', 'ironing', 'transport', 'auto', 'tuition', 'clinic', 'medical',
      'సేవలు', 'సర్వీస్', 'బ్యూటీ', 'పార్లర్', 'సెలూన్', 'రిపేర్', 'ఎలక్ట్రీషియన్', 'ప్లంబర్', 'మెకానిక్', 'జిరాక్స్', 'ప్రింటింగ్', 'లాండ్రీ', 'ఇస్త్రీ', 'ట్యూషన్',
    ],
  },
];

// English & Telugu number words for natural spoken INR amount parsing
const NUMBER_WORDS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  // Common Telugu numbers
  'సున్నా': 0,
  'ఒక': 1,
  'ఒకటి': 1,
  'రెండు': 2,
  'మూడు': 3,
  'నాలుగు': 4,
  'ఐదు': 5,
  'ఆరు': 6,
  'ఏడు': 7,
  'ఎనిమిది': 8,
  'తొమ్మిది': 9,
  'పది': 10,
  'పదకొండు': 11,
  'పన్నెండు': 12,
  'పదిహేను': 15,
  'ఇరవై': 20,
  'ముప్పై': 30,
  'నలభై': 40,
  'యాభై': 50,
  'అరవై': 60,
  'డెబ్బై': 70,
  'ఎనభై': 80,
  'తొంభై': 90,
  // Transliterated Telugu
  oka: 1,
  okati: 1,
  rendu: 2,
  moodu: 3,
  naalugu: 4,
  nalugu: 4,
  aidu: 5,
  aaru: 6,
  edu: 7,
  enimidi: 8,
  tommidi: 9,
  padi: 10,
  padihenu: 15,
  iravai: 20,
  muppai: 30,
  nalabhai: 40,
  yabhai: 50,
  arabhai: 60,
  debbai: 70,
  enabhai: 80,
  tombhai: 90,
};

const SCALE_WORDS: Record<string, number> = {
  hundred: 100,
  'వంద': 100,
  'వందలు': 100,
  'వందల': 100,
  vanda: 100,
  thousand: 1000,
  thousands: 1000,
  k: 1000,
  'వేయి': 1000,
  'వేలు': 1000,
  'వేల': 1000,
  veyi: 1000,
  velu: 1000,
  vela: 1000,
  lakh: 100000,
  lakhs: 100000,
  lac: 100000,
  lacs: 100000,
  'లక్ష': 100000,
  'లక్షలు': 100000,
  'లక్షల': 100000,
  laksha: 100000,
  lakshalu: 100000,
  lakshala: 100000,
  crore: 10000000,
  crores: 10000000,
  'కోటి': 10000000,
  'కోట్లు': 10000000,
  koti: 10000000,
};

export function cleanVoiceText(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,;:!?-]+|[\s.,;:!?-]+$/g, '')
    .trim();
}

export function stripFieldPrefix(field: VoiceInputField, raw: string): string {
  let text = cleanVoiceText(raw);
  const patterns: Partial<Record<VoiceInputField, RegExp[]>> = {
    businessName: [
      /^(?:my\s+business\s+name\s+is|business\s+name\s+is|name\s+is|my\s+shop\s+name\s+is|shop\s+name\s+is|called)\s+/i,
      /^(?:నా\s+వ్యాపారం\s+పేరు|నా\s+వ్యాపార\s+పేరు|వ్యాపారం\s+పేరు|వ్యాపార\s+పేరు|నా\s+షాప్\s+పేరు|షాప్\s+పేరు)\s+/,
    ],
    location: [
      /^(?:my\s+location\s+is|business\s+location\s+is|location\s+is|located\s+(?:in|at)|village\s+is|district\s+is|place\s+is|in|at)\s+/i,
      /^(?:నా\s+ఊరు|మా\s+ఊరు|గ్రామం|ప్రాంతం|లొకేషన్|వ్యాపార\s+ప్రాంతం)\s+/,
    ],
    skillsOrExperience: [
      /^(?:i\s+have|my\s+experience\s+is|experience\s+is|my\s+skills\s+are)\s+/i,
      /^(?:నాకు|నా\s+అనుభవం|అనుభవం)\s+/,
    ],
  };

  const list = patterns[field] ?? [];
  for (const re of list) {
    text = text.replace(re, '').trim();
  }
  return cleanVoiceText(text);
}

/**
 * Parses natural English/Telugu spoken currency amounts into a non-negative integer string.
 * Examples:
 * - "₹25,000" -> "25000"
 * - "fifty thousand rupees" -> "50000"
 * - "1.5 lakh" -> "150000"
 * - "25k" -> "25000"
 * - "యాభై వేలు" -> "50000"
 * - "రెండు లక్షలు" -> "200000"
 */
export function parseSpokenInrAmount(raw: string): number | null {
  const normalized = raw
    .toLowerCase()
    .replace(/[₹,]/g, '')
    .replace(/\b(?:rs\.?|rupees?|inr|amount|budget|investment|revenue|monthly|expected|per\s+month|about|around|approximately|only)\b/gi, ' ')
    .replace(/(?:రూపాయలు|రూపాయి|మొత్తం|పెట్టుబడి|ఆదాయం|నెలకు|సుమారు|మాత్రమే)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return null;

  // Pattern 1: numeric with shorthand/scale suffix like "1.5 lakh", "50k", "25000", "25 వేలు"
  const compactMatch = normalized.match(/^(\d+(?:\.\d+)?)\s*(k|thousand|thousands|lakh|lakhs|lac|lacs|crore|crores|hundred|వేయి|వేలు|వేల|లక్ష|లక్షలు|లక్షల|వంద|వందలు|వందల|కోటి|కోట్లు|veyi|velu|vela|laksha|lakshalu|lakshala|vanda|koti)?$/);
  if (compactMatch) {
    const base = Number(compactMatch[1]);
    if (!Number.isFinite(base) || base < 0) return null;
    const scaleKey = compactMatch[2] ?? '';
    const mult = scaleKey ? (SCALE_WORDS[scaleKey] ?? 1) : 1;
    return Math.round(base * mult);
  }

  // Pattern 2: mixed or pure spoken words (e.g. "twenty five thousand", "two lakh fifty thousand", "యాభై వేలు", "ఇరవై ఐదు వేలు")
  const tokens = normalized.split(' ').filter(Boolean);
  let total = 0;
  let current = 0;
  let foundAny = false;

  for (const token of tokens) {
    // Handle attached shorthand like "50k" inside a longer sentence
    const attached = token.match(/^(\d+(?:\.\d+)?)(k)$/);
    if (attached) {
      current += Number(attached[1]) * 1000;
      foundAny = true;
      continue;
    }
    if (/^\d+(?:\.\d+)?$/.test(token)) {
      current += Number(token);
      foundAny = true;
      continue;
    }
    if (token === 'and' || token === 'మరియు') {
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(NUMBER_WORDS, token)) {
      current += NUMBER_WORDS[token];
      foundAny = true;
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(SCALE_WORDS, token)) {
      const scale = SCALE_WORDS[token];
      if (scale === 100) {
        current = (current === 0 ? 1 : current) * 100;
      } else {
        total += (current === 0 ? 1 : current) * scale;
        current = 0;
      }
      foundAny = true;
      continue;
    }
  }

  const sum = total + current;
  if (!foundAny || !Number.isFinite(sum) || sum < 0) {
    // Last fallback: extract first standalone digit sequence if embedded in a sentence
    const fallbackNum = normalized.match(/\d+(?:\.\d+)?/);
    if (fallbackNum) {
      const val = Math.round(Number(fallbackNum[0]));
      return Number.isFinite(val) && val >= 0 ? val : null;
    }
    return null;
  }

  return Math.round(sum);
}

/**
 * Matches spoken English or Telugu text to one of the exact Start a Business categories.
 */
export function matchSpokenCategory(
  raw: string,
): (typeof START_BUSINESS_CATEGORIES)[number] | null {
  const clean = cleanVoiceText(raw).toLowerCase();
  if (!clean) return null;

  // Exact match check first
  for (const cat of START_BUSINESS_CATEGORIES) {
    if (cat.toLowerCase() === clean) return cat;
  }

  let bestCategory: (typeof START_BUSINESS_CATEGORIES)[number] | null = null;
  let bestScore = 0;

  for (const entry of CATEGORY_KEYWORDS) {
    let score = 0;
    for (const kw of entry.keywords) {
      if (clean.includes(kw.toLowerCase())) {
        score += kw.length >= 5 ? 3 : 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestCategory = entry.category;
    }
  }

  return bestCategory;
}

export function formatVoiceResultPreview(
  field: VoiceInputField,
  rawTranscript: string,
  language: LanguageCode,
): {
  cleanedText: string;
  matchedCategory: (typeof START_BUSINESS_CATEGORIES)[number] | null;
  parsedAmount: number | null;
  warning: string | null;
} {
  const isTe = language === 'te';
  const cleanedText = stripFieldPrefix(field, rawTranscript);

  if (field === 'businessType') {
    const matchedCategory = matchSpokenCategory(cleanedText);
    return {
      cleanedText,
      matchedCategory,
      parsedAmount: null,
      warning: matchedCategory
        ? null
        : isTe
          ? 'సరైన వ్యాపార వర్గం స్పష్టంగా గుర్తించలేకపోయాము. దయచేసి జాబితా నుండి ఎంచుకుని నిర్ధారించండి లేదా మళ్లీ మాట్లాడండి.'
          : 'Could not match an exact category from speech. Please pick one below or try speaking again.',
    };
  }

  if (isAmountVoiceField(field)) {
    const parsedAmount = parseSpokenInrAmount(cleanedText);
    return {
      cleanedText: parsedAmount !== null ? String(parsedAmount) : cleanedText,
      matchedCategory: null,
      parsedAmount,
      warning:
        parsedAmount !== null
          ? null
          : isTe
            ? 'సరైన సంఖ్య గుర్తించలేకపోయాము. దయచేసి సంఖ్యను సరిచేసి నిర్ధారించండి లేదా మళ్లీ ప్రయత్నించండి.'
            : 'Could not detect a valid amount. Please edit the number below before confirming or try again.',
    };
  }

  return {
    cleanedText,
    matchedCategory: null,
    parsedAmount: null,
    warning: null,
  };
}
