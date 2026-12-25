export const SEED_SCHEMES = [
  {
    code: 'PM_MUDRA',
    name: 'Pradhan Mantri Mudra Yojana (PMMY)',
    nameTe: 'ప్రధానమంత్రి ముద్రా యోజన (PMMY)',
    authority: 'Ministry of Finance, Government of India & MUDRA Ltd.',
    scope: 'Central',
    benefitSummary:
      'Collateral-free micro-enterprise loans across Shishu (up to ₹50,000), Kishore (₹50,001 to ₹5 lakh), and Tarun (₹5 lakh to ₹10 lakh; Tarun Plus up to ₹20 lakh for prior repaid borrowers) for non-corporate, non-farm small/micro enterprises.',
    eligibility:
      'Indian citizens with a viable non-farm income-generating business plan in manufacturing, trading, services, or allied agriculture activities (dairy, poultry, fisheries) who have no default history with any bank.',
    documents: JSON.stringify([
      'Aadhaar Card & PAN Card',
      'Passport-size photographs',
      'Business plan / quotation for machinery or stock',
      'Proof of business address (Panchayat license / utility bill / rent agreement)',
      'Bank account statement (if existing business)',
    ]),
    applicationSteps: JSON.stringify([
      'Prepare a simple 1-page business cost and revenue estimate.',
      'Apply online via JanSamarth Portal (jansamarth.in) or visit your nearest Public/Regional Rural Bank branch.',
      'Submit KYC, business proof, and machinery/stock quotation.',
      'Bank conducts field verification and credit appraisal before sanctioning.',
    ]),
    officialUrl: 'https://www.mudra.org.in/',
    maxSupportAmount: 'Up to ₹10,00,000 (₹20,00,000 Tarun Plus)',
    lastVerified: '2026-12-01',
  },
  {
    code: 'PMEGP',
    name: 'Prime Minister’s Employment Generation Programme (PMEGP)',
    nameTe: 'ప్రధానమంత్రి ఉపాధి కల్పన కార్యక్రమం (PMEGP)',
    authority: 'Ministry of MSME & Khadi and Village Industries Commission (KVIC)',
    scope: 'Central',
    benefitSummary:
      'Credit-linked subsidy program for setting up new micro-enterprises in non-farm sectors. Rural area beneficiaries receive 25% subsidy (General) or 35% subsidy (Special categories including Women, SC, ST, OBC, Minorities, Ex-servicemen) on project cost.',
    eligibility:
      'Any individual above 18 years of age; minimum 8th pass required for projects above ₹10 lakh (manufacturing) or ₹5 lakh (service). Only new projects are eligible.',
    documents: JSON.stringify([
      'Aadhaar Card & PAN Card',
      'Detailed Project Report (DPR)',
      'Educational qualification certificate (if applicable)',
      'Rural area / Panchayat certificate & Caste/Special category certificate (if claiming 35% subsidy)',
      'EDP training undertaking',
    ]),
    applicationSteps: JSON.stringify([
      'Register and fill the online application on the KVIC PMEGP e-Portal (kviconline.gov.in).',
      'Upload DPR, rural certificate, and identity documents.',
      'District Level Task Force Committee (DLTFC) / KVIC-DIC screens the proposal and forwards it to your selected bank.',
      'Complete Entrepreneurship Development Programme (EDP) training before subsidy release.',
    ]),
    officialUrl: 'https://www.kviconline.gov.in/pmegpeportal/',
    maxSupportAmount: 'Up to ₹50 lakh (Mfg) / ₹20 lakh (Service) with 25–35% rural subsidy',
    lastVerified: '2026-12-01',
  },
  {
    code: 'PM_VISHWAKARMA',
    name: 'PM Vishwakarma Scheme',
    nameTe: 'పీఎం విశ్వకర్మ పథకం',
    authority: 'Ministry of MSME, Government of India',
    scope: 'Central',
    benefitSummary:
      'End-to-end support for traditional artisans and craftspeople (tailors/darzis, carpenters, blacksmiths, potters, weavers, cobblers, basket/mat makers, barbers). Includes Vishwakarma Certificate & ID Card, ₹500/day skill training stipend, ₹15,000 toolkit e-voucher, and collateral-free credit up to ₹3 lakh (₹1L + ₹2L) at 5% interest.',
    eligibility:
      'Artisans and craftspeople working with hands and tools in 18 notified traditional trades in rural or urban areas, aged 18+, not having availed similar central/state credit-based self-employment loans in the past 5 years.',
    documents: JSON.stringify([
      'Aadhaar Card (linked to mobile number)',
      'Bank account details & Ration Card',
      'Trade verification via Gram Panchayat / CSC',
    ]),
    applicationSteps: JSON.stringify([
      'Visit your nearest Common Service Centre (CSC) or register via pmvishwakarma.gov.in.',
      'Complete biometric Aadhaar verification and Gram Panchayat/ULB level verification.',
      'Attend basic 5–7 day skill verification and training to unlock toolkit voucher and credit.',
    ]),
    officialUrl: 'https://pmvishwakarma.gov.in/',
    maxSupportAmount: '₹15,000 toolkit grant + up to ₹3,00,000 loan at 5% interest',
    lastVerified: '2026-12-01',
  },
  {
    code: 'CGTMSE',
    name: 'Credit Guarantee Fund Trust for Micro and Small Enterprises (CGTMSE)',
    nameTe: 'క్రెడిట్ గ్యారెంటీ ఫండ్ ట్రస్ట్ (CGTMSE)',
    authority: 'Ministry of MSME & SIDBI',
    scope: 'Central',
    benefitSummary:
      'Provides credit guarantee cover (75% to 85% of sanctioned amount) to Member Lending Institutions so rural and small entrepreneurs can access collateral-free term loans and working capital without third-party property guarantees.',
    eligibility:
      'New and existing Micro and Small Enterprises registered on the Udyam Portal engaged in manufacturing or eligible service activities.',
    documents: JSON.stringify([
      'Udyam Registration Certificate',
      'Business KYC, PAN, and address proof',
      'Cash flow statement / sales records and project report',
    ]),
    applicationSteps: JSON.stringify([
      'Complete free Udyam Registration at udyamregistration.gov.in.',
      'Approach a CGTMSE Member Lending Institution (Scheduled Commercial Bank / RRB) for a collateral-free business loan.',
      'The bank applies for CGTMSE guarantee cover directly on your behalf during sanction.',
    ]),
    officialUrl: 'https://www.cgtmse.in/',
    maxSupportAmount: 'Guarantee cover on loans up to ₹5 Crore',
    lastVerified: '2026-12-01',
  },
  {
    code: 'AP_MSME_INDUSTRIAL',
    name: 'Andhra Pradesh MSME & Entrepreneurship Development Support (AP MSME One)',
    nameTe: 'ఆంధ్రప్రదేశ్ MSME & పారిశ్రామికవేత్తల ప్రోత్సాహక పథకాలు',
    authority: 'Department of Industries & Commerce, Government of Andhra Pradesh',
    scope: 'Andhra Pradesh',
    benefitSummary:
      'State-level incentives for micro and small units in Andhra Pradesh including capital investment subsidy, power tariff reimbursement, stamp duty exemption, and single-window clearance via AP MSME One / YSR AP One.',
    eligibility:
      'Micro and small manufacturing or eligible service units located in Andhra Pradesh holding valid Udyam Registration and fulfilling AP Industrial Policy norms.',
    documents: JSON.stringify([
      'Udyam Registration Certificate',
      'Aadhaar, PAN, and AP Grama/Ward Sachivalayam unit verification',
      'Bank sanction letter & machinery invoices',
      'Pollution / local body NOC where applicable',
    ]),
    applicationSteps: JSON.stringify([
      'Register your enterprise on Udyam and the AP Single Desk / AP MSME One Portal (apmsmeone.ap.gov.in).',
      'Consult the District Industries Centre (DIC) in your Andhra Pradesh district for active capital or women-entrepreneur incentives.',
      'Submit incentive claims online after commencing commercial operations.',
    ]),
    officialUrl: 'https://apmsmeone.ap.gov.in/',
    maxSupportAmount: 'State capital & power incentives per active AP Industrial Policy',
    lastVerified: '2026-12-01',
  },
  {
    code: 'STAND_UP_INDIA',
    name: 'Stand-Up India Scheme',
    nameTe: 'స్టాండ్-అప్ ఇండియా పథకం',
    authority: 'Department of Financial Services, Ministry of Finance',
    scope: 'Central',
    benefitSummary:
      'Facilitates bank loans between ₹10 lakh and ₹1 crore to at least one Scheduled Caste (SC) or Scheduled Tribe (ST) borrower and at least one Woman borrower per bank branch for setting up a greenfield enterprise in manufacturing, services, agri-allied, or trading sectors.',
    eligibility:
      'SC/ST and/or Women entrepreneurs above 18 years starting a first-time greenfield venture (51% shareholding by SC/ST or Woman entrepreneur in non-individual enterprises).',
    documents: JSON.stringify([
      'Identity, address, and category/gender proof',
      'Detailed greenfield project report',
      'Udyam / business registration & quotation',
    ]),
    applicationSteps: JSON.stringify([
      'Apply online at standupmitra.in or JanSamarth Portal.',
      'Connect with the Lead District Manager (LDM) or nearest bank branch for handholding support.',
    ]),
    officialUrl: 'https://www.standupmitra.in/',
    maxSupportAmount: '₹10 lakh to ₹1 Crore composite loan',
    lastVerified: '2026-12-01',
  },
];

export const SEED_LOANS = [
  {
    code: 'MUDRA_SHISHU_KISHORE',
    name: 'MUDRA Shishu & Kishore Micro-Enterprise Loan',
    nameTe: 'ముద్రా శిశు & కిశోర్ సూక్ష్మ వ్యాపార రుణం',
    lenderType: 'Public Sector Banks, Regional Rural Banks (APGVB / Saptagiri Grameena Bank), Microfinance Institutions',
    typicalAmountRange: '₹10,000 – ₹5,00,000',
    indicativeInterestRate: '8.5% – 12.5% p.a. (varies by bank & RBI MCLR)',
    tenureRange: '12 – 60 months',
    collateralNote: 'No collateral security required per RBI/MUDRA guidelines.',
    eligibilityGuidance:
      'Suitable for kirana shops, tailoring units, small eateries, repair workshops, and dairy/poultry micro-units with clean repayment history.',
    documents: JSON.stringify([
      'Aadhaar & PAN',
      'Shop/Panchayat registration or Udyam certificate',
      '6 months bank passbook / UPI statement',
      'Supplier quotation for stock or sewing/processing machine',
    ]),
    officialReferenceUrl: 'https://www.jansamarth.in/',
    lastVerified: '2026-12-01',
  },
  {
    code: 'PM_VISHWAKARMA_CREDIT',
    name: 'PM Vishwakarma Concessional Artisan Credit',
    nameTe: 'పీఎం విశ్వకర్మ రాయితీ కళాకారుల రుణం',
    lenderType: 'Scheduled Commercial Banks & Regional Rural Banks',
    typicalAmountRange: '₹1,00,000 (Tranche 1) + ₹2,00,000 (Tranche 2)',
    indicativeInterestRate: '5.0% fixed (with up to 8% government interest subvention)',
    tenureRange: '18 – 30 months',
    collateralNote: 'Collateral-free, guaranteed by CGTMSE.',
    eligibilityGuidance:
      'Available to artisans verified under PM Vishwakarma who have completed basic skill training and adopt digital transactions.',
    documents: JSON.stringify([
      'PM Vishwakarma Certificate & ID Card',
      'Aadhaar & active bank account',
      'Skill training completion record',
    ]),
    officialReferenceUrl: 'https://pmvishwakarma.gov.in/',
    lastVerified: '2026-12-01',
  },
  {
    code: 'SHG_BANK_LINKAGE',
    name: 'NRLM / SERP Self-Help Group (SHG) Enterprise Linkage Loan',
    nameTe: 'స్వయం సహాయక సంఘాల (SHG / స్త్రీ నిధి) వ్యాపార రుణం',
    lenderType: 'Banks via AP SERP / Stree Nidhi / DAY-NRLM',
    typicalAmountRange: '₹25,000 – ₹3,00,000 per member enterprise',
    indicativeInterestRate: '7% – 11% p.a. (eligible for interest subvention in rural AP)',
    tenureRange: '12 – 36 months',
    collateralNote: 'Group guarantee / SHG credit linkage without asset pledge.',
    eligibilityGuidance:
      'Rural women who are active members of a graded SHG (6+ months regular savings and internal repayment record).',
    documents: JSON.stringify([
      'SHG resolution & Village Organization (VO) recommendation',
      'Member Aadhaar & Bank Passbook',
      'Simple micro-credit plan',
    ]),
    officialReferenceUrl: 'https://aajeevika.gov.in/',
    lastVerified: '2026-12-01',
  },
  {
    code: 'PMEGP_TERM_LOAN',
    name: 'PMEGP Subsidy-Backed Composite Term Loan',
    nameTe: 'PMEGP సబ్సిడీ ఆధారిత వ్యాపార రుణం',
    lenderType: 'Public Sector Banks & Regional Rural Banks',
    typicalAmountRange: '₹2,00,000 – ₹50,00,000 (with 25%–35% rural margin money subsidy)',
    indicativeInterestRate: '10% – 12.5% p.a. (applied on net bank finance after subsidy lock-in rules)',
    tenureRange: '36 – 84 months',
    collateralNote: 'Loans up to ₹10 lakh are generally collateral-free; CGTMSE covers eligible MSME loans.',
    eligibilityGuidance:
      'For setting up a new rural manufacturing, food processing, handicraft, or service unit with 5%–10% own contribution.',
    documents: JSON.stringify([
      'PMEGP Online Application ID',
      'Detailed Project Report (DPR)',
      'Aadhaar, PAN, Rural Certificate, and Category Certificate',
      'Machinery quotations & shed lease/ownership paper',
    ]),
    officialReferenceUrl: 'https://www.kviconline.gov.in/pmegpeportal/',
    lastVerified: '2026-12-01',
  },
];

export const SEED_MARKET_DATA = [
  {
    district: 'Guntur',
    category: 'Tailoring & Apparel',
    demandOverview:
      'Steady rural and semi-urban household demand driven by school uniforms, festive wear, and blouse/alteration work across mandal headquarters.',
    competitionContext:
      'High density of basic home tailors; differentiation relies on timely delivery, ready-made kids wear, and embroidered bridal work.',
    opportunityNotes:
      'Partnering with local private schools for uniform contracts and offering doorstep pickup in nearby panchayats improves repeat orders.',
    sourceName: 'DCMSME District Industrial Profile – Guntur & AP Handlooms/Textiles Reference',
    sourceUrl: 'https://dcmsme.gov.in/',
    lastUpdated: '2026-10-15',
  },
  {
    district: 'Guntur',
    category: 'Grocery & Kirana',
    demandOverview:
      'Consistent daily essentials demand across villages; high seasonal velocity during Kharif/Rabi harvest periods and local festivals.',
    competitionContext:
      'Most villages have 3–6 small kirana stores competing on credit terms and proximity.',
    opportunityNotes:
      'Tracking fast-moving staples vs slow stock, introducing UPI QR billing, and bundling weekly household ration packs reduces credit lock-up.',
    sourceName: 'AP Directorate of Economics & Statistics / RBI Financial Inclusion Reference',
    sourceUrl: 'https://des.ap.gov.in/',
    lastUpdated: '2026-10-15',
  },
  {
    district: 'East Godavari',
    category: 'Agri-Allied & Food Processing',
    demandOverview:
      'Strong agricultural base in paddy, coconut, spices, and aquaculture creating scope for spice grinding, coconut value-addition, and dairy.',
    competitionContext:
      'Moderate local competition in unbranded bulk items; growing preference for clean, weighed, FSSAI-compliant small packs.',
    opportunityNotes:
      'Obtaining basic FSSAI registration and supplying 100g–500g packaged masalas or cold-pressed oil to nearby weekly haats/shandies increases margins.',
    sourceName: 'NABARD Rural Mart & AP Food Processing Society Public Reference',
    sourceUrl: 'https://www.nabard.org/',
    lastUpdated: '2026-10-15',
  },
  {
    district: 'Krishna',
    category: 'Handicrafts & Handloom',
    demandOverview:
      'Recognized craft clusters (Kalamkari, Kondapalli toys, handloom textiles) attract wholesale buyers and festival exhibitions.',
    competitionContext:
      'Artisans often face margin compression from middlemen when selling unbranded pieces locally.',
    opportunityNotes:
      'Registering under PM Vishwakarma and showcasing products at Lepakshi / NABARD Gramin Haat exhibitions improves direct realization.',
    sourceName: 'Office of Development Commissioner (Handicrafts) & AP Lepakshi',
    sourceUrl: 'https://handicrafts.nic.in/',
    lastUpdated: '2026-10-15',
  },
  {
    district: 'Chittoor',
    category: 'Agri-Allied & Dairy',
    demandOverview:
      'Strong smallholder dairy and horticulture belt (tomato, mango, groundnut) supporting milk chilling, fodder units, and pulp/pickle micro-units.',
    competitionContext:
      'High price sensitivity at farm-gate; consistent hygiene and reliable collection timing win loyalty.',
    opportunityNotes:
      'Value-added products like sun-dried tomato/mango pickles and clean cattle feed mixtures reduce perishable spoilage risk.',
    sourceName: 'NABARD Potential Linked Credit Plan (PLP) Summary Reference',
    sourceUrl: 'https://www.nabard.org/',
    lastUpdated: '2026-10-15',
  },
  {
    district: 'Visakhapatnam',
    category: 'Local Services & Small Manufacturing',
    demandOverview:
      'Peri-urban and agency mandals show rising demand for two-wheeler repair, solar pump/appliance servicing, and eco-friendly paper/leaf plates.',
    competitionContext:
      'Low structured service quality in rural pockets creates room for reliable, transparent-pricing workshops.',
    opportunityNotes:
      'Maintaining spare-part inventory logs and offering WhatsApp service reminders builds steady recurring customers.',
    sourceName: 'MSME Development & Facilitation Office (MSME-DFO) Visakhapatnam Reference',
    sourceUrl: 'https://dcmsme.gov.in/',
    lastUpdated: '2026-10-15',
  },
];

export const SEED_SKILLS = [
  {
    skillKey: 'leadership',
    title: 'Leadership',
    titleTe: 'నాయకత్వం (Leadership)',
    description: 'Guiding helpers, family members, or trainees clearly with fairness, respect, and shared purpose.',
    dailyChallenge: 'Hold a 10-minute morning check-in with your helper or family partner to assign today’s top 2 priorities.',
    scenarioPrompt: 'An apprentice in your shop repeatedly makes a stitching or packing mistake when orders pile up. How do you address this constructively?',
    quizQuestion: 'What is the most effective way for a small shop owner to delegate work during busy market days?',
    quizOptions: JSON.stringify([
      'Show one clear example, set a target time, and check the first piece together',
      'Do every single task alone so nothing goes wrong',
      'Wait until closing time to point out all errors at once',
    ]),
    constructiveTakeaway: 'Clear demonstration plus an early quality check saves rework and builds team confidence.',
  },
  {
    skillKey: 'communication',
    title: 'Communication Skills',
    titleTe: 'భావప్రసార నైపుణ్యం (Communication)',
    description: 'Explaining prices, delivery dates, and product quality politely and transparently to villagers and suppliers.',
    dailyChallenge: 'Practice quoting your price with a clear breakdown of material quality and completion time to 3 customers today.',
    scenarioPrompt: 'A regular customer asks for extra credit when your shop already has ₹12,000 pending in udhaar. How do you decline politely without losing goodwill?',
    quizQuestion: 'Which approach maintains trust when an order will be delayed by one day?',
    quizOptions: JSON.stringify([
      'Inform the customer proactively before the promised time with an exact new pickup slot',
      'Wait for the customer to arrive at the shop and explain then',
      'Avoid answering phone calls until the item is ready',
    ]),
    constructiveTakeaway: 'Early, honest communication protects your reputation far more than silent delays.',
  },
  {
    skillKey: 'confidence',
    title: 'Confidence',
    titleTe: 'ఆత్మవిశ్వాసం (Confidence)',
    description: 'Standing calmly behind the fair value of your craft, service, and bank loan proposals.',
    dailyChallenge: 'Introduce your business and its key strength in 3 confident sentences—try saying it aloud in Telugu or English.',
    scenarioPrompt: 'A wholesale buyer offers 20% below your cost price claiming others sell cheaper. How do you respond?',
    quizQuestion: 'What strengthens a micro-entrepreneur’s confidence during a bank loan interview?',
    quizOptions: JSON.stringify([
      'Knowing your daily sales, monthly expenses, and exact loan usage in writing',
      'Promising double sales without showing any past records',
      'Letting someone else speak while staying silent',
    ]),
    constructiveTakeaway: 'Written numbers and clear product knowledge naturally create quiet confidence.',
  },
  {
    skillKey: 'decision_making',
    title: 'Decision-Making',
    titleTe: 'నిర్ణయాధికారం (Decision-Making)',
    description: 'Choosing between competing priorities using costs, demand, and cash-in-hand rather than guesswork.',
    dailyChallenge: 'Before buying new stock today, write down: How fast will 70% of this sell? Do I have cash left for electricity/rent?',
    scenarioPrompt: 'You have ₹8,000 spare cash: Supplier A offers a bulk discount on slow-moving goods, while Supplier B sells fast-moving essentials at standard rates. What should guide your choice?',
    quizQuestion: 'When cash flow is tight, which inventory decision is safer?',
    quizOptions: JSON.stringify([
      'Prioritize fast-moving items that turn back into cash within 7–14 days',
      'Lock all ₹8,000 in slow-moving items just for a 10% bulk discount',
      'Buy on high-interest informal credit without checking demand',
    ]),
    constructiveTakeaway: 'Cash rotation speed often matters more to small businesses than bulk discount percentages.',
  },
  {
    skillKey: 'problem_solving',
    title: 'Problem-Solving',
    titleTe: 'సమస్య పరిష్కారం (Problem-Solving)',
    description: 'Breaking down falling sales, spoilage, or equipment breakdowns into small fixable steps.',
    dailyChallenge: 'Write down one recurring bottleneck in your daily work and brainstorm two low-cost workarounds.',
    scenarioPrompt: 'Power cuts between 2 PM and 5 PM are delaying your electric sewing or grinding work. How can you reorganize your day?',
    quizQuestion: 'What is the best first step when monthly profit drops unexpectedly?',
    quizOptions: JSON.stringify([
      'Separate fixed costs, raw material costs, and daily sales logs to find the exact leak',
      'Immediately slash product quality to save money',
      'Ignore it and hope next month improves automatically',
    ]),
    constructiveTakeaway: 'Measuring where money enters and leaves turns a stressful problem into an actionable fix.',
  },
  {
    skillKey: 'time_management',
    title: 'Time Management',
    titleTe: 'సమయ నిర్వహణ (Time Management)',
    description: 'Balancing peak customer hours, procurement trips, record keeping, and family responsibilities.',
    dailyChallenge: 'Reserve the last 15 minutes before closing exclusively for writing down the day’s income and expenses.',
    scenarioPrompt: 'You spend 3 mornings a week traveling to the town market for small errands, missing peak village customer hours. How can you adjust?',
    quizQuestion: 'How do successful rural shopkeepers handle bookkeeping without losing selling time?',
    quizOptions: JSON.stringify([
      'Batch receipts in a box during peak hours and log totals in 10 minutes each evening',
      'Try to remember all weekly transactions from memory on Sunday',
      'Never write down small expenses under ₹100',
    ]),
    constructiveTakeaway: 'Batching supply trips and fixing a daily 10-minute closing ledger habit frees hours every week.',
  },
  {
    skillKey: 'financial_discipline',
    title: 'Financial Discipline',
    titleTe: 'ఆర్థిక క్రమశిక్షణ (Financial Discipline)',
    description: 'Separating household spending from business cash and setting aside small daily/weekly reserves.',
    dailyChallenge: 'Keep a separate pouch or UPI account for shop earnings so household groceries are recorded as owner drawings, not hidden losses.',
    scenarioPrompt: 'During a busy festival week, ₹15,000 cash is in the drawer. A relative asks to borrow ₹5,000 immediately. How do you evaluate?',
    quizQuestion: 'Why is separating personal and business cash essential for micro-entrepreneurs?',
    quizOptions: JSON.stringify([
      'It shows the true profit of the business and prevents running out of money to restock',
      'It is only required for large city factories',
      'It makes taxes higher',
    ]),
    constructiveTakeaway: 'Treating business cash as dedicated capital keeps your shelves stocked and makes bank credit easier.',
  },
  {
    skillKey: 'creativity',
    title: 'Creativity',
    titleTe: 'సృజనాత్మకత (Creativity)',
    description: 'Finding affordable ways to bundle products, reduce scrap waste, and attract neighborhood buyers.',
    dailyChallenge: 'Identify one leftover material or slow item in your shop and design a useful combo or sample pack.',
    scenarioPrompt: 'A tailoring unit ends up with bags of colorful cotton fabric offcuts every month. How could this become extra revenue?',
    quizQuestion: 'Which low-cost creative tactic works well for rural customer attraction?',
    quizOptions: JSON.stringify([
      'Bundling complementary items (e.g., festival combo pack) and displaying clear prices outside the shop',
      'Spending half of monthly profit on distant city billboards',
      'Copying every competitor without adding any local convenience',
    ]),
    constructiveTakeaway: 'Practical creativity turns waste or slow stock into affordable, attractive local offerings.',
  },
  {
    skillKey: 'risk_management',
    title: 'Risk Management',
    titleTe: 'నష్ట నివారణ & రిస్క్ మేనేజ్‌మెంట్ (Risk Management)',
    description: 'Protecting against seasonal slumps, spoilage, credit defaults, and single-supplier dependence.',
    dailyChallenge: 'Check if you rely on only one supplier or one major buyer—identify one backup contact today.',
    scenarioPrompt: 'Monsoon rains reduce footfall by 40% for 6 weeks in your village. How can you prepare ahead?',
    quizQuestion: 'What is a healthy way to manage customer credit (udhaar) risk?',
    quizOptions: JSON.stringify([
      'Set a modest per-customer credit cap, record due dates, and send polite reminders',
      'Offer unlimited credit to anyone who asks',
      'Refuse every repeat customer without explanation',
    ]),
    constructiveTakeaway: 'Small weekly reserves, backup suppliers, and written credit caps protect your livelihood in lean seasons.',
  },
  {
    skillKey: 'crm',
    title: 'Customer Relationship Management',
    titleTe: 'కస్టమర్ సంబంధాల నిర్వహణ (Customer Care)',
    description: 'Turning one-time village buyers into loyal repeat advocates through warm, reliable service.',
    dailyChallenge: 'Follow up politely with 2 recent customers to ask if the product or stitching fit well.',
    scenarioPrompt: 'A customer returns a food item or garment saying it didn’t meet expectations. How do you handle it?',
    quizQuestion: 'Why do loyal repeat customers matter more than constant one-time buyers?',
    quizOptions: JSON.stringify([
      'Repeat customers cost zero advertising to bring back and refer neighbors via word of mouth',
      'Repeat customers never care about product quality',
      'One-time buyers always pay higher margins',
    ]),
    constructiveTakeaway: 'Resolving one complaint gracefully often wins five referrals in a close-knit village.',
  },
  {
    skillKey: 'adaptability',
    title: 'Adaptability',
    titleTe: 'మార్పులకు అనుగుణంగా మారడం (Adaptability)',
    description: 'Adjusting product mix for seasons, accepting UPI payments, and adopting simple digital bookkeeping.',
    dailyChallenge: 'Notice one changing customer habit in your village (e.g., UPI payments or ready-to-cook items) and test a small adaptation.',
    scenarioPrompt: 'Younger villagers increasingly order packaged snacks and pay by QR instead of carrying cash. How should a traditional store respond?',
    quizQuestion: 'What is the smartest way to test a new product or service line?',
    quizOptions: JSON.stringify([
      'Start with a small trial batch, track customer feedback for 2 weeks, and expand what sells',
      'Borrow heavily to overhaul the entire shop overnight',
      'Avoid all new trends permanently',
    ]),
    constructiveTakeaway: 'Small, low-cost experiments let you adapt safely without risking your core capital.',
  },
];
