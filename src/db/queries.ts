import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  advisorMessages,
  aiRecommendations,
  authSessions,
  businessLossRecords,
  businessProfiles,
  entrepreneurSkills,
  financialRecords,
  governmentSchemes,
  guidanceFeedback,
  improvementPlans,
  learningProgress,
  loanInformation,
  marketInformation,
  passwordResetTokens,
  productQualityAnalyses,
  savedBusinessPlans,
  users,
} from './schema.ts';
import { SEED_LOANS, SEED_MARKET_DATA, SEED_SCHEMES, SEED_SKILLS } from './seedData.ts';
import { runPythonFinancialSummary } from '../services/pythonFinance.ts';

function normalizeFinancialRow(row: typeof financialRecords.$inferSelect) {
  const amountDecimal = String(row.amount);
  return {
    ...row,
    amount: Number(amountDecimal),
    amountDecimal,
  };
}

function sanitizeDbError(context: string, error: unknown): Error {
  console.error(`${context}:`, error);
  return new Error('Database operation failed. Please try again shortly.', { cause: error });
}

let catalogSeededPromise: Promise<void> | null = null;

export async function ensureCatalogSeeded(): Promise<void> {
  if (catalogSeededPromise) return catalogSeededPromise;
  catalogSeededPromise = (async () => {
    try {
      for (const scheme of SEED_SCHEMES) {
        await db
          .insert(governmentSchemes)
          .values(scheme)
          .onConflictDoUpdate({
            target: governmentSchemes.code,
            set: {
              name: scheme.name,
              nameTe: scheme.nameTe,
              authority: scheme.authority,
              scope: scheme.scope,
              benefitSummary: scheme.benefitSummary,
              eligibility: scheme.eligibility,
              documents: scheme.documents,
              applicationSteps: scheme.applicationSteps,
              officialUrl: scheme.officialUrl,
              maxSupportAmount: scheme.maxSupportAmount,
              lastVerified: scheme.lastVerified,
            },
          });
      }

      for (const loan of SEED_LOANS) {
        await db
          .insert(loanInformation)
          .values(loan)
          .onConflictDoUpdate({
            target: loanInformation.code,
            set: {
              name: loan.name,
              nameTe: loan.nameTe,
              lenderType: loan.lenderType,
              typicalAmountRange: loan.typicalAmountRange,
              indicativeInterestRate: loan.indicativeInterestRate,
              tenureRange: loan.tenureRange,
              collateralNote: loan.collateralNote,
              eligibilityGuidance: loan.eligibilityGuidance,
              documents: loan.documents,
              officialReferenceUrl: loan.officialReferenceUrl,
              lastVerified: loan.lastVerified,
            },
          });
      }

      const existingMarket = await db.select({ id: marketInformation.id }).from(marketInformation).limit(1);
      if (existingMarket.length === 0) {
        await db.insert(marketInformation).values(SEED_MARKET_DATA);
      }

      for (const skill of SEED_SKILLS) {
        await db
          .insert(entrepreneurSkills)
          .values(skill)
          .onConflictDoUpdate({
            target: entrepreneurSkills.skillKey,
            set: {
              title: skill.title,
              titleTe: skill.titleTe,
              description: skill.description,
              dailyChallenge: skill.dailyChallenge,
              scenarioPrompt: skill.scenarioPrompt,
              quizQuestion: skill.quizQuestion,
              quizOptions: skill.quizOptions,
              constructiveTakeaway: skill.constructiveTakeaway,
            },
          });
      }
    } catch (error) {
      catalogSeededPromise = null;
      throw sanitizeDbError('Failed to seed reference catalog', error);
    }
  })();
  return catalogSeededPromise;
}

export async function getUserById(userId: number) {
  try {
    const rows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw sanitizeDbError('Get user by id failed', error);
  }
}

export async function getUserByEmail(email: string) {
  try {
    const normalized = email.trim().toLowerCase();
    const rows = await db
      .select()
      .from(users)
      .where(sql`LOWER(${users.email}) = ${normalized}`)
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw sanitizeDbError('Get user by email failed', error);
  }
}

export async function getUserByUid(uid: string) {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw sanitizeDbError('Get user by uid failed', error);
  }
}

export async function createEmailUser(params: {
  uid: string;
  email: string;
  displayName: string;
  passwordHash: string;
}) {
  try {
    const normalizedEmail = params.email.trim().toLowerCase();
    const [created] = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: normalizedEmail,
        displayName: params.displayName.trim(),
        passwordHash: params.passwordHash,
        authProvider: 'email',
        passwordUpdatedAt: new Date(),
      })
      .returning();
    return created;
  } catch (error) {
    throw sanitizeDbError('Create email user failed', error);
  }
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string,
  options?: { emailVerified?: boolean; authProvider?: 'google' | 'email' },
): Promise<{ user: typeof users.$inferSelect; isNewUser: boolean }> {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const existingByUid = await getUserByUid(uid);
    if (existingByUid) {
      const updates: Partial<typeof users.$inferInsert> = {};
      if (normalizedEmail && existingByUid.email !== normalizedEmail) {
        updates.email = normalizedEmail;
      }
      if (displayName && !existingByUid.displayName) {
        updates.displayName = displayName;
      }
      if (Object.keys(updates).length > 0) {
        const [updated] = await db
          .update(users)
          .set(updates)
          .where(eq(users.id, existingByUid.id))
          .returning();
        return { user: updated, isNewUser: false };
      }
      return { user: existingByUid, isNewUser: false };
    }

    // Safely link a verified Google login to an existing email/password account with the same email
    if (normalizedEmail) {
      const existingByEmail = await getUserByEmail(normalizedEmail);
      if (existingByEmail) {
        if (options?.authProvider === 'google' && options.emailVerified) {
          const nextProvider = existingByEmail.passwordHash ? 'both' : 'google';
          const [linked] = await db
            .update(users)
            .set({
              uid,
              authProvider: nextProvider,
              ...(displayName && !existingByEmail.displayName ? { displayName } : {}),
            })
            .where(eq(users.id, existingByEmail.id))
            .returning();
          return { user: linked, isNewUser: false };
        }
        throw new Error('ACCOUNT_EMAIL_CONFLICT');
      }
    }

    const [created] = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        displayName: displayName || normalizedEmail.split('@')[0] || 'Entrepreneur',
        authProvider: options?.authProvider ?? 'google',
      })
      .returning();
    return { user: created, isNewUser: true };
  } catch (error) {
    if (error instanceof Error && error.message === 'ACCOUNT_EMAIL_CONFLICT') {
      throw error;
    }
    throw sanitizeDbError('User upsert failed', error);
  }
}

export async function createAuthSession(userId: number, tokenHash: string, expiresAt: Date) {
  try {
    const [row] = await db
      .insert(authSessions)
      .values({ userId, tokenHash, expiresAt })
      .returning();
    return row;
  } catch (error) {
    throw sanitizeDbError('Create auth session failed', error);
  }
}

export async function findValidAuthSession(tokenHash: string) {
  try {
    const now = new Date();
    const rows = await db
      .select()
      .from(authSessions)
      .where(
        and(
          eq(authSessions.tokenHash, tokenHash),
          isNull(authSessions.revokedAt),
          gt(authSessions.expiresAt, now),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw sanitizeDbError('Find auth session failed', error);
  }
}

export async function revokeAuthSessionByHash(tokenHash: string) {
  try {
    await db
      .update(authSessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(authSessions.tokenHash, tokenHash), isNull(authSessions.revokedAt)));
  } catch (error) {
    throw sanitizeDbError('Revoke auth session failed', error);
  }
}

export async function revokeAllUserSessions(userId: number) {
  try {
    await db
      .update(authSessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt)));
  } catch (error) {
    throw sanitizeDbError('Revoke user sessions failed', error);
  }
}

export async function createPasswordResetToken(userId: number, tokenHash: string, expiresAt: Date) {
  try {
    const [row] = await db
      .insert(passwordResetTokens)
      .values({ userId, tokenHash, expiresAt })
      .returning();
    return row;
  } catch (error) {
    throw sanitizeDbError('Create password reset token failed', error);
  }
}

export async function consumePasswordResetToken(tokenHash: string, newPasswordHash: string) {
  try {
    const now = new Date();
    const rows = await db
      .select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, now),
        ),
      )
      .limit(1);

    const record = rows[0];
    if (!record) return null;

    const existingUser = await getUserById(record.userId);
    if (!existingUser) return null;

    const [claimed] = await db
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(and(eq(passwordResetTokens.id, record.id), isNull(passwordResetTokens.usedAt)))
      .returning();
    if (!claimed) return null;

    const nextProvider =
      existingUser.authProvider === 'google' ? 'both' : existingUser.authProvider;

    const [updatedUser] = await db
      .update(users)
      .set({
        passwordHash: newPasswordHash,
        authProvider: nextProvider,
        passwordUpdatedAt: now,
      })
      .where(eq(users.id, existingUser.id))
      .returning();

    await revokeAllUserSessions(existingUser.id);
    return updatedUser;
  } catch (error) {
    throw sanitizeDbError('Consume password reset token failed', error);
  }
}

export async function updateUserSettings(
  userId: number,
  data: { preferredLanguage?: string; voiceConsentGranted?: boolean; displayName?: string },
) {
  try {
    const updated = await db
      .update(users)
      .set(data)
      .where(eq(users.id, userId))
      .returning();
    return updated[0];
  } catch (error) {
    throw sanitizeDbError('Update user settings failed', error);
  }
}

export async function getBusinessProfileByUserId(userId: number) {
  try {
    const rows = await db
      .select()
      .from(businessProfiles)
      .where(eq(businessProfiles.userId, userId))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw sanitizeDbError('Get business profile failed', error);
  }
}

export async function upsertBusinessProfile(
  userId: number,
  input: {
    entrepreneurName: string;
    village: string;
    district: string;
    state: string;
    businessName: string;
    category: string;
    businessStage?: 'start' | 'running' | 'loss' | null;
    experienceYears: number;
    startingBudget: number;
    employeeCount: number;
    monthlyTargetRevenue: number;
    monthlySavingsGoal: number;
    expectedWorkingDays?: number;
    goals: string;
    isDemo?: boolean;
  },
) {
  try {
    const existing = await getBusinessProfileByUserId(userId);
    if (existing) {
      const [updated] = await db
        .update(businessProfiles)
        .set({
          ...input,
          isDemo: input.isDemo ?? false,
          updatedAt: new Date(),
        })
        .where(eq(businessProfiles.id, existing.id))
        .returning();
      return updated;
    }
    const [created] = await db
      .insert(businessProfiles)
      .values({
        userId,
        ...input,
        isDemo: input.isDemo ?? false,
      })
      .returning();
    return created;
  } catch (error) {
    throw sanitizeDbError('Upsert business profile failed', error);
  }
}

export async function updateBusinessWorkingDays(userId: number, expectedWorkingDays: number) {
  try {
    const existing = await getBusinessProfileByUserId(userId);
    if (!existing) return null;
    const [updated] = await db
      .update(businessProfiles)
      .set({ expectedWorkingDays, updatedAt: new Date() })
      .where(eq(businessProfiles.id, existing.id))
      .returning();
    return updated;
  } catch (error) {
    throw sanitizeDbError('Update expected working days failed', error);
  }
}

export async function getFinancialRecordsForUser(userId: number) {
  try {
    const rows = await db
      .select()
      .from(financialRecords)
      .where(eq(financialRecords.userId, userId))
      .orderBy(desc(financialRecords.recordDate), desc(financialRecords.id));
    return rows.map(normalizeFinancialRow);
  } catch (error) {
    throw sanitizeDbError('Get financial records failed', error);
  }
}

export async function getFinancialRecordById(userId: number, recordId: number) {
  try {
    const rows = await db
      .select()
      .from(financialRecords)
      .where(and(eq(financialRecords.id, recordId), eq(financialRecords.userId, userId)))
      .limit(1);
    return rows[0] ? normalizeFinancialRow(rows[0]) : null;
  } catch (error) {
    throw sanitizeDbError('Get financial record failed', error);
  }
}

export async function createFinancialRecord(
  userId: number,
  data: {
    businessId: number | null;
    recordType: 'income' | 'expense' | 'savings';
    category: string;
    amount: string | number;
    description: string;
    recordDate: string;
  },
) {
  try {
    const [row] = await db
      .insert(financialRecords)
      .values({
        userId,
        businessId: data.businessId,
        recordType: data.recordType,
        category: data.category,
        amount: String(data.amount),
        description: data.description,
        recordDate: data.recordDate,
      })
      .returning();
    return normalizeFinancialRow(row);
  } catch (error) {
    throw sanitizeDbError('Create financial record failed', error);
  }
}

export async function updateFinancialRecord(
  userId: number,
  recordId: number,
  data: {
    recordType: 'income' | 'expense' | 'savings';
    category: string;
    amount: string | number;
    description: string;
    recordDate: string;
  },
) {
  try {
    const [row] = await db
      .update(financialRecords)
      .set({
        recordType: data.recordType,
        category: data.category,
        amount: String(data.amount),
        description: data.description,
        recordDate: data.recordDate,
      })
      .where(and(eq(financialRecords.id, recordId), eq(financialRecords.userId, userId)))
      .returning();
    return row ? normalizeFinancialRow(row) : null;
  } catch (error) {
    throw sanitizeDbError('Update financial record failed', error);
  }
}

export async function deleteFinancialRecord(userId: number, recordId: number) {
  try {
    const deleted = await db
      .delete(financialRecords)
      .where(and(eq(financialRecords.id, recordId), eq(financialRecords.userId, userId)))
      .returning();
    return deleted[0] ? normalizeFinancialRow(deleted[0]) : null;
  } catch (error) {
    throw sanitizeDbError('Delete financial record failed', error);
  }
}

export async function computeFinancialSummary(
  records: Array<{
    id?: number;
    recordType: string;
    category: string;
    amount: number | string;
    amountDecimal?: string;
    description?: string;
    recordDate: string;
  }>,
  options?: {
    expectedWorkingDays?: number;
    targetMonth?: string | null;
    rejectDuplicates?: boolean;
  },
) {
  return runPythonFinancialSummary(
    records.map((r) => ({
      id: r.id,
      recordType: r.recordType,
      category: r.category,
      amount: r.amountDecimal ?? String(r.amount),
      description: r.description ?? '',
      recordDate: r.recordDate,
    })),
    options,
  );
}

export async function loadDemoWorkspaceForUser(userId: number) {
  try {
    const profile = await upsertBusinessProfile(userId, {
      entrepreneurName: 'Lakshmi Narayana Devi',
      village: 'Mangalagiri',
      district: 'Guntur',
      state: 'Andhra Pradesh',
      businessName: 'Sri Lakshmi Tailoring & Handloom Studio',
      category: 'Tailoring & Apparel',
      experienceYears: 4,
      startingBudget: 45000,
      employeeCount: 2,
      monthlyTargetRevenue: 45000,
      monthlySavingsGoal: 6000,
      goals:
        'Stabilize off-season revenue, reduce fabric scrap and electricity waste, and qualify for a PM Vishwakarma or MUDRA Kishore machine upgrade.',
      isDemo: true,
    });

    await db.delete(financialRecords).where(eq(financialRecords.userId, userId));
    await db.delete(improvementPlans).where(eq(improvementPlans.userId, userId));

    const demoEntries: Array<{
      recordType: 'income' | 'expense' | 'savings';
      category: string;
      amount: number;
      description: string;
      recordDate: string;
    }> = [
      { recordType: 'income', category: 'Custom Stitching', amount: 18500, description: 'Festive blouse & saree fall orders (Demo)', recordDate: '2026-10-08' },
      { recordType: 'income', category: 'School Uniforms', amount: 16200, description: 'Local primary school uniform batch (Demo)', recordDate: '2026-10-20' },
      { recordType: 'expense', category: 'Raw Material', amount: 11800, description: 'Cotton lining, threads & zippers wholesale (Demo)', recordDate: '2026-10-05' },
      { recordType: 'expense', category: 'Wages', amount: 9500, description: 'Assistant tailor monthly wages (Demo)', recordDate: '2026-10-28' },
      { recordType: 'expense', category: 'Rent & Electricity', amount: 5200, description: 'Shop rent + power bill (Demo)', recordDate: '2026-10-29' },
      { recordType: 'savings', category: 'Emergency Reserve', amount: 3500, description: 'SHG savings deposit (Demo)', recordDate: '2026-10-30' },

      { recordType: 'income', category: 'Custom Stitching', amount: 14200, description: 'Daily alterations & casual wear (Demo)', recordDate: '2026-11-12' },
      { recordType: 'income', category: 'Ready-made Kids Wear', amount: 8900, description: 'Cotton frocks & shirts batch (Demo)', recordDate: '2026-11-22' },
      { recordType: 'expense', category: 'Raw Material', amount: 12400, description: 'Overstocked printed cotton rolls (Demo)', recordDate: '2026-11-04' },
      { recordType: 'expense', category: 'Wages', amount: 9500, description: 'Assistant tailor wages (Demo)', recordDate: '2026-11-28' },
      { recordType: 'expense', category: 'Rent & Electricity', amount: 5800, description: 'Shop rent + motor repair (Demo)', recordDate: '2026-11-25' },
      { recordType: 'expense', category: 'Transport & Misc', amount: 2400, description: 'Frequent small town trips for accessories (Demo)', recordDate: '2026-11-18' },

      { recordType: 'income', category: 'Custom Stitching', amount: 11400, description: 'December week 1–2 stitching orders (Demo)', recordDate: '2026-12-09' },
      { recordType: 'income', category: 'Alterations', amount: 4600, description: 'Winter shawl & uniform repairs (Demo)', recordDate: '2026-12-14' },
      { recordType: 'expense', category: 'Raw Material', amount: 7200, description: 'Lining & thread restock (Demo)', recordDate: '2026-12-03' },
      { recordType: 'expense', category: 'Wages', amount: 9500, description: 'Assistant tailor advance & wage (Demo)', recordDate: '2026-12-15' },
      { recordType: 'expense', category: 'Rent & Electricity', amount: 4900, description: 'December shop rent & utilities (Demo)', recordDate: '2026-12-16' },
      { recordType: 'savings', category: 'Equipment Reserve', amount: 2000, description: 'Overlock machine fund (Demo)', recordDate: '2026-12-17' },
    ];

    await db.insert(financialRecords).values(
      demoEntries.map((entry) => ({
        userId,
        businessId: profile.id,
        ...entry,
        amount: entry.amount.toFixed(2),
      })),
    );

    await db.insert(improvementPlans).values([
      {
        userId,
        title: 'Consolidate Vijayawada/Guntur wholesale trips',
        dayRange: 'Days 1-7',
        actionItem: 'Batch thread, lining, and button purchases into one bi-weekly trip to cut ₹1,200/month in transport.',
        expectedImpact: 'Reduces miscellaneous transport & urgent retail markup costs.',
        status: 'in_progress',
      },
      {
        userId,
        title: 'Audit slow-moving cotton rolls & create combo offers',
        dayRange: 'Days 8-14',
        actionItem: 'Convert leftover fabric rolls into ₹250–₹350 kids summer wear bundles for neighborhood families.',
        expectedImpact: 'Unlocks cash tied up in slow-moving inventory.',
        status: 'pending',
      },
      {
        userId,
        title: 'Pitch 2 local private schools for summer uniform repairs',
        dayRange: 'Days 15-21',
        actionItem: 'Visit nearby schools in Mangalagiri mandal with sample stitch quality and bulk discount sheet.',
        expectedImpact: 'Builds predictable off-season order pipeline.',
        status: 'pending',
      },
    ]);

    return { profile, count: demoEntries.length };
  } catch (error) {
    throw sanitizeDbError('Load demo workspace failed', error);
  }
}

export async function clearUserFinancialData(userId: number) {
  try {
    await db.delete(financialRecords).where(eq(financialRecords.userId, userId));
    await db.delete(improvementPlans).where(eq(improvementPlans.userId, userId));
    await db.delete(businessLossRecords).where(eq(businessLossRecords.userId, userId));
    const profile = await getBusinessProfileByUserId(userId);
    if (profile) {
      await db
        .update(businessProfiles)
        .set({ isDemo: false, updatedAt: new Date() })
        .where(eq(businessProfiles.id, profile.id));
    }
  } catch (error) {
    throw sanitizeDbError('Clear user data failed', error);
  }
}

export async function saveAiRecommendationRecord(
  userId: number,
  data: {
    moduleType: string;
    language: string;
    prompt: string;
    summary: string;
    responseJson: string;
    businessProfileId?: number | null;
    businessNameSnapshot?: string | null;
  },
) {
  try {
    const [row] = await db
      .insert(aiRecommendations)
      .values({
        userId,
        moduleType: data.moduleType,
        language: data.language,
        prompt: data.prompt,
        summary: data.summary,
        responseJson: data.responseJson,
        businessProfileId: data.businessProfileId ?? null,
        businessNameSnapshot: data.businessNameSnapshot ?? null,
      })
      .returning();
    return row;
  } catch (error) {
    throw sanitizeDbError('Save AI recommendation failed', error);
  }
}

export async function getAiRecommendationsForUser(userId: number) {
  try {
    return await db
      .select()
      .from(aiRecommendations)
      .where(eq(aiRecommendations.userId, userId))
      .orderBy(desc(aiRecommendations.createdAt))
      .limit(30);
  } catch (error) {
    throw sanitizeDbError('Get AI recommendations failed', error);
  }
}

export async function saveLossAnalysisAndPlans(
  userId: number,
  lossData: {
    periodLabel: string;
    totalIncome: number;
    totalExpenses: number;
    netProfitOrLoss: number;
    identifiedDrivers: string[];
    expenseReductionIdeas: string[];
    demandBoostIdeas: string[];
    pricingSupplierReview: string;
  },
  plans: Array<{
    title: string;
    dayRange: string;
    actionItem: string;
    expectedImpact: string;
  }>,
) {
  try {
    const [record] = await db
      .insert(businessLossRecords)
      .values({
        userId,
        periodLabel: lossData.periodLabel,
        totalIncome: lossData.totalIncome,
        totalExpenses: lossData.totalExpenses,
        netProfitOrLoss: lossData.netProfitOrLoss,
        identifiedDrivers: JSON.stringify(lossData.identifiedDrivers),
        expenseReductionIdeas: JSON.stringify(lossData.expenseReductionIdeas),
        demandBoostIdeas: JSON.stringify(lossData.demandBoostIdeas),
        pricingSupplierReview: lossData.pricingSupplierReview,
      })
      .returning();

    if (plans.length > 0) {
      await db.insert(improvementPlans).values(
        plans.map((p) => ({
          userId,
          title: p.title,
          dayRange: p.dayRange,
          actionItem: p.actionItem,
          expectedImpact: p.expectedImpact,
          status: 'pending',
        })),
      );
    }

    return record;
  } catch (error) {
    throw sanitizeDbError('Save loss analysis failed', error);
  }
}

export async function getLossRecordsForUser(userId: number) {
  try {
    return await db
      .select()
      .from(businessLossRecords)
      .where(eq(businessLossRecords.userId, userId))
      .orderBy(desc(businessLossRecords.createdAt))
      .limit(10);
  } catch (error) {
    throw sanitizeDbError('Get loss records failed', error);
  }
}

export async function getImprovementPlansForUser(userId: number) {
  try {
    return await db
      .select()
      .from(improvementPlans)
      .where(eq(improvementPlans.userId, userId))
      .orderBy(desc(improvementPlans.id));
  } catch (error) {
    throw sanitizeDbError('Get improvement plans failed', error);
  }
}

export async function updateImprovementPlanStatus(
  userId: number,
  planId: number,
  status: 'pending' | 'in_progress' | 'completed',
) {
  try {
    const [updated] = await db
      .update(improvementPlans)
      .set({ status })
      .where(and(eq(improvementPlans.id, planId), eq(improvementPlans.userId, userId)))
      .returning();
    return updated ?? null;
  } catch (error) {
    throw sanitizeDbError('Update improvement plan failed', error);
  }
}

export async function getAllSchemes() {
  await ensureCatalogSeeded();
  try {
    return await db.select().from(governmentSchemes);
  } catch (error) {
    throw sanitizeDbError('Get schemes failed', error);
  }
}

export async function getAllLoans() {
  await ensureCatalogSeeded();
  try {
    return await db.select().from(loanInformation);
  } catch (error) {
    throw sanitizeDbError('Get loans failed', error);
  }
}

export async function getMarketReferences() {
  await ensureCatalogSeeded();
  try {
    return await db.select().from(marketInformation);
  } catch (error) {
    throw sanitizeDbError('Get market references failed', error);
  }
}

export async function getAllSkillsWithUserProgress(userId: number) {
  await ensureCatalogSeeded();
  try {
    const skills = await db.select().from(entrepreneurSkills);
    const progress = await db
      .select()
      .from(learningProgress)
      .where(eq(learningProgress.userId, userId));
    const progressMap = new Map(progress.map((p) => [p.skillKey, p]));
    return skills.map((s) => ({
      ...s,
      quizOptions: JSON.parse(s.quizOptions) as string[],
      userProgress: progressMap.get(s.skillKey) ?? {
        skillKey: s.skillKey,
        completedChallenges: 0,
        quizScore: 0,
        notes: '',
      },
    }));
  } catch (error) {
    throw sanitizeDbError('Get skills failed', error);
  }
}

export async function saveUserLearningProgress(
  userId: number,
  skillKey: string,
  completedChallengesDelta: number,
  quizScore: number,
  notes: string,
) {
  try {
    const existing = await db
      .select()
      .from(learningProgress)
      .where(and(eq(learningProgress.userId, userId), eq(learningProgress.skillKey, skillKey)))
      .limit(1);

    if (existing[0]) {
      const [updated] = await db
        .update(learningProgress)
        .set({
          completedChallenges: existing[0].completedChallenges + completedChallengesDelta,
          quizScore: Math.max(existing[0].quizScore, quizScore),
          notes: notes || existing[0].notes,
          updatedAt: new Date(),
        })
        .where(eq(learningProgress.id, existing[0].id))
        .returning();
      return updated;
    }

    const [created] = await db
      .insert(learningProgress)
      .values({
        userId,
        skillKey,
        completedChallenges: Math.max(0, completedChallengesDelta),
        quizScore,
        notes,
      })
      .returning();
    return created;
  } catch (error) {
    throw sanitizeDbError('Save learning progress failed', error);
  }
}

export async function updateUserBusinessStage(
  userId: number,
  stage: 'start' | 'running' | 'loss',
) {
  try {
    const existing = await getBusinessProfileByUserId(userId);
    if (existing) {
      const [updated] = await db
        .update(businessProfiles)
        .set({ businessStage: stage, updatedAt: new Date() })
        .where(eq(businessProfiles.id, existing.id))
        .returning();
      return updated;
    }
    // Create a minimal placeholder profile only when user selects a stage before filling full profile
    const user = await getUserById(userId);
    const [created] = await db
      .insert(businessProfiles)
      .values({
        userId,
        entrepreneurName: user?.displayName || '',
        village: '',
        district: 'Guntur',
        state: 'Andhra Pradesh',
        businessName: '',
        category: 'Tailoring & Apparel',
        businessStage: stage,
        experienceYears: 0,
        startingBudget: 0,
        employeeCount: 1,
        monthlyTargetRevenue: 0,
        monthlySavingsGoal: 0,
        goals: '',
        isDemo: false,
      })
      .returning();
    return created;
  } catch (error) {
    throw sanitizeDbError('Update business stage failed', error);
  }
}

export async function getSavedBusinessPlansForUser(userId: number) {
  try {
    return await db
      .select()
      .from(savedBusinessPlans)
      .where(eq(savedBusinessPlans.userId, userId))
      .orderBy(desc(savedBusinessPlans.createdAt));
  } catch (error) {
    throw sanitizeDbError('Get saved business plans failed', error);
  }
}

export async function createSavedBusinessPlan(
  userId: number,
  data: {
    businessProfileId: number | null;
    stage: string;
    title: string;
    businessType: string;
    location: string;
    investmentInr: number;
    summary: string;
    contentJson: string;
  },
) {
  try {
    const [row] = await db
      .insert(savedBusinessPlans)
      .values({
        userId,
        businessProfileId: data.businessProfileId,
        stage: data.stage || 'start',
        title: data.title.trim().slice(0, 180),
        businessType: data.businessType.trim().slice(0, 120),
        location: data.location.trim().slice(0, 120),
        investmentInr: Math.max(0, Math.round(Number(data.investmentInr) || 0)),
        summary: data.summary.trim().slice(0, 600),
        contentJson: data.contentJson,
      })
      .returning();
    return row;
  } catch (error) {
    throw sanitizeDbError('Create saved business plan failed', error);
  }
}

export async function deleteSavedBusinessPlan(userId: number, planId: number) {
  try {
    const deleted = await db
      .delete(savedBusinessPlans)
      .where(and(eq(savedBusinessPlans.id, planId), eq(savedBusinessPlans.userId, userId)))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    throw sanitizeDbError('Delete saved business plan failed', error);
  }
}

export async function saveAdvisorMessage(
  userId: number,
  data: {
    threadId: string;
    role: 'user' | 'assistant';
    language: string;
    content: string;
    sourcesJson?: string | null;
    stage?: string | null;
  },
) {
  try {
    const [row] = await db
      .insert(advisorMessages)
      .values({
        userId,
        threadId: data.threadId.trim().slice(0, 100),
        role: data.role,
        language: data.language,
        content: data.content,
        sourcesJson: data.sourcesJson ?? null,
        stage: data.stage ?? null,
      })
      .returning();
    return row;
  } catch (error) {
    throw sanitizeDbError('Save advisor message failed', error);
  }
}

export async function getAdvisorMessagesForThread(userId: number, threadId: string) {
  try {
    return await db
      .select()
      .from(advisorMessages)
      .where(and(eq(advisorMessages.userId, userId), eq(advisorMessages.threadId, threadId)))
      .orderBy(advisorMessages.id);
  } catch (error) {
    throw sanitizeDbError('Get advisor messages failed', error);
  }
}

export async function getRecentAdvisorThreads(userId: number) {
  try {
    const rows = await db
      .select()
      .from(advisorMessages)
      .where(eq(advisorMessages.userId, userId))
      .orderBy(desc(advisorMessages.id))
      .limit(100);
    const map = new Map<string, { threadId: string; title: string; language: string; updatedAt: string; messageCount: number }>();
    for (const r of rows) {
      const existing = map.get(r.threadId);
      if (!existing) {
        map.set(r.threadId, {
          threadId: r.threadId,
          title: r.role === 'user' ? r.content.slice(0, 90) : 'Advisory Session',
          language: r.language,
          updatedAt: r.createdAt ? r.createdAt.toISOString() : new Date().toISOString(),
          messageCount: 1,
        });
      } else {
        existing.messageCount += 1;
        if (r.role === 'user') {
          existing.title = r.content.slice(0, 90);
        }
      }
    }
    return Array.from(map.values()).slice(0, 15);
  } catch (error) {
    throw sanitizeDbError('Get advisor threads failed', error);
  }
}

export async function getProductQualityAnalysesForUser(userId: number) {
  try {
    return await db
      .select()
      .from(productQualityAnalyses)
      .where(eq(productQualityAnalyses.userId, userId))
      .orderBy(desc(productQualityAnalyses.analysisMonth), desc(productQualityAnalyses.createdAt));
  } catch (error) {
    throw sanitizeDbError('Get product quality analyses failed', error);
  }
}

export async function createProductQualityAnalysis(
  userId: number,
  data: {
    productName: string;
    businessCategory: string;
    analysisMonth: string;
    stitchingQuality: string;
    fittingQuality: string;
    clothQuality: string;
    finishingQuality: string;
    customerFeedback: string;
    imageAnalyzed: boolean;
    imageFileName: string | null;
    unitsSold: number;
    unitsUnsold: number;
    sellingPriceInr: number;
    materialCostPerUnitInr: number;
    labourCostPerUnitInr: number;
    otherExpensesInr: number;
    totalRevenueInr: number;
    totalExpensesInr: number;
    unsoldInventoryValueInr: number;
    netProfitOrLossInr: number;
    profitMarginPct: string;
    qualityScore: number;
    qualityRating: string;
    language: string;
    analysisJson: string;
  },
) {
  try {
    const [row] = await db
      .insert(productQualityAnalyses)
      .values({
        userId,
        ...data,
      })
      .returning();
    return row;
  } catch (error) {
    throw sanitizeDbError('Create product quality analysis failed', error);
  }
}

export async function deleteProductQualityAnalysis(userId: number, id: number) {
  try {
    const deleted = await db
      .delete(productQualityAnalyses)
      .where(and(eq(productQualityAnalyses.id, id), eq(productQualityAnalyses.userId, userId)))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    throw sanitizeDbError('Delete product quality analysis failed', error);
  }
}

export async function getGuidanceFeedbackForUser(userId: number) {
  try {
    return await db
      .select()
      .from(guidanceFeedback)
      .where(eq(guidanceFeedback.userId, userId))
      .orderBy(desc(guidanceFeedback.createdAt), desc(guidanceFeedback.id));
  } catch (error) {
    throw sanitizeDbError('Get guidance feedback failed', error);
  }
}

export async function getAiRecommendationByIdForUser(userId: number, recommendationId: number) {
  try {
    const rows = await db
      .select()
      .from(aiRecommendations)
      .where(and(eq(aiRecommendations.id, recommendationId), eq(aiRecommendations.userId, userId)))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw sanitizeDbError('Get recommendation by id failed', error);
  }
}

export async function createGuidanceFeedback(
  userId: number,
  data: {
    recommendationId: number | null;
    moduleType: string;
    guidanceSummary: string;
    wasHelpful: 'yes' | 'no' | 'partially';
    implementedStatus: 'yes' | 'no' | 'in_progress';
    notImplementedReason: string | null;
    resultAchieved: string | null;
    difficultyFaced: string | null;
    additionalGuidanceNeeded: string | null;
    language: 'en' | 'te';
  },
) {
  try {
    const [row] = await db
      .insert(guidanceFeedback)
      .values({
        userId,
        ...data,
      })
      .returning();
    return row;
  } catch (error) {
    throw sanitizeDbError('Create guidance feedback failed', error);
  }
}

export async function updateGuidanceFeedback(
  userId: number,
  id: number,
  data: {
    wasHelpful?: 'yes' | 'no' | 'partially';
    implementedStatus?: 'yes' | 'no' | 'in_progress';
    notImplementedReason?: string | null;
    resultAchieved?: string | null;
    difficultyFaced?: string | null;
    additionalGuidanceNeeded?: string | null;
  },
) {
  try {
    const [row] = await db
      .update(guidanceFeedback)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(and(eq(guidanceFeedback.id, id), eq(guidanceFeedback.userId, userId)))
      .returning();
    return row ?? null;
  } catch (error) {
    throw sanitizeDbError('Update guidance feedback failed', error);
  }
}

export async function deleteGuidanceFeedback(userId: number, id: number) {
  try {
    const deleted = await db
      .delete(guidanceFeedback)
      .where(and(eq(guidanceFeedback.id, id), eq(guidanceFeedback.userId, userId)))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    throw sanitizeDbError('Delete guidance feedback failed', error);
  }
}

export function computeGuidanceFeedbackStats(
  rows: Array<{
    wasHelpful: string;
    implementedStatus: string;
    createdAt: Date | string | null;
  }>,
) {
  const helpfulCounts = { yes: 0, partially: 0, no: 0 };
  const implementationCounts = { yes: 0, in_progress: 0, no: 0 };
  const timelineMap = new Map<
    string,
    { month: string; total: number; implemented: number; inProgress: number; notImplemented: number; helpful: number }
  >();

  for (const r of rows) {
    if (r.wasHelpful === 'yes') helpfulCounts.yes += 1;
    else if (r.wasHelpful === 'partially') helpfulCounts.partially += 1;
    else if (r.wasHelpful === 'no') helpfulCounts.no += 1;

    if (r.implementedStatus === 'yes') implementationCounts.yes += 1;
    else if (r.implementedStatus === 'in_progress') implementationCounts.in_progress += 1;
    else if (r.implementedStatus === 'no') implementationCounts.no += 1;

    const dt = r.createdAt ? new Date(r.createdAt) : new Date();
    const monthKey = Number.isNaN(dt.getTime()) ? 'Unknown' : dt.toISOString().slice(0, 7);
    if (!timelineMap.has(monthKey)) {
      timelineMap.set(monthKey, {
        month: monthKey,
        total: 0,
        implemented: 0,
        inProgress: 0,
        notImplemented: 0,
        helpful: 0,
      });
    }
    const bucket = timelineMap.get(monthKey)!;
    bucket.total += 1;
    if (r.implementedStatus === 'yes') bucket.implemented += 1;
    else if (r.implementedStatus === 'in_progress') bucket.inProgress += 1;
    else bucket.notImplemented += 1;
    if (r.wasHelpful === 'yes') bucket.helpful += 1;
  }

  return {
    total: rows.length,
    helpfulCounts,
    implementationCounts,
    timeline: Array.from(timelineMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
  };
}

export async function getRecentFeedbackContext(userId: number, limit = 8) {
  try {
    const rows = await db
      .select()
      .from(guidanceFeedback)
      .where(eq(guidanceFeedback.userId, userId))
      .orderBy(desc(guidanceFeedback.createdAt), desc(guidanceFeedback.id))
      .limit(limit);
    return rows.map((r) => ({
      moduleType: r.moduleType,
      guidanceSummary: r.guidanceSummary.slice(0, 160),
      wasHelpful: r.wasHelpful,
      implementedStatus: r.implementedStatus,
      notImplementedReason: r.notImplementedReason || null,
      resultAchieved: r.resultAchieved || null,
      difficultyFaced: r.difficultyFaced || null,
      additionalGuidanceNeeded: r.additionalGuidanceNeeded || null,
      date: r.createdAt ? new Date(r.createdAt).toISOString().slice(0, 10) : null,
    }));
  } catch (error) {
    console.error('getRecentFeedbackContext failed:', error);
    return [];
  }
}


