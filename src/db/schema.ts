import { relations } from 'drizzle-orm';
import { boolean, customType, integer, numeric, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

// Native PostgreSQL pgvector(768) column type (extension vector 0.8.7 enabled in Cloud SQL)
const vector768 = customType<{ data: number[] | null; driverData: string | null }>({
  dataType() {
    return 'vector(768)';
  },
  toDriver(value: number[] | null): string | null {
    if (!value || value.length === 0) return null;
    return `[${value.join(',')}]`;
  },
  fromDriver(value: string | null): number[] | null {
    if (!value) return null;
    const trimmed = value.trim().replace(/^\[/, '').replace(/\]$/, '');
    if (!trimmed) return [];
    return trimmed.split(',').map(Number);
  },
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  passwordHash: text('password_hash'),
  authProvider: text('auth_provider').default('google').notNull(), // 'google' | 'email' | 'both'
  passwordUpdatedAt: timestamp('password_updated_at'),
  preferredLanguage: text('preferred_language').default('en').notNull(),
  voiceConsentGranted: boolean('voice_consent_granted').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const authSessions = pgTable('auth_sessions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  revokedAt: timestamp('revoked_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const passwordResetTokens = pgTable('password_reset_tokens', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const businessProfiles = pgTable('business_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  entrepreneurName: text('entrepreneur_name').notNull(),
  village: text('village').notNull(),
  district: text('district').notNull(),
  state: text('state').default('Andhra Pradesh').notNull(),
  businessName: text('business_name').notNull(),
  category: text('category').notNull(),
  businessStage: text('business_stage'), // 'start' | 'running' | 'loss' | null
  experienceYears: integer('experience_years').default(0).notNull(),
  startingBudget: integer('starting_budget').default(0).notNull(),
  employeeCount: integer('employee_count').default(1).notNull(),
  monthlyTargetRevenue: integer('monthly_target_revenue').default(30000).notNull(),
  monthlySavingsGoal: integer('monthly_savings_goal').default(5000).notNull(),
  expectedWorkingDays: integer('expected_working_days').default(26).notNull(),
  goals: text('goals').notNull(),
  isDemo: boolean('is_demo').default(false).notNull(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const financialRecords = pgTable('financial_records', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  businessId: integer('business_id').references(() => businessProfiles.id, { onDelete: 'set null' }),
  recordType: text('record_type').notNull(), // 'income' | 'expense' | 'savings'
  category: text('category').notNull(),
  amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  description: text('description').notNull(),
  recordDate: text('record_date').notNull(), // YYYY-MM-DD
  createdAt: timestamp('created_at').defaultNow(),
});

export const aiRecommendations = pgTable('ai_recommendations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  businessProfileId: integer('business_profile_id').references(() => businessProfiles.id, {
    onDelete: 'set null',
  }),
  businessNameSnapshot: text('business_name_snapshot'),
  moduleType: text('module_type').notNull(), // 'advisor' | 'loss_recovery' | 'voice' | 'market' | 'start_plan'
  language: text('language').default('en').notNull(),
  prompt: text('prompt').notNull(),
  summary: text('summary').notNull(),
  responseJson: text('response_json').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const advisorMessages = pgTable('advisor_messages', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  threadId: text('thread_id').notNull(),
  role: text('role').notNull(), // 'user' | 'assistant'
  language: text('language').default('en').notNull(),
  content: text('content').notNull(),
  sourcesJson: text('sources_json'), // Retrieved RAG chunks & scheme citations
  stage: text('stage'), // 'start' | 'running' | 'loss' | null
  createdAt: timestamp('created_at').defaultNow(),
});

export const savedBusinessPlans = pgTable('saved_business_plans', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  businessProfileId: integer('business_profile_id').references(() => businessProfiles.id, {
    onDelete: 'set null',
  }),
  stage: text('stage').default('start').notNull(),
  title: text('title').notNull(),
  businessType: text('business_type').notNull(),
  location: text('location').notNull(),
  investmentInr: integer('investment_inr').default(0).notNull(),
  summary: text('summary').notNull(),
  contentJson: text('content_json').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const knowledgeDocuments = pgTable('knowledge_documents', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  sourceName: text('source_name').notNull(),
  sourceUrl: text('source_url').notNull(),
  docType: text('doc_type').default('verified_guide').notNull(), // 'verified_guide' | 'uploaded_text' | 'uploaded_pdf'
  uploadedByUserId: integer('uploaded_by_user_id').references(() => users.id, {
    onDelete: 'cascade',
  }),
  lastVerified: text('last_verified').notNull(),
  rawContent: text('raw_content').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const knowledgeChunks = pgTable('knowledge_chunks', {
  id: serial('id').primaryKey(),
  documentId: integer('document_id')
    .references(() => knowledgeDocuments.id, { onDelete: 'cascade' })
    .notNull(),
  chunkIndex: integer('chunk_index').notNull(),
  content: text('content').notNull(),
  embedding: vector768('embedding'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const businessLossRecords = pgTable('business_loss_records', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  periodLabel: text('period_label').notNull(),
  totalIncome: integer('total_income').notNull(),
  totalExpenses: integer('total_expenses').notNull(),
  netProfitOrLoss: integer('net_profit_or_loss').notNull(),
  identifiedDrivers: text('identified_drivers').notNull(),
  expenseReductionIdeas: text('expense_reduction_ideas').notNull(),
  demandBoostIdeas: text('demand_boost_ideas').notNull(),
  pricingSupplierReview: text('pricing_supplier_review').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const improvementPlans = pgTable('improvement_plans', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  dayRange: text('day_range').notNull(),
  actionItem: text('action_item').notNull(),
  expectedImpact: text('expected_impact').notNull(),
  status: text('status').default('pending').notNull(), // 'pending' | 'in_progress' | 'completed'
  createdAt: timestamp('created_at').defaultNow(),
});

export const learningProgress = pgTable('learning_progress', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  skillKey: text('skill_key').notNull(),
  completedChallenges: integer('completed_challenges').default(0).notNull(),
  quizScore: integer('quiz_score').default(0).notNull(),
  notes: text('notes'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const governmentSchemes = pgTable('government_schemes', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  nameTe: text('name_te').notNull(),
  authority: text('authority').notNull(),
  scope: text('scope').notNull(), // 'Central' | 'Andhra Pradesh'
  benefitSummary: text('benefit_summary').notNull(),
  eligibility: text('eligibility').notNull(),
  documents: text('documents').notNull(),
  applicationSteps: text('application_steps').notNull(),
  officialUrl: text('official_url').notNull(),
  maxSupportAmount: text('max_support_amount').notNull(),
  lastVerified: text('last_verified').notNull(),
});

export const loanInformation = pgTable('loan_information', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  nameTe: text('name_te').notNull(),
  lenderType: text('lender_type').notNull(),
  typicalAmountRange: text('typical_amount_range').notNull(),
  indicativeInterestRate: text('indicative_interest_rate').notNull(),
  tenureRange: text('tenure_range').notNull(),
  collateralNote: text('collateral_note').notNull(),
  eligibilityGuidance: text('eligibility_guidance').notNull(),
  documents: text('documents').notNull(),
  officialReferenceUrl: text('official_reference_url').notNull(),
  lastVerified: text('last_verified').notNull(),
});

export const marketInformation = pgTable('market_information', {
  id: serial('id').primaryKey(),
  district: text('district').notNull(),
  category: text('category').notNull(),
  demandOverview: text('demand_overview').notNull(),
  competitionContext: text('competition_context').notNull(),
  opportunityNotes: text('opportunity_notes').notNull(),
  sourceName: text('source_name').notNull(),
  sourceUrl: text('source_url').notNull(),
  lastUpdated: text('last_updated').notNull(),
});

export const entrepreneurSkills = pgTable('entrepreneur_skills', {
  id: serial('id').primaryKey(),
  skillKey: text('skill_key').notNull().unique(),
  title: text('title').notNull(),
  titleTe: text('title_te').notNull(),
  description: text('description').notNull(),
  dailyChallenge: text('daily_challenge').notNull(),
  scenarioPrompt: text('scenario_prompt').notNull(),
  quizQuestion: text('quiz_question').notNull(),
  quizOptions: text('quiz_options').notNull(),
  constructiveTakeaway: text('constructive_takeaway').notNull(),
});

export const productQualityAnalyses = pgTable('product_quality_analyses', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  productName: text('product_name').notNull(),
  businessCategory: text('business_category').default('Tailoring & Apparel').notNull(),
  analysisMonth: text('analysis_month').notNull(), // YYYY-MM
  stitchingQuality: text('stitching_quality').notNull(),
  fittingQuality: text('fitting_quality').notNull(),
  clothQuality: text('cloth_quality').notNull(),
  finishingQuality: text('finishing_quality').notNull(),
  customerFeedback: text('customer_feedback').notNull(),
  imageAnalyzed: boolean('image_analyzed').default(false).notNull(),
  imageFileName: text('image_file_name'),
  unitsSold: integer('units_sold').notNull(),
  unitsUnsold: integer('units_unsold').default(0).notNull(),
  sellingPriceInr: integer('selling_price_inr').notNull(),
  materialCostPerUnitInr: integer('material_cost_per_unit_inr').notNull(),
  labourCostPerUnitInr: integer('labour_cost_per_unit_inr').notNull(),
  otherExpensesInr: integer('other_expenses_inr').default(0).notNull(),
  totalRevenueInr: integer('total_revenue_inr').notNull(),
  totalExpensesInr: integer('total_expenses_inr').notNull(),
  unsoldInventoryValueInr: integer('unsold_inventory_value_inr').default(0).notNull(),
  netProfitOrLossInr: integer('net_profit_or_loss_inr').notNull(),
  profitMarginPct: text('profit_margin_pct').notNull(),
  qualityScore: integer('quality_score').notNull(),
  qualityRating: text('quality_rating').notNull(), // 'excellent' | 'good' | 'needs_improvement' | 'critical'
  language: text('language').default('en').notNull(),
  analysisJson: text('analysis_json').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const guidanceFeedback = pgTable('guidance_feedback', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  recommendationId: integer('recommendation_id').references(() => aiRecommendations.id, {
    onDelete: 'set null',
  }),
  moduleType: text('module_type').notNull(), // 'advisor' | 'loss_recovery' | 'sahayak' | 'voice' | 'start_plan' | 'product_quality' | 'financial_explain'
  guidanceSummary: text('guidance_summary').notNull(),
  wasHelpful: text('was_helpful').notNull(), // 'yes' | 'no' | 'partially'
  implementedStatus: text('implemented_status').notNull(), // 'yes' | 'no' | 'in_progress'
  notImplementedReason: text('not_implemented_reason'),
  resultAchieved: text('result_achieved'),
  difficultyFaced: text('difficulty_faced'),
  additionalGuidanceNeeded: text('additional_guidance_needed'),
  language: text('language').default('en').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const usersRelations = relations(users, ({ many }) => ({
  businessProfiles: many(businessProfiles),
  financialRecords: many(financialRecords),
  aiRecommendations: many(aiRecommendations),
  advisorMessages: many(advisorMessages),
  savedBusinessPlans: many(savedBusinessPlans),
  businessLossRecords: many(businessLossRecords),
  improvementPlans: many(improvementPlans),
  learningProgress: many(learningProgress),
  authSessions: many(authSessions),
  passwordResetTokens: many(passwordResetTokens),
  productQualityAnalyses: many(productQualityAnalyses),
  guidanceFeedback: many(guidanceFeedback),
}));
