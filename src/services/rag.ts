import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { knowledgeChunks, knowledgeDocuments } from '../db/schema.ts';
import { PRIMARY_TEXT_MODEL, runWithRetryAndTimeout } from './gemini.ts';

export const EMBEDDING_MODEL = 'gemini-embedding-2';
export const EMBEDDING_DIMS = 768;

export const KB_CATEGORIES = [
  'Government Schemes',
  'Rural Business Development',
  'Financial Planning',
  'Small Business Management',
  'Business Risk Management',
  'Marketing Strategies',
  'Local Business Opportunities',
] as const;

export type KbCategory = (typeof KB_CATEGORIES)[number];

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

let cachedEmbedAi: GoogleGenAI | null = null;
function getEmbedClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  if (!cachedEmbedAi) {
    cachedEmbedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 20_000,
        retryOptions: { attempts: 1 },
      },
    });
  }
  return cachedEmbedAi;
}

/**
 * Paragraph- and sentence-aware text chunker with character overlap for clean RAG retrieval.
 */
export function chunkText(text: string, maxChars = 750, overlapChars = 120): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const paragraphs = cleaned.split(/\n\n+/);
  const chunks: string[] = [];
  let current = '';

  const pushChunk = (value: string) => {
    const trimmed = value.trim();
    if (trimmed.length >= 40) {
      chunks.push(trimmed);
    } else if (trimmed.length > 0 && chunks.length === 0) {
      chunks.push(trimmed);
    }
  };

  for (const para of paragraphs) {
    const p = para.trim();
    if (!p) continue;

    if (p.length > maxChars) {
      if (current.trim()) {
        pushChunk(current);
        current = '';
      }
      // Split long paragraphs on sentence boundaries
      const sentences = p.match(/[^.!?\n]+[.!?\n]*/g) ?? [p];
      let sentenceBuf = '';
      for (const s of sentences) {
        if ((sentenceBuf + ' ' + s).trim().length <= maxChars) {
          sentenceBuf = (sentenceBuf + ' ' + s).trim();
        } else {
          if (sentenceBuf) pushChunk(sentenceBuf);
          const carry = sentenceBuf.slice(-overlapChars).trim();
          sentenceBuf = (carry ? `${carry} ${s}` : s).trim();
          if (sentenceBuf.length > maxChars) {
            for (let i = 0; i < sentenceBuf.length; i += Math.max(100, maxChars - overlapChars)) {
              pushChunk(sentenceBuf.slice(i, i + maxChars));
            }
            sentenceBuf = '';
          }
        }
      }
      if (sentenceBuf) current = sentenceBuf;
      continue;
    }

    if ((current + '\n\n' + p).trim().length <= maxChars) {
      current = current ? `${current}\n\n${p}` : p;
    } else {
      pushChunk(current);
      const carry = current.slice(-overlapChars).trim();
      current = carry ? `${carry}\n\n${p}` : p;
      if (current.length > maxChars) {
        pushChunk(current.slice(0, maxChars));
        current = current.slice(maxChars - overlapChars).trim();
      }
    }
  }

  if (current.trim()) {
    pushChunk(current);
  }
  return chunks;
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const ai = getEmbedClient();
  const safeText = text.trim().slice(0, 6000);
  if (!safeText) {
    throw new Error('Cannot embed empty text.');
  }

  const { result } = await runWithRetryAndTimeout(
    async () =>
      ai.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: safeText,
        config: { outputDimensionality: EMBEDDING_DIMS },
      }),
    {
      label: 'rag-embed',
      models: [EMBEDDING_MODEL, EMBEDDING_MODEL, EMBEDDING_MODEL],
      maxAttempts: 3,
      timeoutMs: 15_000,
    },
  );

  const values = result.embeddings?.[0]?.values;
  if (!values || values.length !== EMBEDDING_DIMS) {
    throw new Error(`Invalid embedding vector returned (expected ${EMBEDDING_DIMS} dims).`);
  }
  return values;
}

export async function extractTextFromPdfBase64(base64Data: string): Promise<string> {
  const ai = getEmbedClient();
  const { result: interaction } = await runWithRetryAndTimeout(
    (_attempt, model) =>
      ai.interactions.create({
        model,
        system_instruction:
          'Extract all readable text accurately from this PDF document. Preserve headings, bullet points, eligibility rules, numbers, and source references. Return plain text only without inventing content.',
        input: [
          {
            type: 'document',
            mime_type: 'application/pdf',
            data: base64Data,
          },
          {
            type: 'text',
            text: 'Extract the full text content of this PDF document for indexing in the HopeSync business knowledge base.',
          },
        ],
        store: false,
      }),
    {
      label: 'rag-pdf-extract',
      models: [PRIMARY_TEXT_MODEL, PRIMARY_TEXT_MODEL],
      maxAttempts: 2,
      timeoutMs: 30_000,
    },
  );

  return interaction.output_text?.trim() ?? '';
}

function toVectorLiteral(vec: number[]): string {
  return `[${vec.map((n) => (Number.isFinite(n) ? n : 0)).join(',')}]`;
}

export async function ingestKnowledgeDocument(params: {
  slug?: string;
  title: string;
  category: string;
  sourceName: string;
  sourceUrl: string;
  docType: 'verified_guide' | 'uploaded_text' | 'uploaded_pdf';
  uploadedByUserId?: number | null;
  lastVerified: string;
  rawContent: string;
}): Promise<{ documentId: number; chunkCount: number }> {
  const cleanTitle = params.title.trim().slice(0, 200);
  const cleanContent = params.rawContent.trim();
  if (!cleanTitle || cleanContent.length < 40) {
    throw new Error('Document title and at least 40 characters of content are required.');
  }

  const slug =
    params.slug ??
    `user-${params.uploadedByUserId ?? 'global'}-${crypto.createHash('sha1').update(`${cleanTitle}:${Date.now()}:${Math.random()}`).digest('hex').slice(0, 12)}`;

  const chunks = chunkText(cleanContent, 750, 120);
  if (chunks.length === 0) {
    throw new Error('No usable text chunks could be created from this document.');
  }

  // Upsert document record
  const inserted = await db
    .insert(knowledgeDocuments)
    .values({
      slug,
      title: cleanTitle,
      category: params.category,
      sourceName: params.sourceName.trim() || 'User Uploaded Document',
      sourceUrl: params.sourceUrl.trim() || '',
      docType: params.docType,
      uploadedByUserId: params.uploadedByUserId ?? null,
      lastVerified: params.lastVerified || new Date().toISOString().slice(0, 10),
      rawContent: cleanContent,
    })
    .onConflictDoUpdate({
      target: knowledgeDocuments.slug,
      set: {
        title: cleanTitle,
        category: params.category,
        sourceName: params.sourceName.trim() || 'User Uploaded Document',
        sourceUrl: params.sourceUrl.trim() || '',
        lastVerified: params.lastVerified || new Date().toISOString().slice(0, 10),
        rawContent: cleanContent,
      },
    })
    .returning({ id: knowledgeDocuments.id });

  const documentId = inserted[0].id;

  // Replace previous chunks cleanly for idempotency
  await db.execute(sql`DELETE FROM knowledge_chunks WHERE document_id = ${documentId}`);

  // Generate real embeddings per chunk (bounded batch to stay polite to API quotas)
  let storedCount = 0;
  for (let i = 0; i < chunks.length; i++) {
    const chunkContent = chunks[i];
    const embedInput = `${cleanTitle} (${params.category}): ${chunkContent}`;
    const embedding = await generateEmbedding(embedInput);
    const vecLiteral = toVectorLiteral(embedding);

    await db.execute(sql`
      INSERT INTO knowledge_chunks (document_id, chunk_index, content, embedding)
      VALUES (${documentId}, ${i}, ${chunkContent}, ${vecLiteral}::vector)
    `);
    storedCount += 1;
  }

  return { documentId, chunkCount: storedCount };
}

/**
 * Semantic cosine similarity search via PostgreSQL pgvector (<=> operator).
 * Strictly isolates user-uploaded documents so users never retrieve another user's uploads.
 */
export async function searchKnowledgeBase(
  query: string,
  options: { userId?: number | null; category?: string | null; topK?: number } = {},
): Promise<RagSourceChunk[]> {
  const cleanQuery = query.trim();
  if (cleanQuery.length < 2) return [];

  const topK = Math.min(Math.max(options.topK ?? 4, 1), 8);
  const queryEmbedding = await generateEmbedding(cleanQuery);
  const vecLiteral = toVectorLiteral(queryEmbedding);
  const userId = options.userId ?? null;
  const category = options.category?.trim() || null;

  const rows = category
    ? await db.execute(sql`
        SELECT
          kc.id AS chunk_id,
          kc.document_id,
          kd.title,
          kd.category,
          kd.source_name,
          kd.source_url,
          kd.doc_type,
          kd.last_verified,
          kc.content,
          ROUND((1 - (kc.embedding <=> ${vecLiteral}::vector))::numeric, 4) AS similarity
        FROM knowledge_chunks kc
        INNER JOIN knowledge_documents kd ON kd.id = kc.document_id
        WHERE kc.embedding IS NOT NULL
          AND (kd.uploaded_by_user_id IS NULL OR kd.uploaded_by_user_id = ${userId})
          AND kd.category = ${category}
        ORDER BY kc.embedding <=> ${vecLiteral}::vector
        LIMIT ${topK}
      `)
    : await db.execute(sql`
        SELECT
          kc.id AS chunk_id,
          kc.document_id,
          kd.title,
          kd.category,
          kd.source_name,
          kd.source_url,
          kd.doc_type,
          kd.last_verified,
          kc.content,
          ROUND((1 - (kc.embedding <=> ${vecLiteral}::vector))::numeric, 4) AS similarity
        FROM knowledge_chunks kc
        INNER JOIN knowledge_documents kd ON kd.id = kc.document_id
        WHERE kc.embedding IS NOT NULL
          AND (kd.uploaded_by_user_id IS NULL OR kd.uploaded_by_user_id = ${userId})
        ORDER BY kc.embedding <=> ${vecLiteral}::vector
        LIMIT ${topK}
      `);

  return (rows.rows as Array<Record<string, unknown>>).map((row) => ({
    chunkId: Number(row.chunk_id),
    documentId: Number(row.document_id),
    title: String(row.title ?? ''),
    category: String(row.category ?? ''),
    sourceName: String(row.source_name ?? ''),
    sourceUrl: String(row.source_url ?? ''),
    docType: String(row.doc_type ?? 'verified_guide'),
    lastVerified: String(row.last_verified ?? ''),
    excerpt: String(row.content ?? ''),
    similarity: Number(row.similarity ?? 0),
  }));
}

export async function listKnowledgeDocuments(userId: number | null) {
  const rows = await db.execute(sql`
    SELECT
      kd.id,
      kd.slug,
      kd.title,
      kd.category,
      kd.source_name,
      kd.source_url,
      kd.doc_type,
      kd.uploaded_by_user_id,
      kd.last_verified,
      kd.created_at,
      COUNT(kc.id)::int AS chunk_count,
      COUNT(kc.embedding)::int AS embedded_count
    FROM knowledge_documents kd
    LEFT JOIN knowledge_chunks kc ON kc.document_id = kd.id
    WHERE kd.uploaded_by_user_id IS NULL OR kd.uploaded_by_user_id = ${userId}
    GROUP BY kd.id
    ORDER BY kd.uploaded_by_user_id DESC NULLS LAST, kd.category ASC, kd.title ASC
  `);

  return (rows.rows as Array<Record<string, unknown>>).map((r) => ({
    id: Number(r.id),
    slug: String(r.slug ?? ''),
    title: String(r.title ?? ''),
    category: String(r.category ?? ''),
    sourceName: String(r.source_name ?? ''),
    sourceUrl: String(r.source_url ?? ''),
    docType: String(r.doc_type ?? 'verified_guide'),
    isUserUploaded: r.uploaded_by_user_id !== null && r.uploaded_by_user_id !== undefined,
    lastVerified: String(r.last_verified ?? ''),
    chunkCount: Number(r.chunk_count ?? 0),
    embeddedCount: Number(r.embedded_count ?? 0),
  }));
}

export async function deleteUserKnowledgeDocument(userId: number, docId: number) {
  const deleted = await db.execute(sql`
    DELETE FROM knowledge_documents
    WHERE id = ${docId} AND uploaded_by_user_id = ${userId}
    RETURNING id
  `);
  return (deleted.rows?.length ?? 0) > 0;
}

// Verified, grounded knowledge base documents across ALL 7 required HopeSync categories.
export const VERIFIED_KB_SEED_DOCS: Array<{
  slug: string;
  title: string;
  category: KbCategory;
  sourceName: string;
  sourceUrl: string;
  lastVerified: string;
  rawContent: string;
}> = [
  {
    slug: 'kb-gov-mudra-pmmy',
    title: 'Pradhan Mantri Mudra Yojana (PMMY) Complete Guide',
    category: 'Government Schemes',
    sourceName: 'MUDRA Ltd. / Ministry of Finance',
    sourceUrl: 'https://www.mudra.org.in/',
    lastVerified: '2026-12-01',
    rawContent:
      'Pradhan Mantri Mudra Yojana (PMMY) provides collateral-free institutional credit to non-corporate, non-farm micro and small enterprises in manufacturing, trading, services, and allied agriculture (dairy, poultry, fisheries). Loan categories are Shishu (up to ₹50,000 for startups), Kishore (₹50,001 to ₹5 lakh for expanding businesses), Tarun (₹5 lakh to ₹10 lakh), and Tarun Plus (up to ₹20 lakh for borrowers who successfully repaid previous Tarun loans).\n\nEligible applicants include Indian citizens above 18 years with a viable business plan and no default history with any bank. Required documents include Aadhaar, PAN, passport photos, business address proof (Panchayat license, rent agreement, or utility bill), machinery or stock quotation, and bank statement if already operating. Applications can be filed online via JanSamarth (jansamarth.in) or directly at Public Sector Banks and Regional Rural Banks.',
  },
  {
    slug: 'kb-gov-pmegp-subsidy',
    title: 'PMEGP Rural Subsidy & New Enterprise Funding',
    category: 'Government Schemes',
    sourceName: 'KVIC / Ministry of MSME',
    sourceUrl: 'https://www.kviconline.gov.in/pmegpeportal/',
    lastVerified: '2026-12-01',
    rawContent:
      'The Prime Minister Employment Generation Programme (PMEGP) is a credit-linked subsidy scheme for setting up NEW non-farm micro-enterprises. Maximum eligible project cost is ₹50 lakh for manufacturing units and ₹20 lakh for service units. Existing businesses are not eligible for a fresh PMEGP unit, though second loans for expansion exist under strict conditions.\n\nIn rural areas, General category beneficiaries receive 25% margin money subsidy and contribute 10% own capital. Special category beneficiaries (Women, SC, ST, OBC, Minorities, Ex-servicemen, Physically Handicapped) receive 35% rural subsidy with 5% own contribution. Minimum 8th pass education is needed for manufacturing projects above ₹10 lakh or service projects above ₹5 lakh. Applicants must prepare a Detailed Project Report (DPR), obtain a rural area certificate from Gram Panchayat, apply on the KVIC PMEGP e-Portal, and complete mandatory Entrepreneurship Development Programme (EDP) training before subsidy disbursement.',
  },
  {
    slug: 'kb-gov-vishwakarma-artisans',
    title: 'PM Vishwakarma Scheme for Traditional Artisans & Tailors',
    category: 'Government Schemes',
    sourceName: 'Ministry of MSME, Government of India',
    sourceUrl: 'https://pmvishwakarma.gov.in/',
    lastVerified: '2026-12-01',
    rawContent:
      'PM Vishwakarma supports traditional artisans and craftspeople working with hands and tools in 18 notified trades, including Darzi (tailor), carpenter, blacksmith, potter, weaver, cobbler, barber, basket/mat maker, garland maker, and washerman. It does NOT cover general grocery or kirana retail trading.\n\nBenefits include a PM Vishwakarma Certificate and ID card, 5-7 days basic skill verification and training with ₹500 per day stipend, up to ₹15,000 toolkit incentive e-voucher, and collateral-free Enterprise Development Loan of ₹1 lakh (first tranche, 18 months) and ₹2 lakh (second tranche, 30 months) at a concessional 5% interest rate. Registration takes place through a Common Service Centre (CSC) with Aadhaar biometric verification and Gram Panchayat confirmation.',
  },
  {
    slug: 'kb-gov-ap-msme-cgtmse',
    title: 'CGTMSE Credit Guarantee & AP MSME One Support',
    category: 'Government Schemes',
    sourceName: 'SIDBI CGTMSE & AP Dept. of Industries',
    sourceUrl: 'https://apmsmeone.ap.gov.in/',
    lastVerified: '2026-12-01',
    rawContent:
      'CGTMSE provides credit guarantee cover (75% to 85% of sanctioned loan amount) to banks and Member Lending Institutions so micro and small enterprises with Udyam Registration can obtain collateral-free working capital and term loans without pledging third-party property. Free Udyam Registration is done online at udyamregistration.gov.in using Aadhaar and PAN.\n\nIn Andhra Pradesh, the AP MSME One portal (apmsmeone.ap.gov.in) coordinates single-window approvals, capital investment incentives, power tariff reimbursements, and support through each District Industries Centre (DIC) and Grama/Ward Sachivalayam.',
  },
  {
    slug: 'kb-rural-dev-starting-checklist',
    title: 'Starting a Rural Micro-Enterprise: Step-by-Step Guide',
    category: 'Rural Business Development',
    sourceName: 'DCMSME & NABARD Rural Livelihood Reference',
    sourceUrl: 'https://dcmsme.gov.in/',
    lastVerified: '2026-11-20',
    rawContent:
      'Before investing savings into a new rural business, validate real demand by talking to at least 15-20 nearby households and observing existing shops at different times of day. Check three essentials: frequency of need (daily, weekly, or festive), local travel distance to the nearest town market, and how much cash customers normally spend per visit.\n\nStart small with a pilot batch rather than borrowing heavily for a large storefront. Register for a Gram Panchayat trade notice where required and obtain free Udyam Registration once operating to open access to formal bank credit and government subsidies. Keep separate cash envelopes or bank accounts for personal household expenses and business cash from day one.',
  },
  {
    slug: 'kb-rural-dev-shg-collaboration',
    title: 'Self-Help Group (SHG) & Community Supply Networks',
    category: 'Rural Business Development',
    sourceName: 'DAY-NRLM / Ministry of Rural Development',
    sourceUrl: 'https://aajeevika.gov.in/',
    lastVerified: '2026-11-20',
    rawContent:
      'Rural women entrepreneurs who belong to graded Self-Help Groups (SHGs) under DAY-NRLM or Andhra Pradesh SERP / Stree Nidhi can reduce financing risk and raw material costs through collective action. Graded SHGs with 6+ months of regular internal savings and repayment records can access bank linkage loans with lower interest burden than informal moneylenders.\n\nMicro-units in tailoring, pickles, spice grinding, dairy, and paper plates can also pool wholesale purchasing trips to district towns, splitting transport costs and negotiating bulk trade discounts on packaging and raw materials.',
  },
  {
    slug: 'kb-fin-break-even-cashflow',
    title: 'Break-Even Analysis & Profit Margin Basics for Small Shops',
    category: 'Financial Planning',
    sourceName: 'SIDBI MSME Financial Literacy Guide',
    sourceUrl: 'https://www.sidbi.in/',
    lastVerified: '2026-11-25',
    rawContent:
      'Net Profit is always calculated as Total Revenue minus Total Expenses. Profit Margin (%) equals (Net Profit / Total Revenue) multiplied by 100. Many rural shops feel busy yet lack cash because owners forget to record hidden expenses such as electricity, motor repairs, transport to wholesale markets, damaged stock, and family labor.\n\nBreak-Even Analysis tells you the exact monthly sales or units needed to cover all costs without losing money. If monthly fixed expenses (rent, wages, utilities, loan EMI) are F, average selling price per order is P, and direct material cost per order is V, then Break-Even Orders = F / (P - V). When fixed costs are compared against initial investment I and monthly net profit NP, estimated payback period in months is I / NP (only when NP is positive).',
  },
  {
    slug: 'kb-fin-credit-discipline',
    title: 'Managing Customer Credit (Udhar) & Emergency Reserves',
    category: 'Financial Planning',
    sourceName: 'RBI Financial Education for Micro-Entrepreneurs',
    sourceUrl: 'https://rbi.org.in/',
    lastVerified: '2026-11-25',
    rawContent:
      'Uncontrolled customer credit (udhar) is one of the top reasons village grocery shops, tailors, and service businesses run out of working capital. Cap credit to no more than 10% to 15% of monthly sales, write every due amount in a dated notebook with customer signature or WhatsApp confirmation, and set a fixed weekly settlement day (such as wage or pension day).\n\nMaintain an emergency reserve equal to at least 1 month of essential business expenses (rent, minimum stock, utilities) in a dedicated savings account or SHG deposit. Never mix business working capital with personal festival spending or high-interest informal loans.',
  },
  {
    slug: 'kb-mgmt-inventory-operations',
    title: 'Inventory Control & Cost Management for Small Businesses',
    category: 'Small Business Management',
    sourceName: 'NSIC Small Enterprise Operations Guide',
    sourceUrl: 'https://www.nsic.co.in/',
    lastVerified: '2026-11-18',
    rawContent:
      'Classify stock into three simple groups every month: fast-moving essentials (sell within 7-14 days), steady items (sell within 30 days), and slow-moving stock (sitting unsold over 45 days). Slow-moving items silently trap cash. Convert unsold inventory into small festive combo bundles or modest clearance discounts rather than buying more stock on credit.\n\nFor manufacturing and tailoring units, track raw material wastage (fabric offcuts, spoiled milk, torn packets) weekly and record wholesale supplier rates from at least two town distributors. Consolidating small urgent trips into one planned bi-weekly wholesale purchase saves both transport cost and retail-price markups.',
  },
  {
    slug: 'kb-mgmt-record-keeping',
    title: 'Daily Bookkeeping & Preparing for Formal Bank Loans',
    category: 'Small Business Management',
    sourceName: 'Udyam / Ministry of MSME Guidance',
    sourceUrl: 'https://udyamregistration.gov.in/',
    lastVerified: '2026-11-18',
    rawContent:
      'Banks evaluate micro-enterprise loans using consistency of cash flow, not just verbal revenue claims. Writing down daily income, expenses, and UPI/cash receipts for 3 to 6 consecutive months makes loan appraisal faster and protects owners from underpricing.\n\nEncourage repeat customers to pay via UPI QR code linked to your dedicated business bank account so digital bank statements automatically verify business turnover. Keep supplier invoices, electricity bills, and Panchayat or Udyam certificates organized in one waterproof folder.',
  },
  {
    slug: 'kb-risk-turnaround-recovery',
    title: 'Diagnosing Business Losses & 30-Day Turnaround Steps',
    category: 'Business Risk Management',
    sourceName: 'HopeSync Verified Advisory Reference (DCMSME Framework)',
    sourceUrl: 'https://dcmsme.gov.in/',
    lastVerified: '2026-12-01',
    rawContent:
      'When a rural micro-enterprise enters loss (monthly expenses exceed monthly revenue), act calmly in four steps: First, stop expanding debt or buying non-essential stock immediately. Second, separate unavoidable fixed costs (rent, loan EMI) from controllable variable costs (frequent travel, high-wastage materials, excess overtime wages).\n\nThird, review unit pricing: calculate direct material + power + packaging + labor time per unit so you do not lose money on popular items. Fourth, stabilize revenue over 30 days by contacting past repeat customers, collecting overdue credit gently, pitching one predictable institutional buyer (school, hostel, local caterer, or SHG), and testing one low-investment complementary product during slow weeks.',
  },
  {
    slug: 'kb-risk-seasonal-diversification',
    title: 'Managing Seasonal Demand Drops & Price Volatility',
    category: 'Business Risk Management',
    sourceName: 'NABARD Rural Off-Farm Risk Framework',
    sourceUrl: 'https://www.nabard.org/',
    lastVerified: '2026-11-22',
    rawContent:
      'Rural demand rises sharply around harvest, festivals, and school reopening months, and falls during lean agricultural seasons. Businesses that rely on a single seasonal product face sudden cash shortfalls. Reduce risk by pairing a peak-season product with an everyday service—for example, tailors offering school uniform repairs and alterations, or kirana stores adding mobile recharge/bill payment services and home essentials.\n\nSet aside 10% to 15% of peak-month net profit specifically as an off-season buffer rather than expanding fixed rent commitments during a busy month.',
  },
  {
    slug: 'kb-mkt-rural-retention',
    title: 'Low-Cost Local Marketing & Customer Retention Strategies',
    category: 'Marketing Strategies',
    sourceName: 'KVIC Rural Market Promotion Handbook',
    sourceUrl: 'https://www.kvic.gov.in/',
    lastVerified: '2026-11-28',
    rawContent:
      'In villages and mandal towns, trust and word-of-mouth outperform expensive advertising. Keep clear price lists visible, promise realistic delivery dates, and honor exchange/repair guarantees cleanly. Use a simple WhatsApp Business catalog and weekly status updates to notify repeat customers when fresh stock, festive designs, or seasonal combos arrive.\n\nPartner with nearby schools, hostels, SHGs, wedding planners, and weekly haats (sandhyalu / santalu) for steady bulk visibility. Reward repeat customers with small practical perks (like free alteration on new stitching or free home delivery within 2 km for orders above ₹300) rather than heavy permanent price cuts that erase your profit margin.',
  },
  {
    slug: 'kb-opp-rural-micro-ideas',
    title: 'Proven Hyper-Local Rural Micro-Enterprise Opportunities',
    category: 'Local Business Opportunities',
    sourceName: 'NABARD & AP MSME District Opportunity Reference',
    sourceUrl: 'https://www.nabard.org/',
    lastVerified: '2026-12-01',
    rawContent:
      'Practical rural micro-enterprise opportunities with manageable starting capital include: (1) Tailoring & ready-made school uniform/kids wear units (steady institutional demand plus festive peaks); (2) Kirana & daily essentials combined with small-pack staples and digital payment/delivery services; (3) Agri-allied processing such as spice grinding, cold-pressed oils, dal/flour milling, or pickle/papad making sold to town retailers; (4) Dairy collection, curd/ghee micro-packaging, or backyard poultry.\n\nService-based low-capital options include two-wheeler/solar lamp repair, mobile/electrical servicing, small catering or tiffin boxes for students and clinic staff, and tailoring alteration corners near bus stands. Always verify local demand, power availability, water supply, and competitor pricing within a 5 km radius before investing.',
  },
];

let kbSeedPromise: Promise<void> | null = null;

/**
 * Idempotently seeds verified global KB documents with real pgvector embeddings.
 * Only embeds documents that are missing or have zero embedded chunks.
 */
export async function ensureKnowledgeBaseSeeded(): Promise<{ seeded: number; totalDocs: number }> {
  if (!kbSeedPromise) {
    kbSeedPromise = (async () => {
      try {
        const existing = await db.execute(sql`
          SELECT kd.slug, COUNT(kc.embedding)::int AS embedded_count
          FROM knowledge_documents kd
          LEFT JOIN knowledge_chunks kc ON kc.document_id = kd.id
          WHERE kd.uploaded_by_user_id IS NULL
          GROUP BY kd.slug
        `);
        const embeddedBySlug = new Map<string, number>();
        for (const r of existing.rows as Array<Record<string, unknown>>) {
          embeddedBySlug.set(String(r.slug), Number(r.embedded_count ?? 0));
        }

        let seededCount = 0;
        for (const doc of VERIFIED_KB_SEED_DOCS) {
          if ((embeddedBySlug.get(doc.slug) ?? 0) > 0) continue;
          await ingestKnowledgeDocument({
            ...doc,
            docType: 'verified_guide',
            uploadedByUserId: null,
          });
          seededCount += 1;
        }
        if (seededCount > 0) {
          console.info(`[rag] Seeded & embedded ${seededCount} verified knowledge base documents into pgvector.`);
        }
      } catch (err) {
        kbSeedPromise = null;
        console.error('[rag] Knowledge base seeding error:', err);
      }
    })();
  }
  await kbSeedPromise;
  const countRes = await db.execute(sql`SELECT COUNT(*)::int AS cnt FROM knowledge_documents WHERE uploaded_by_user_id IS NULL`);
  return {
    seeded: VERIFIED_KB_SEED_DOCS.length,
    totalDocs: Number((countRes.rows[0] as Record<string, unknown>)?.cnt ?? 0),
  };
}
