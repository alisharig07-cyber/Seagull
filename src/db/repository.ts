import crypto from 'crypto';
import { desc, eq, gte, lte, and, asc, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  budgetAllocations,
  budgetContributions,
  eventReviewReports,
  expenses,
  portalSettings,
  regulations,
  squadEvents,
  squadMembers,
  staffLogs,
  users,
} from './schema.ts';
import {
  hashPassword,
  hasCustomEnvSessionSecret,
  setSessionSecret,
} from '../lib/crypto.ts';
import {
  type BudgetAllocationDTO,
  type BudgetCategorySlice,
  type BudgetContributionDTO,
  type DashboardSummaryDTO,
  type EventReviewReportDTO,
  EXPENSE_CATEGORIES,
  type ExpenseDTO,
  type MonthlySummary,
  type ReceiptPreviewDTO,
  type RegulationDTO,
  type SquadEventDTO,
  type SquadMemberDTO,
  type StaffContributionSummaryDTO,
  type StaffLogDTO,
} from '../shared/types.ts';

let sessionSecretLoaded = false;

export async function ensurePersistentSessionSecret(): Promise<void> {
  if (sessionSecretLoaded || hasCustomEnvSessionSecret()) {
    sessionSecretLoaded = true;
    return;
  }
  try {
    const existing = await db
      .select()
      .from(portalSettings)
      .where(eq(portalSettings.key, 'portal_session_secret'));
    if (existing[0]?.value && existing[0].value.length >= 16) {
      setSessionSecret(existing[0].value);
      sessionSecretLoaded = true;
      return;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    await db
      .insert(portalSettings)
      .values({ key: 'portal_session_secret', value: generated })
      .onConflictDoNothing();
    const loaded = await db
      .select()
      .from(portalSettings)
      .where(eq(portalSettings.key, 'portal_session_secret'));
    if (loaded[0]?.value) {
      setSessionSecret(loaded[0].value);
    }
    sessionSecretLoaded = true;
  } catch (error) {
    console.warn('Could not load persistent session secret from DB:', error);
  }
}

function wrapDbError(context: string, error: unknown): never {
  console.error(`Database error (${context}):`, error);
  throw new Error(`Database operation failed (${context}). Please try again.`, {
    cause: error,
  });
}

function getThreeMonthWindow(): {
  startDate: string;
  endDate: string;
  windowLabel: string;
  monthKeys: { key: string; label: string }[];
} {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();

  const monthKeys: { key: string; label: string }[] = [];
  for (let offset = -2; offset <= 0; offset++) {
    const d = new Date(year, month + offset, 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const label = d.toLocaleDateString('en-US', {
      month: 'short',
      year: 'numeric',
    });
    monthKeys.push({ key: `${y}-${m}`, label });
  }

  const startObj = new Date(year, month - 2, 1);
  const endObj = new Date(year, month + 1, 0);

  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;

  return {
    startDate: fmt(startObj),
    endDate: fmt(endObj),
    windowLabel: `${monthKeys[0].label} – ${monthKeys[2].label}`,
    monthKeys,
  };
}

function offsetDateStr(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function monthOffsetDateStr(monthsOffset: number, day: number): string {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() + monthsOffset, day);
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(target.getDate()).padStart(2, '0')}`;
}

export async function getOrCreateFirebaseUser(
  uid: string,
  email: string,
  displayName?: string | null
) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName ?? null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName ?? null,
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    wrapDbError('getOrCreateFirebaseUser', error);
  }
}

export async function hasClaimedCommander(): Promise<boolean> {
  try {
    const [seedRows, allMembers] = await Promise.all([
      db
        .select()
        .from(portalSettings)
        .where(eq(portalSettings.key, 'initial_seed_v1')),
      db.select().from(squadMembers),
    ]);
    if (seedRows.length > 0) {
      return true;
    }
    return allMembers.some(
      (c) => c.passwordHash !== 'UNCLAIMED' || Boolean(c.firebaseUid)
    );
  } catch (error) {
    wrapDbError('hasClaimedCommander', error);
  }
}

export async function getMemberById(id: number) {
  try {
    const rows = await db
      .select()
      .from(squadMembers)
      .where(eq(squadMembers.id, id));
    return rows[0] ?? null;
  } catch (error) {
    wrapDbError('getMemberById', error);
  }
}

export async function getMemberByLoginId(loginId: string) {
  try {
    const rows = await db
      .select()
      .from(squadMembers)
      .where(eq(squadMembers.loginId, loginId.trim().toLowerCase()));
    return rows[0] ?? null;
  } catch (error) {
    wrapDbError('getMemberByLoginId', error);
  }
}

export async function findOrCreateMemberForFirebaseUser(
  uid: string,
  email: string,
  displayName?: string | null
) {
  try {
    const byUid = await db
      .select()
      .from(squadMembers)
      .where(eq(squadMembers.firebaseUid, uid));
    if (byUid[0]) {
      return byUid[0];
    }

    const normalizedEmail = email.trim().toLowerCase();
    const allMembers = await db.select().from(squadMembers);
    const byEmail = allMembers.find(
      (m) => m.email && m.email.trim().toLowerCase() === normalizedEmail
    );
    if (byEmail) {
      const updated = await db
        .update(squadMembers)
        .set({ firebaseUid: uid })
        .where(eq(squadMembers.id, byEmail.id))
        .returning();
      return updated[0];
    }

    const hasBootstrapped = allMembers.some(
      (m) => m.passwordHash !== 'UNCLAIMED' || Boolean(m.firebaseUid)
    );
    const isInitialCommander =
      !hasBootstrapped || normalizedEmail === 'psychohero2@gmail.com';

    const baseLogin = normalizedEmail.split('@')[0].replace(/[^a-z0-9._-]/g, '');
    let candidateLogin = baseLogin || `sg-${uid.slice(0, 6).toLowerCase()}`;
    if (allMembers.some((m) => m.loginId === candidateLogin)) {
      candidateLogin = `${candidateLogin}-${Math.floor(100 + Math.random() * 899)}`;
    }

    const serviceNum = `SG-${String(1001 + allMembers.length).padStart(4, '0')}`;
    const inserted = await db
      .insert(squadMembers)
      .values({
        name: displayName?.trim() || normalizedEmail.split('@')[0],
        rank: isInitialCommander ? 'Commander' : 'Specialist',
        serviceNumber: serviceNum,
        designation: isInitialCommander ? 'Commander' : 'Member',
        loginId: candidateLogin,
        passwordHash: 'UNCLAIMED',
        email: normalizedEmail,
        firebaseUid: uid,
        status: 'Active',
      })
      .returning();

    const member = inserted[0];
    await ensureInitialSeedData(member.id);
    return member;
  } catch (error) {
    wrapDbError('findOrCreateMemberForFirebaseUser', error);
  }
}

export async function claimInitialCommander(input: {
  name: string;
  rank: string;
  serviceNumber: string;
  loginId: string;
  password: string;
  email?: string;
}) {
  try {
    const alreadyClaimed = await hasClaimedCommander();
    if (alreadyClaimed) {
      return null;
    }

    const cleanLogin = input.loginId.trim().toLowerCase();
    const inserted = await db
      .insert(squadMembers)
      .values({
        name: input.name.trim(),
        rank: input.rank.trim(),
        serviceNumber: input.serviceNumber.trim().toUpperCase(),
        designation: 'Commander',
        loginId: cleanLogin,
        passwordHash: hashPassword(input.password),
        email: input.email?.trim().toLowerCase() || null,
        status: 'Active',
      })
      .returning();

    const commander = inserted[0];
    await ensureInitialSeedData(commander.id);
    return commander;
  } catch (error) {
    wrapDbError('claimInitialCommander', error);
  }
}

export async function ensureInitialSeedData(commanderId: number) {
  try {
    const existingSeedFlag = await db
      .select()
      .from(portalSettings)
      .where(eq(portalSettings.key, 'initial_seed_v1'));

    if (existingSeedFlag.length > 0) {
      return;
    }

    await db
      .insert(portalSettings)
      .values({ key: 'initial_seed_v1', value: 'true' })
      .onConflictDoNothing();

    const existingBudgets = await db.select().from(budgetAllocations);
    if (existingBudgets.length === 0) {
      const defaults = [
        {
          category: 'Event',
          threeMonthBudgetCents: 0,
          monthlyBudgetCents: 0,
          allTimeBudgetCents: 0,
        },
        {
          category: 'SORC Budget',
          threeMonthBudgetCents: 0,
          monthlyBudgetCents: 0,
          allTimeBudgetCents: 0,
        },
      ];
      await db.insert(budgetAllocations).values(defaults).onConflictDoNothing();
    }

    const existingMembers = await db.select().from(squadMembers);
    let deputyId = commanderId;
    let budgetOfficerId = commanderId;
    let teamLeaderId = commanderId;
    let coordinatorId = commanderId;
    let memberId = commanderId;

    if (existingMembers.length <= 1) {
      const seedStaff = [
        {
          name: 'Elena Vance',
          rank: 'Lt. Commander',
          serviceNumber: 'SG-2041',
          designation: 'Deputy Commander',
          loginId: 'evance.sg',
          passwordHash: 'UNCLAIMED',
          status: 'Active',
        },
        {
          name: 'Marcus Chen',
          rank: 'Captain',
          serviceNumber: 'SG-3108',
          designation: 'Budget Officer',
          loginId: 'mchen.sg',
          passwordHash: 'UNCLAIMED',
          status: 'Active',
        },
        {
          name: 'Daria Kowalski',
          rank: 'Lieutenant',
          serviceNumber: 'SG-3319',
          designation: 'Team Leader',
          loginId: 'dkowalski.sg',
          passwordHash: 'UNCLAIMED',
          status: 'Active',
        },
        {
          name: 'Tariq Al-Mansoor',
          rank: 'Lieutenant',
          serviceNumber: 'SG-3492',
          designation: 'Event Coordinator',
          loginId: 'talmansoor.sg',
          passwordHash: 'UNCLAIMED',
          status: 'Active',
        },
        {
          name: 'Nora Lindqvist',
          rank: 'Sergeant',
          serviceNumber: 'SG-4085',
          designation: 'Member',
          loginId: 'nlindqvist.sg',
          passwordHash: 'UNCLAIMED',
          status: 'Deployed',
        },
      ];

      const insertedStaff = await db
        .insert(squadMembers)
        .values(seedStaff)
        .onConflictDoNothing()
        .returning();

      for (const s of insertedStaff) {
        if (s.designation === 'Deputy Commander') deputyId = s.id;
        if (s.designation === 'Budget Officer') budgetOfficerId = s.id;
        if (s.designation === 'Team Leader') teamLeaderId = s.id;
        if (s.designation === 'Event Coordinator') coordinatorId = s.id;
        if (s.designation === 'Member') memberId = s.id;
      }
    }

    const existingExpenses = await db.select().from(expenses);
    if (existingExpenses.length === 0) {
      const now = new Date();
      const seedExpenses = [
        {
          memberId: teamLeaderId,
          title: 'Maritime Comms Array Calibration',
          category: 'SORC Budget',
          amountCents: 1120000,
          expenseDate: monthOffsetDateStr(-2, 12),
          description: 'Quarterly calibration & waterproof transceiver replacements.',
          status: 'Approved',
          reviewerId: budgetOfficerId,
          reviewNote: 'Verified against quarterly maintenance schedule.',
          reviewedAt: now,
          isFlagged: false,
        },
        {
          memberId: coordinatorId,
          title: 'Coastal Sector Readiness Briefing',
          category: 'Event',
          amountCents: 465000,
          expenseDate: monthOffsetDateStr(-2, 22),
          description: 'Facility setup, AV telemetry display, and tactical maps.',
          status: 'Approved',
          reviewerId: commanderId,
          reviewNote: 'Approved for Sector Alpha briefing.',
          reviewedAt: now,
          isFlagged: false,
        },
        {
          memberId: deputyId,
          title: 'Offshore Patrol Fuel & Vessel Charter',
          category: 'SORC Budget',
          amountCents: 1480000,
          expenseDate: monthOffsetDateStr(-1, 8),
          description: 'Multi-day marine patrol operational fuel supply.',
          status: 'Approved',
          reviewerId: commanderId,
          reviewNote: 'Standard operational allocation.',
          reviewedAt: now,
          isFlagged: false,
        },
        {
          memberId: teamLeaderId,
          title: 'Night-Ops Navigation & Drone Simulation',
          category: 'SORC Budget',
          amountCents: 685000,
          expenseDate: monthOffsetDateStr(-1, 25),
          description: 'Squadron tactical drill certification fees.',
          status: 'Approved',
          reviewerId: deputyId,
          reviewNote: 'Completed certification roster attached.',
          reviewedAt: now,
          isFlagged: false,
        },
        {
          memberId: coordinatorId,
          title: 'Winter Joint Exercise Hospitality & Catering',
          category: 'Event',
          amountCents: 390000,
          expenseDate: offsetDateStr(-1),
          description: 'Rations and briefing hall reservation for 42 personnel.',
          status: 'Pending',
          isFlagged: false,
        },
        {
          memberId: memberId,
          title: 'Harbor Berth & Tactical Mooring Fees',
          category: 'SORC Budget',
          amountCents: 745000,
          expenseDate: offsetDateStr(0),
          description: 'Monthly berthing fee for rapid-response craft.',
          status: 'Pending',
          isFlagged: false,
        },
      ];

      await db.insert(expenses).values(seedExpenses);
    }

    const existingEvents = await db.select().from(squadEvents);
    if (existingEvents.length === 0) {
      await db.insert(squadEvents).values([
        {
          title: 'Q4 Budget Reconciliation & Command Review',
          eventDate: offsetDateStr(2),
          eventTime: '09:30',
          location: 'SEAGULL Command Briefing Room A',
          coordinatorId: budgetOfficerId,
          estimatedBudgetCents: 120000,
          description: 'Mandatory quarterly audit of 3-month squadron expenditure.',
          priority: 'High',
        },
        {
          title: 'Joint Maritime Search & Rescue Readiness Drill',
          eventDate: offsetDateStr(6),
          eventTime: '06:00',
          location: 'North Pier Sector 4',
          coordinatorId: coordinatorId,
          estimatedBudgetCents: 480000,
          description: 'Full-squad deployment exercise with live drone telemetry.',
          priority: 'Critical',
        },
        {
          title: 'Equipment Inventory & Telemetry Upgrade',
          eventDate: offsetDateStr(12),
          eventTime: '14:00',
          location: 'Hangar Bay 2',
          coordinatorId: teamLeaderId,
          estimatedBudgetCents: 320000,
          description: 'Firmware upgrades and serial number audit across all units.',
          priority: 'Standard',
        },
        {
          title: 'Annual Command Leadership & Logistics Summit',
          eventDate: offsetDateStr(21),
          eventTime: '10:00',
          location: 'Harbor Operations Center',
          coordinatorId: deputyId,
          estimatedBudgetCents: 650000,
          description: 'Cross-team planning session for next quarter allocations.',
          priority: 'High',
        },
      ]);
    }
  } catch (error) {
    wrapDbError('ensureInitialSeedData', error);
  }
}

export async function getAllMembers(search?: string): Promise<SquadMemberDTO[]> {
  try {
    const members = await db
      .select()
      .from(squadMembers)
      .orderBy(asc(squadMembers.id));
    const allExpenses = await db.select().from(expenses);

    const searchLower = search?.trim().toLowerCase() ?? '';
    const filtered = searchLower
      ? members.filter(
          (m) =>
            m.name.toLowerCase().includes(searchLower) ||
            m.rank.toLowerCase().includes(searchLower) ||
            m.serviceNumber.toLowerCase().includes(searchLower) ||
            m.designation.toLowerCase().includes(searchLower)
        )
      : members;

    return filtered.map((m) => {
      const memberExpenses = allExpenses.filter((e) => e.memberId === m.id);
      const totalApprovedCents = memberExpenses
        .filter((e) => e.status === 'Approved')
        .reduce((acc, e) => acc + e.amountCents, 0);
      const pendingCount = memberExpenses.filter(
        (e) => e.status === 'Pending'
      ).length;

      return {
        id: m.id,
        name: m.name,
        rank: m.rank,
        serviceNumber: m.serviceNumber,
        designation: m.designation,
        loginId: m.loginId,
        email: m.email,
        avatarImage: m.avatarImage ?? null,
        status: m.status,
        hasPassword: m.passwordHash !== 'UNCLAIMED',
        totalApprovedCents,
        pendingCount,
        createdAt: m.createdAt.toISOString(),
      };
    });
  } catch (error) {
    wrapDbError('getAllMembers', error);
  }
}

export async function createSquadMember(input: {
  name: string;
  rank: string;
  serviceNumber: string;
  designation: string;
  loginId: string;
  password: string;
  email?: string | null;
  avatarImage?: string | null;
  status?: string;
}) {
  try {
    const inserted = await db
      .insert(squadMembers)
      .values({
        name: input.name.trim(),
        rank: input.rank.trim(),
        serviceNumber: input.serviceNumber.trim().toUpperCase(),
        designation: input.designation,
        loginId: input.loginId.trim().toLowerCase(),
        passwordHash: hashPassword(input.password),
        email: input.email?.trim().toLowerCase() || null,
        avatarImage: input.avatarImage ?? null,
        status: input.status || 'Active',
      })
      .returning();
    return inserted[0];
  } catch (error) {
    wrapDbError('createSquadMember', error);
  }
}

export async function updateSquadMember(
  id: number,
  input: {
    name?: string;
    rank?: string;
    serviceNumber?: string;
    designation?: string;
    loginId?: string;
    status?: string;
    email?: string | null;
    avatarImage?: string | null;
  }
) {
  try {
    const updateSet: Partial<typeof squadMembers.$inferInsert> = {};
    if (input.name !== undefined) updateSet.name = input.name.trim();
    if (input.rank !== undefined) updateSet.rank = input.rank.trim();
    if (input.serviceNumber !== undefined) {
      updateSet.serviceNumber = input.serviceNumber.trim().toUpperCase();
    }
    if (input.designation !== undefined) updateSet.designation = input.designation;
    if (input.loginId !== undefined) {
      updateSet.loginId = input.loginId.trim().toLowerCase();
    }
    if (input.status !== undefined) updateSet.status = input.status;
    if (input.email !== undefined) {
      updateSet.email = input.email ? input.email.trim().toLowerCase() : null;
    }
    if (input.avatarImage !== undefined) {
      updateSet.avatarImage = input.avatarImage;
    }

    const updated = await db
      .update(squadMembers)
      .set(updateSet)
      .where(eq(squadMembers.id, id))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    wrapDbError('updateSquadMember', error);
  }
}

export async function resetSquadMemberPassword(id: number, newPassword: string) {
  try {
    const updated = await db
      .update(squadMembers)
      .set({ passwordHash: hashPassword(newPassword) })
      .where(eq(squadMembers.id, id))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    wrapDbError('resetSquadMemberPassword', error);
  }
}

export async function deleteSquadMember(id: number) {
  try {
    const deleted = await db
      .delete(squadMembers)
      .where(eq(squadMembers.id, id))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    wrapDbError('deleteSquadMember', error);
  }
}

export async function getExpensesList(filters?: {
  status?: string;
  category?: string;
  memberId?: number;
  threeMonthsOnly?: boolean;
}): Promise<ExpenseDTO[]> {
  try {
    const { startDate, endDate } = getThreeMonthWindow();
    const conditions = [];

    if (filters?.status && filters.status !== 'All') {
      conditions.push(eq(expenses.status, filters.status));
    }
    if (filters?.category && filters.category !== 'All') {
      conditions.push(eq(expenses.category, filters.category));
    }
    if (filters?.memberId) {
      conditions.push(eq(expenses.memberId, filters.memberId));
    }
    if (filters?.threeMonthsOnly) {
      conditions.push(gte(expenses.expenseDate, startDate));
      conditions.push(lte(expenses.expenseDate, endDate));
    }

    const rows =
      conditions.length > 0
        ? await db
            .select()
            .from(expenses)
            .where(and(...conditions))
            .orderBy(desc(expenses.expenseDate), desc(expenses.id))
        : await db
            .select()
            .from(expenses)
            .orderBy(desc(expenses.expenseDate), desc(expenses.id));

    const members = await db.select().from(squadMembers);
    const memberMap = new Map(members.map((m) => [m.id, m]));

    return rows.map((e) => {
      const m = memberMap.get(e.memberId);
      const r = e.reviewerId ? memberMap.get(e.reviewerId) : undefined;
      return {
        id: e.id,
        memberId: e.memberId,
        memberName: m?.name ?? 'Unknown Member',
        memberRank: m?.rank ?? 'Member',
        memberServiceNumber: m?.serviceNumber ?? 'N/A',
        memberDesignation: m?.designation ?? 'Member',
        title: e.title,
        category: e.category,
        amountCents: e.amountCents,
        expenseDate: e.expenseDate,
        description: e.description,
        receiptImage: e.receiptImage ?? null,
        status: e.status,
        reviewerId: e.reviewerId,
        reviewerName: r ? `${r.rank} ${r.name}` : null,
        reviewNote: e.reviewNote,
        reviewedAt: e.reviewedAt ? e.reviewedAt.toISOString() : null,
        isFlagged: e.isFlagged,
        flagReason: e.flagReason,
        createdAt: e.createdAt.toISOString(),
      };
    });
  } catch (error) {
    wrapDbError('getExpensesList', error);
  }
}

export async function createExpenseRequest(input: {
  memberId: number;
  title: string;
  category: string;
  amountCents: number;
  expenseDate: string;
  description: string;
  receiptImage?: string | null;
}) {
  try {
    const inserted = await db
      .insert(expenses)
      .values({
        memberId: input.memberId,
        title: input.title.trim(),
        category: input.category,
        amountCents: input.amountCents,
        expenseDate: input.expenseDate,
        description: input.description.trim(),
        receiptImage: input.receiptImage ?? null,
        status: 'Pending',
        isFlagged: false,
        flagReason: null,
      })
      .returning();

    return inserted[0];
  } catch (error) {
    wrapDbError('createExpenseRequest', error);
  }
}

export async function updateExpenseLog(
  expenseId: number,
  input: {
    title?: string;
    category?: string;
    amountCents?: number;
    expenseDate?: string;
    description?: string;
    status?: string;
    reviewNote?: string | null;
    receiptImage?: string | null;
  }
) {
  try {
    const updateSet: Partial<typeof expenses.$inferInsert> = {};
    if (input.title !== undefined) updateSet.title = input.title.trim();
    if (input.category !== undefined) updateSet.category = input.category;
    if (input.amountCents !== undefined) updateSet.amountCents = input.amountCents;
    if (input.expenseDate !== undefined) updateSet.expenseDate = input.expenseDate;
    if (input.description !== undefined) {
      updateSet.description = input.description.trim();
    }
    if (input.status !== undefined) updateSet.status = input.status;
    if (input.reviewNote !== undefined) {
      updateSet.reviewNote = input.reviewNote ? input.reviewNote.trim() : null;
    }
    if (input.receiptImage !== undefined) {
      updateSet.receiptImage = input.receiptImage;
    }

    if (Object.keys(updateSet).length === 0) {
      const existing = await db
        .select()
        .from(expenses)
        .where(eq(expenses.id, expenseId));
      return existing[0] ?? null;
    }

    const updated = await db
      .update(expenses)
      .set(updateSet)
      .where(eq(expenses.id, expenseId))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    wrapDbError('updateExpenseLog', error);
  }
}

export async function deleteExpenseLog(expenseId: number) {
  try {
    const deleted = await db
      .delete(expenses)
      .where(eq(expenses.id, expenseId))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    wrapDbError('deleteExpenseLog', error);
  }
}

export async function reviewExpenseRequest(
  expenseId: number,
  reviewerId: number,
  decision: 'Approved' | 'Rejected',
  reviewNote?: string
) {
  try {
    const updated = await db
      .update(expenses)
      .set({
        status: decision,
        reviewerId,
        reviewNote: reviewNote?.trim() || null,
        reviewedAt: new Date(),
      })
      .where(eq(expenses.id, expenseId))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    wrapDbError('reviewExpenseRequest', error);
  }
}

export async function getBudgetAllocationsList(): Promise<
  BudgetAllocationDTO[]
> {
  try {
    const rows = await db.select().from(budgetAllocations);
    const map = new Map(rows.map((r) => [r.category, r]));
    return EXPENSE_CATEGORIES.map((category) => {
      const row = map.get(category);
      return {
        category,
        threeMonthBudgetCents: row?.threeMonthBudgetCents ?? 0,
        monthlyBudgetCents: row?.monthlyBudgetCents ?? 0,
        allTimeBudgetCents: row?.allTimeBudgetCents ?? 0,
      };
    });
  } catch (error) {
    wrapDbError('getBudgetAllocationsList', error);
  }
}

export async function upsertBudgetAllocation(
  category: string,
  input: {
    threeMonthBudgetCents?: number;
    monthlyBudgetCents?: number;
    allTimeBudgetCents?: number;
  }
) {
  try {
    const updateSet: Partial<typeof budgetAllocations.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (input.threeMonthBudgetCents !== undefined) {
      updateSet.threeMonthBudgetCents = input.threeMonthBudgetCents;
    }
    if (input.monthlyBudgetCents !== undefined) {
      updateSet.monthlyBudgetCents = input.monthlyBudgetCents;
    }
    if (input.allTimeBudgetCents !== undefined) {
      updateSet.allTimeBudgetCents = input.allTimeBudgetCents;
    }

    const result = await db
      .insert(budgetAllocations)
      .values({
        category,
        threeMonthBudgetCents: input.threeMonthBudgetCents ?? 0,
        monthlyBudgetCents: input.monthlyBudgetCents ?? 0,
        allTimeBudgetCents: input.allTimeBudgetCents ?? 0,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: budgetAllocations.category,
        set: updateSet,
      })
      .returning();
    return result[0];
  } catch (error) {
    wrapDbError('upsertBudgetAllocation', error);
  }
}

function buildStaffContributionsSummary(
  contributionRows: Array<typeof budgetContributions.$inferSelect>,
  memberMap: Map<number, typeof squadMembers.$inferSelect>,
  currentMonthKey: string
): StaffContributionSummaryDTO[] {
  const approvedRows = contributionRows.filter((c) => c.status === 'Approved');
  const totalPoolCents = approvedRows.reduce(
    (sum, c) => sum + c.amountCents,
    0
  );
  const grouped = new Map<
    number,
    {
      totalContributedCents: number;
      monthlyContributedCents: number;
      contributionCount: number;
      latestContributionDate: string;
    }
  >();

  for (const row of approvedRows) {
    const prev = grouped.get(row.memberId) ?? {
      totalContributedCents: 0,
      monthlyContributedCents: 0,
      contributionCount: 0,
      latestContributionDate: row.contributionDate,
    };
    prev.totalContributedCents += row.amountCents;
    if (row.contributionDate.startsWith(currentMonthKey)) {
      prev.monthlyContributedCents += row.amountCents;
    }
    prev.contributionCount += 1;
    if (row.contributionDate > prev.latestContributionDate) {
      prev.latestContributionDate = row.contributionDate;
    }
    grouped.set(row.memberId, prev);
  }

  const summaries: StaffContributionSummaryDTO[] = [];
  for (const [memberId, agg] of grouped.entries()) {
    const m = memberMap.get(memberId);
    if (!m) continue;
    const sharePercent =
      totalPoolCents > 0
        ? Number(((agg.totalContributedCents / totalPoolCents) * 100).toFixed(1))
        : 0;
    summaries.push({
      memberId,
      memberName: m.name,
      memberRank: m.rank,
      memberServiceNumber: m.serviceNumber,
      memberDesignation: m.designation,
      totalContributedCents: agg.totalContributedCents,
      monthlyContributedCents: agg.monthlyContributedCents,
      contributionCount: agg.contributionCount,
      sharePercent,
      latestContributionDate: agg.latestContributionDate,
    });
  }

  summaries.sort((a, b) => {
    if (b.totalContributedCents !== a.totalContributedCents) {
      return b.totalContributedCents - a.totalContributedCents;
    }
    return b.latestContributionDate.localeCompare(a.latestContributionDate);
  });
  return summaries;
}

function mapBudgetContributionRows(
  rows: Array<typeof budgetContributions.$inferSelect>,
  memberMap: Map<number, typeof squadMembers.$inferSelect>
): BudgetContributionDTO[] {
  return rows.map((row) => {
    const m = memberMap.get(row.memberId);
    const r = row.recordedById ? memberMap.get(row.recordedById) : undefined;
    const rev = row.reviewerId ? memberMap.get(row.reviewerId) : undefined;
    return {
      id: row.id,
      memberId: row.memberId,
      memberName: m?.name ?? 'Unknown Member',
      memberRank: m?.rank ?? 'Member',
      memberServiceNumber: m?.serviceNumber ?? 'N/A',
      memberDesignation: m?.designation ?? 'Member',
      category: row.category,
      amountCents: row.amountCents,
      contributionDate: row.contributionDate,
      note: row.note,
      receiptImage: row.receiptImage ?? null,
      status: row.status,
      appliedToBudget: row.appliedToBudget,
      recordedById: row.recordedById,
      recordedByName: r ? `${r.rank} ${r.name}` : null,
      reviewerId: row.reviewerId ?? null,
      reviewerName: rev ? `${rev.rank} ${rev.name}` : null,
      reviewNote: row.reviewNote ?? null,
      reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    };
  });
}

export async function getBudgetContributionsList(): Promise<
  BudgetContributionDTO[]
> {
  try {
    const [rows, members] = await Promise.all([
      db
        .select()
        .from(budgetContributions)
        .orderBy(
          desc(budgetContributions.contributionDate),
          desc(budgetContributions.id)
        ),
      db.select().from(squadMembers),
    ]);
    const memberMap = new Map(members.map((m) => [m.id, m]));
    return mapBudgetContributionRows(rows, memberMap);
  } catch (error) {
    wrapDbError('getBudgetContributionsList', error);
  }
}

export async function createBudgetContribution(input: {
  memberId: number;
  category: string;
  amountCents: number;
  contributionDate: string;
  note: string;
  receiptImage?: string | null;
  status: 'Pending' | 'Approved';
  addToBudgetTotals: boolean;
  recordedById: number;
}) {
  try {
    const { startDate, endDate, monthKeys } = getThreeMonthWindow();
    const currentMonth = monthKeys[monthKeys.length - 1];
    const inThreeMonth =
      input.contributionDate >= startDate && input.contributionDate <= endDate;
    const inCurrentMonth = input.contributionDate.startsWith(currentMonth.key);
    const shouldApplyTotals =
      input.status === 'Approved' && input.addToBudgetTotals;

    return await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(budgetContributions)
        .values({
          memberId: input.memberId,
          category: input.category,
          amountCents: input.amountCents,
          contributionDate: input.contributionDate,
          note: input.note.trim(),
          receiptImage: input.receiptImage ?? null,
          status: input.status,
          appliedToBudget: shouldApplyTotals,
          recordedById: input.recordedById,
          reviewerId: input.status === 'Approved' ? input.recordedById : null,
          reviewedAt: input.status === 'Approved' ? new Date() : null,
        })
        .returning();

      if (shouldApplyTotals) {
        const existingRows = await tx
          .select()
          .from(budgetAllocations)
          .where(eq(budgetAllocations.category, input.category));
        const existing = existingRows[0];

        const nextAllTime = (existing?.allTimeBudgetCents ?? 0) + input.amountCents;
        const nextThreeMonth =
          (existing?.threeMonthBudgetCents ?? 0) +
          (inThreeMonth ? input.amountCents : 0);
        const nextMonthly =
          (existing?.monthlyBudgetCents ?? 0) +
          (inCurrentMonth ? input.amountCents : 0);

        await tx
          .insert(budgetAllocations)
          .values({
            category: input.category,
            allTimeBudgetCents: nextAllTime,
            threeMonthBudgetCents: nextThreeMonth,
            monthlyBudgetCents: nextMonthly,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: budgetAllocations.category,
            set: {
              allTimeBudgetCents: nextAllTime,
              threeMonthBudgetCents: nextThreeMonth,
              monthlyBudgetCents: nextMonthly,
              updatedAt: new Date(),
            },
          });
      }

      return inserted[0];
    });
  } catch (error) {
    wrapDbError('createBudgetContribution', error);
  }
}

export async function reviewBudgetContribution(
  id: number,
  reviewerId: number,
  decision: 'Approved' | 'Rejected',
  reviewNote?: string
) {
  try {
    const { startDate, endDate, monthKeys } = getThreeMonthWindow();
    const currentMonth = monthKeys[monthKeys.length - 1];

    return await db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(budgetContributions)
        .where(eq(budgetContributions.id, id));
      const existing = existingRows[0];
      if (!existing) return null;

      if (existing.status !== 'Pending') {
        if (existing.status === decision) {
          return existing;
        }
        throw new Error('This budget receipt has already been reviewed.');
      }

      const shouldApplyTotals =
        decision === 'Approved' && !existing.appliedToBudget;

      const updatedRows = await tx
        .update(budgetContributions)
        .set({
          status: decision,
          reviewerId,
          reviewNote: reviewNote?.trim() || null,
          reviewedAt: new Date(),
          appliedToBudget: shouldApplyTotals ? true : existing.appliedToBudget,
        })
        .where(eq(budgetContributions.id, id))
        .returning();

      if (shouldApplyTotals) {
        const inThreeMonth =
          existing.contributionDate >= startDate &&
          existing.contributionDate <= endDate;
        const inCurrentMonth = existing.contributionDate.startsWith(
          currentMonth.key
        );

        const allocRows = await tx
          .select()
          .from(budgetAllocations)
          .where(eq(budgetAllocations.category, existing.category));
        const alloc = allocRows[0];

        const nextAllTime =
          (alloc?.allTimeBudgetCents ?? 0) + existing.amountCents;
        const nextThreeMonth =
          (alloc?.threeMonthBudgetCents ?? 0) +
          (inThreeMonth ? existing.amountCents : 0);
        const nextMonthly =
          (alloc?.monthlyBudgetCents ?? 0) +
          (inCurrentMonth ? existing.amountCents : 0);

        await tx
          .insert(budgetAllocations)
          .values({
            category: existing.category,
            allTimeBudgetCents: nextAllTime,
            threeMonthBudgetCents: nextThreeMonth,
            monthlyBudgetCents: nextMonthly,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: budgetAllocations.category,
            set: {
              allTimeBudgetCents: nextAllTime,
              threeMonthBudgetCents: nextThreeMonth,
              monthlyBudgetCents: nextMonthly,
              updatedAt: new Date(),
            },
          });
      }

      return updatedRows[0] ?? null;
    });
  } catch (error) {
    wrapDbError('reviewBudgetContribution', error);
  }
}

export async function deleteBudgetContribution(id: number) {
  try {
    const { startDate, endDate, monthKeys } = getThreeMonthWindow();
    const currentMonth = monthKeys[monthKeys.length - 1];

    return await db.transaction(async (tx) => {
      const deletedRows = await tx
        .delete(budgetContributions)
        .where(eq(budgetContributions.id, id))
        .returning();
      const deleted = deletedRows[0];
      if (!deleted) return null;

      if (deleted.appliedToBudget && deleted.status === 'Approved') {
        const existingRows = await tx
          .select()
          .from(budgetAllocations)
          .where(eq(budgetAllocations.category, deleted.category));
        const existing = existingRows[0];
        if (existing) {
          const inThreeMonth =
            deleted.contributionDate >= startDate &&
            deleted.contributionDate <= endDate;
          const inCurrentMonth = deleted.contributionDate.startsWith(
            currentMonth.key
          );

          await tx
            .update(budgetAllocations)
            .set({
              allTimeBudgetCents: Math.max(
                0,
                existing.allTimeBudgetCents - deleted.amountCents
              ),
              threeMonthBudgetCents: inThreeMonth
                ? Math.max(0, existing.threeMonthBudgetCents - deleted.amountCents)
                : existing.threeMonthBudgetCents,
              monthlyBudgetCents: inCurrentMonth
                ? Math.max(0, existing.monthlyBudgetCents - deleted.amountCents)
                : existing.monthlyBudgetCents,
              updatedAt: new Date(),
            })
            .where(eq(budgetAllocations.category, deleted.category));
        }
      }

      return deleted;
    });
  } catch (error) {
    wrapDbError('deleteBudgetContribution', error);
  }
}

export async function getUpcomingEventsList(): Promise<SquadEventDTO[]> {
  try {
    const today = offsetDateStr(0);
    const rows = await db
      .select()
      .from(squadEvents)
      .where(gte(squadEvents.eventDate, today))
      .orderBy(asc(squadEvents.eventDate), asc(squadEvents.eventTime));

    const members = await db.select().from(squadMembers);
    const memberMap = new Map(members.map((m) => [m.id, m]));
    const todayMs = new Date(`${today}T00:00:00`).getTime();

    return rows.map((ev) => {
      const c = ev.coordinatorId ? memberMap.get(ev.coordinatorId) : undefined;
      const evMs = new Date(`${ev.eventDate}T00:00:00`).getTime();
      const daysUntil = Math.max(
        0,
        Math.round((evMs - todayMs) / (1000 * 60 * 60 * 24))
      );
      return {
        id: ev.id,
        title: ev.title,
        eventDate: ev.eventDate,
        eventTime: ev.eventTime,
        location: ev.location,
        coordinatorId: ev.coordinatorId,
        coordinatorName: c ? `${c.rank} ${c.name}` : null,
        estimatedBudgetCents: ev.estimatedBudgetCents,
        description: ev.description,
        priority: ev.priority,
        daysUntil,
      };
    });
  } catch (error) {
    wrapDbError('getUpcomingEventsList', error);
  }
}

export async function createSquadEvent(input: {
  title: string;
  eventDate: string;
  eventTime: string;
  location: string;
  coordinatorId: number | null;
  estimatedBudgetCents: number;
  description: string;
  priority: string;
}) {
  try {
    const inserted = await db
      .insert(squadEvents)
      .values({
        title: input.title.trim(),
        eventDate: input.eventDate,
        eventTime: input.eventTime || '09:00',
        location: input.location.trim(),
        coordinatorId: input.coordinatorId,
        estimatedBudgetCents: input.estimatedBudgetCents,
        description: input.description.trim(),
        priority: input.priority || 'Standard',
      })
      .returning();
    return inserted[0];
  } catch (error) {
    wrapDbError('createSquadEvent', error);
  }
}

export async function updateSquadEvent(
  id: number,
  input: {
    title?: string;
    eventDate?: string;
    eventTime?: string;
    location?: string;
    coordinatorId?: number | null;
    estimatedBudgetCents?: number;
    description?: string;
    priority?: string;
  }
) {
  try {
    const updateSet: Partial<typeof squadEvents.$inferInsert> = {};
    if (input.title !== undefined) updateSet.title = input.title.trim();
    if (input.eventDate !== undefined) updateSet.eventDate = input.eventDate;
    if (input.eventTime !== undefined) updateSet.eventTime = input.eventTime;
    if (input.location !== undefined) updateSet.location = input.location.trim();
    if (input.coordinatorId !== undefined) {
      updateSet.coordinatorId = input.coordinatorId;
    }
    if (input.estimatedBudgetCents !== undefined) {
      updateSet.estimatedBudgetCents = input.estimatedBudgetCents;
    }
    if (input.description !== undefined) {
      updateSet.description = input.description.trim();
    }
    if (input.priority !== undefined) updateSet.priority = input.priority;

    const updated = await db
      .update(squadEvents)
      .set(updateSet)
      .where(eq(squadEvents.id, id))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    wrapDbError('updateSquadEvent', error);
  }
}

export async function deleteSquadEvent(id: number) {
  try {
    const deleted = await db
      .delete(squadEvents)
      .where(eq(squadEvents.id, id))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    wrapDbError('deleteSquadEvent', error);
  }
}

export async function updateSquadEventBudget(
  id: number,
  estimatedBudgetCents: number
) {
  try {
    const updated = await db
      .update(squadEvents)
      .set({ estimatedBudgetCents })
      .where(eq(squadEvents.id, id))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    wrapDbError('updateSquadEventBudget', error);
  }
}

export async function getDashboardSummary(): Promise<DashboardSummaryDTO> {
  try {
    const { startDate, endDate, windowLabel, monthKeys } = getThreeMonthWindow();
    const currentMonth = monthKeys[monthKeys.length - 1];

    const [members, budgets, allExpenses, upcomingEvents, contributionRows] =
      await Promise.all([
        db.select().from(squadMembers),
        getBudgetAllocationsList(),
        getExpensesList(),
        getUpcomingEventsList(),
        db
          .select()
          .from(budgetContributions)
          .orderBy(
            desc(budgetContributions.contributionDate),
            desc(budgetContributions.id)
          ),
      ]);
    const memberMap = new Map(members.map((m) => [m.id, m]));

    const staffTotal = members.length;
    const activeStaffCount = members.filter((m) => m.status === 'Active').length;

    const threeMonthExpenses = allExpenses.filter(
      (e) => e.expenseDate >= startDate && e.expenseDate <= endDate
    );
    const currentMonthExpenses = allExpenses.filter((e) =>
      e.expenseDate.startsWith(currentMonth.key)
    );

    const totalAllocatedThreeMonthCents = budgets.reduce(
      (sum, b) => sum + b.threeMonthBudgetCents,
      0
    );
    const totalAllocatedMonthlyCents = budgets.reduce(
      (sum, b) => sum + b.monthlyBudgetCents,
      0
    );
    const totalAllocatedAllTimeCents = budgets.reduce(
      (sum, b) => sum + b.allTimeBudgetCents,
      0
    );

    const approvedThreeMonth = threeMonthExpenses.filter(
      (e) => e.status === 'Approved'
    );
    const pendingThreeMonth = threeMonthExpenses.filter(
      (e) => e.status === 'Pending'
    );

    const totalApprovedThreeMonthCents = approvedThreeMonth.reduce(
      (sum, e) => sum + e.amountCents,
      0
    );
    const totalPendingThreeMonthCents = pendingThreeMonth.reduce(
      (sum, e) => sum + e.amountCents,
      0
    );
    const remainingThreeMonthCents =
      totalAllocatedThreeMonthCents - totalApprovedThreeMonthCents;

    const totalApprovedCurrentMonthCents = currentMonthExpenses
      .filter((e) => e.status === 'Approved')
      .reduce((sum, e) => sum + e.amountCents, 0);
    const totalPendingCurrentMonthCents = currentMonthExpenses
      .filter((e) => e.status === 'Pending')
      .reduce((sum, e) => sum + e.amountCents, 0);
    const remainingMonthlyCents =
      totalAllocatedMonthlyCents - totalApprovedCurrentMonthCents;

    const totalApprovedAllTimeCents = allExpenses
      .filter((e) => e.status === 'Approved')
      .reduce((sum, e) => sum + e.amountCents, 0);
    const totalPendingAllTimeCents = allExpenses
      .filter((e) => e.status === 'Pending')
      .reduce((sum, e) => sum + e.amountCents, 0);
    const remainingAllTimeCents =
      totalAllocatedAllTimeCents - totalApprovedAllTimeCents;

    const pieChartSlices: BudgetCategorySlice[] = budgets.map((b) => {
      const catApproved = approvedThreeMonth
        .filter((e) => e.category === b.category)
        .reduce((s, e) => s + e.amountCents, 0);
      const catPending = pendingThreeMonth
        .filter((e) => e.category === b.category)
        .reduce((s, e) => s + e.amountCents, 0);

      const sharePercent =
        totalAllocatedThreeMonthCents > 0
          ? Number(
              (
                (b.threeMonthBudgetCents / totalAllocatedThreeMonthCents) *
                100
              ).toFixed(1)
            )
          : 0;

      return {
        category: b.category,
        allocatedCents: b.threeMonthBudgetCents,
        monthlyBudgetCents: b.monthlyBudgetCents,
        allTimeBudgetCents: b.allTimeBudgetCents,
        spentCents: catApproved,
        pendingCents: catPending,
        remainingCents: b.threeMonthBudgetCents - catApproved,
        sharePercent,
      };
    });

    const monthlyBreakdown: MonthlySummary[] = monthKeys.map(({ key, label }) => {
      const inMonth = threeMonthExpenses.filter((e) =>
        e.expenseDate.startsWith(key)
      );
      return {
        monthKey: key,
        label,
        approvedCents: inMonth
          .filter((e) => e.status === 'Approved')
          .reduce((s, e) => s + e.amountCents, 0),
        pendingCents: inMonth
          .filter((e) => e.status === 'Pending')
          .reduce((s, e) => s + e.amountCents, 0),
        count: inMonth.length,
      };
    });

    const allPending = allExpenses.filter((e) => e.status === 'Pending');
    const mappedContributions = mapBudgetContributionRows(
      contributionRows,
      memberMap
    );
    const pendingContributions = mappedContributions.filter(
      (c) => c.status === 'Pending'
    );
    const uploadedReceipts: ReceiptPreviewDTO[] = [
      ...allExpenses
        .filter((e) => Boolean(e.receiptImage))
        .map((e) => ({
          id: e.id,
          title: e.title,
          amountCents: e.amountCents,
          expenseDate: e.expenseDate,
          receiptImage: e.receiptImage!,
          status: e.status,
        })),
      ...mappedContributions
        .filter((c) => c.status === 'Approved' && Boolean(c.receiptImage))
        .map((c) => ({
          id: -c.id,
          title: `${c.memberRank} ${c.memberName} · ${c.category} Budget Receipt`,
          amountCents: c.amountCents,
          expenseDate: c.contributionDate,
          receiptImage: c.receiptImage!,
          status: c.status,
        })),
    ].sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));

    const flaggedExpenseCount = threeMonthExpenses.filter(
      (e) => e.isFlagged
    ).length;

    const staffContributions = buildStaffContributionsSummary(
      contributionRows,
      memberMap,
      currentMonth.key
    );

    return {
      windowStart: startDate,
      windowEnd: endDate,
      windowLabel,
      currentMonthKey: currentMonth.key,
      currentMonthLabel: currentMonth.label,
      staffTotal,
      activeStaffCount,
      totalAllocatedThreeMonthCents,
      totalApprovedThreeMonthCents,
      totalPendingThreeMonthCents,
      remainingThreeMonthCents,
      totalAllocatedMonthlyCents,
      totalApprovedCurrentMonthCents,
      totalPendingCurrentMonthCents,
      remainingMonthlyCents,
      totalAllocatedAllTimeCents,
      totalApprovedAllTimeCents,
      totalPendingAllTimeCents,
      remainingAllTimeCents,
      pendingApprovalCount: allPending.length,
      pendingContributionCount: pendingContributions.length,
      flaggedExpenseCount,
      pieChartSlices,
      monthlyBreakdown,
      upcomingEvents: upcomingEvents.slice(0, 6),
      recentPendingExpenses: allPending.slice(0, 6),
      pendingBudgetContributions: pendingContributions,
      uploadedReceipts,
      staffContributions,
      syncedAt: new Date().toISOString(),
    };
  } catch (error) {
    wrapDbError('getDashboardSummary', error);
  }
}

export async function getStaffLogsList(
  memberId?: number
): Promise<StaffLogDTO[]> {
  try {
    const rows = memberId
      ? await db
          .select()
          .from(staffLogs)
          .where(eq(staffLogs.memberId, memberId))
          .orderBy(desc(staffLogs.logDate), desc(staffLogs.id))
      : await db
          .select()
          .from(staffLogs)
          .orderBy(desc(staffLogs.logDate), desc(staffLogs.id));

    const members = await db.select().from(squadMembers);
    const memberMap = new Map(members.map((m) => [m.id, m]));

    return rows.map((log) => {
      const target = memberMap.get(log.memberId);
      const author = log.authorId ? memberMap.get(log.authorId) : undefined;
      return {
        id: log.id,
        memberId: log.memberId,
        memberName: target?.name ?? 'Unknown Member',
        memberRank: target?.rank ?? 'Member',
        memberServiceNumber: target?.serviceNumber ?? 'N/A',
        authorId: log.authorId,
        authorName: author ? `${author.rank} ${author.name}` : null,
        logType: log.logType,
        title: log.title,
        details: log.details,
        logDate: log.logDate,
        createdAt: log.createdAt.toISOString(),
      };
    });
  } catch (error) {
    wrapDbError('getStaffLogsList', error);
  }
}

export async function createStaffLog(input: {
  memberId: number;
  authorId: number;
  logType: string;
  title: string;
  details: string;
  logDate: string;
}) {
  try {
    const inserted = await db
      .insert(staffLogs)
      .values({
        memberId: input.memberId,
        authorId: input.authorId,
        logType: input.logType,
        title: input.title.trim(),
        details: input.details.trim(),
        logDate: input.logDate,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    wrapDbError('createStaffLog', error);
  }
}

export async function updateStaffLog(
  id: number,
  input: {
    logType?: string;
    title?: string;
    details?: string;
    logDate?: string;
  }
) {
  try {
    const updateSet: Partial<typeof staffLogs.$inferInsert> = {};
    if (input.logType !== undefined) updateSet.logType = input.logType;
    if (input.title !== undefined) updateSet.title = input.title.trim();
    if (input.details !== undefined) updateSet.details = input.details.trim();
    if (input.logDate !== undefined) updateSet.logDate = input.logDate;

    const updated = await db
      .update(staffLogs)
      .set(updateSet)
      .where(eq(staffLogs.id, id))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    wrapDbError('updateStaffLog', error);
  }
}

export async function deleteStaffLog(id: number) {
  try {
    const deleted = await db
      .delete(staffLogs)
      .where(eq(staffLogs.id, id))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    wrapDbError('deleteStaffLog', error);
  }
}

export async function getEventReviewReportsList(): Promise<
  EventReviewReportDTO[]
> {
  try {
    const [rows, members] = await Promise.all([
      db
        .select()
        .from(eventReviewReports)
        .orderBy(desc(eventReviewReports.eventDate), desc(eventReviewReports.id)),
      db.select().from(squadMembers),
    ]);
    const memberMap = new Map(members.map((m) => [m.id, m]));

    return rows.map((r) => {
      const author = r.authorId ? memberMap.get(r.authorId) : undefined;
      let photos: string[] = [];
      try {
        const parsed = JSON.parse(r.photosJson);
        if (Array.isArray(parsed)) {
          photos = parsed.filter((p) => typeof p === 'string');
        }
      } catch {
        photos = [];
      }
      return {
        id: r.id,
        eventId: r.eventId,
        eventTitle: r.eventTitle,
        eventDate: r.eventDate,
        location: r.location,
        reportSummary: r.reportSummary,
        lessonsLearned: r.lessonsLearned,
        photos,
        authorId: r.authorId,
        authorName: author ? `${author.rank} ${author.name}` : null,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      };
    });
  } catch (error) {
    wrapDbError('getEventReviewReportsList', error);
  }
}

export async function createEventReviewReport(input: {
  eventId?: number | null;
  eventTitle: string;
  eventDate: string;
  location: string;
  reportSummary: string;
  lessonsLearned: string;
  photos: string[];
  authorId: number;
}) {
  try {
    const inserted = await db
      .insert(eventReviewReports)
      .values({
        eventId: input.eventId ?? null,
        eventTitle: input.eventTitle.trim(),
        eventDate: input.eventDate,
        location: input.location.trim(),
        reportSummary: input.reportSummary.trim(),
        lessonsLearned: input.lessonsLearned.trim(),
        photosJson: JSON.stringify(input.photos),
        authorId: input.authorId,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    wrapDbError('createEventReviewReport', error);
  }
}

export async function updateEventReviewReport(
  id: number,
  input: {
    eventId?: number | null;
    eventTitle?: string;
    eventDate?: string;
    location?: string;
    reportSummary?: string;
    lessonsLearned?: string;
    photos?: string[];
  }
) {
  try {
    const updateSet: Partial<typeof eventReviewReports.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (input.eventId !== undefined) updateSet.eventId = input.eventId;
    if (input.eventTitle !== undefined) {
      updateSet.eventTitle = input.eventTitle.trim();
    }
    if (input.eventDate !== undefined) updateSet.eventDate = input.eventDate;
    if (input.location !== undefined) updateSet.location = input.location.trim();
    if (input.reportSummary !== undefined) {
      updateSet.reportSummary = input.reportSummary.trim();
    }
    if (input.lessonsLearned !== undefined) {
      updateSet.lessonsLearned = input.lessonsLearned.trim();
    }
    if (input.photos !== undefined) {
      updateSet.photosJson = JSON.stringify(input.photos);
    }

    const updated = await db
      .update(eventReviewReports)
      .set(updateSet)
      .where(eq(eventReviewReports.id, id))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    wrapDbError('updateEventReviewReport', error);
  }
}

export async function deleteEventReviewReport(id: number) {
  try {
    const deleted = await db
      .delete(eventReviewReports)
      .where(eq(eventReviewReports.id, id))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    wrapDbError('deleteEventReviewReport', error);
  }
}

export async function getRegulationsList(): Promise<RegulationDTO[]> {
  try {
    const [rows, members] = await Promise.all([
      db
        .select()
        .from(regulations)
        .orderBy(desc(regulations.effectiveDate), desc(regulations.id)),
      db.select().from(squadMembers),
    ]);
    const memberMap = new Map(members.map((m) => [m.id, m]));

    return rows.map((reg) => {
      const uploader = reg.uploadedById
        ? memberMap.get(reg.uploadedById)
        : undefined;
      return {
        id: reg.id,
        title: reg.title,
        category: reg.category,
        referenceCode: reg.referenceCode,
        effectiveDate: reg.effectiveDate,
        summary: reg.summary,
        documentName: reg.documentName ?? null,
        documentMimeType: reg.documentMimeType ?? null,
        documentData: reg.documentData ?? null,
        uploadedById: reg.uploadedById,
        uploadedByName: uploader ? `${uploader.rank} ${uploader.name}` : null,
        createdAt: reg.createdAt.toISOString(),
        updatedAt: reg.updatedAt.toISOString(),
      };
    });
  } catch (error) {
    wrapDbError('getRegulationsList', error);
  }
}

export async function createRegulation(input: {
  title: string;
  category: string;
  referenceCode: string;
  effectiveDate: string;
  summary: string;
  documentName?: string | null;
  documentMimeType?: string | null;
  documentData?: string | null;
  uploadedById: number;
}) {
  try {
    const inserted = await db
      .insert(regulations)
      .values({
        title: input.title.trim(),
        category: input.category,
        referenceCode: input.referenceCode.trim(),
        effectiveDate: input.effectiveDate,
        summary: input.summary.trim(),
        documentName: input.documentName ?? null,
        documentMimeType: input.documentMimeType ?? null,
        documentData: input.documentData ?? null,
        uploadedById: input.uploadedById,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    wrapDbError('createRegulation', error);
  }
}

export async function updateRegulation(
  id: number,
  input: {
    title?: string;
    category?: string;
    referenceCode?: string;
    effectiveDate?: string;
    summary?: string;
    documentName?: string | null;
    documentMimeType?: string | null;
    documentData?: string | null;
  }
) {
  try {
    const updateSet: Partial<typeof regulations.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (input.title !== undefined) updateSet.title = input.title.trim();
    if (input.category !== undefined) updateSet.category = input.category;
    if (input.referenceCode !== undefined) {
      updateSet.referenceCode = input.referenceCode.trim();
    }
    if (input.effectiveDate !== undefined) {
      updateSet.effectiveDate = input.effectiveDate;
    }
    if (input.summary !== undefined) updateSet.summary = input.summary.trim();
    if (input.documentName !== undefined) {
      updateSet.documentName = input.documentName;
    }
    if (input.documentMimeType !== undefined) {
      updateSet.documentMimeType = input.documentMimeType;
    }
    if (input.documentData !== undefined) {
      updateSet.documentData = input.documentData;
    }

    const updated = await db
      .update(regulations)
      .set(updateSet)
      .where(eq(regulations.id, id))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    wrapDbError('updateRegulation', error);
  }
}

export async function deleteRegulation(id: number) {
  try {
    const deleted = await db
      .delete(regulations)
      .where(eq(regulations.id, id))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    wrapDbError('deleteRegulation', error);
  }
}

export async function getFullPortalSyncData(): Promise<{
  dashboard: DashboardSummaryDTO;
  members: SquadMemberDTO[];
  staffLogs: StaffLogDTO[];
  expenses: ExpenseDTO[];
  budgets: BudgetAllocationDTO[];
  budgetContributions: BudgetContributionDTO[];
  events: SquadEventDTO[];
  allEvents: SquadEventDTO[];
  eventReviews: EventReviewReportDTO[];
  regulations: RegulationDTO[];
}> {
  try {
    const { startDate, endDate, windowLabel, monthKeys } = getThreeMonthWindow();
    const currentMonth = monthKeys[monthKeys.length - 1];
    const today = offsetDateStr(0);
    const todayMs = new Date(`${today}T00:00:00`).getTime();

    const [
      memberRows,
      budgetRows,
      contributionRows,
      expenseRows,
      eventRows,
      staffLogRows,
      reviewRows,
      regulationRows,
    ] = await Promise.all([
      db.select().from(squadMembers).orderBy(asc(squadMembers.id)),
      db.select().from(budgetAllocations),
      db
        .select()
        .from(budgetContributions)
        .orderBy(
          desc(budgetContributions.contributionDate),
          desc(budgetContributions.id)
        ),
      db
        .select()
        .from(expenses)
        .orderBy(desc(expenses.expenseDate), desc(expenses.id)),
      db
        .select()
        .from(squadEvents)
        .orderBy(desc(squadEvents.eventDate), asc(squadEvents.eventTime)),
      db
        .select()
        .from(staffLogs)
        .orderBy(desc(staffLogs.logDate), desc(staffLogs.id)),
      db
        .select()
        .from(eventReviewReports)
        .orderBy(desc(eventReviewReports.eventDate), desc(eventReviewReports.id)),
      db
        .select()
        .from(regulations)
        .orderBy(desc(regulations.effectiveDate), desc(regulations.id)),
    ]);

    const memberMap = new Map(memberRows.map((m) => [m.id, m]));

    const members: SquadMemberDTO[] = memberRows.map((m) => {
      const memberExpenses = expenseRows.filter((e) => e.memberId === m.id);
      const totalApprovedCents = memberExpenses
        .filter((e) => e.status === 'Approved')
        .reduce((acc, e) => acc + e.amountCents, 0);
      const pendingCount = memberExpenses.filter(
        (e) => e.status === 'Pending'
      ).length;

      return {
        id: m.id,
        name: m.name,
        rank: m.rank,
        serviceNumber: m.serviceNumber,
        designation: m.designation,
        loginId: m.loginId,
        email: m.email,
        avatarImage: m.avatarImage ?? null,
        status: m.status,
        hasPassword: m.passwordHash !== 'UNCLAIMED',
        totalApprovedCents,
        pendingCount,
        createdAt: m.createdAt.toISOString(),
      };
    });

    const mappedExpenses: ExpenseDTO[] = expenseRows.map((e) => {
      const m = memberMap.get(e.memberId);
      const r = e.reviewerId ? memberMap.get(e.reviewerId) : undefined;
      return {
        id: e.id,
        memberId: e.memberId,
        memberName: m?.name ?? 'Unknown Member',
        memberRank: m?.rank ?? 'Member',
        memberServiceNumber: m?.serviceNumber ?? 'N/A',
        memberDesignation: m?.designation ?? 'Member',
        title: e.title,
        category: e.category,
        amountCents: e.amountCents,
        expenseDate: e.expenseDate,
        description: e.description,
        receiptImage: e.receiptImage ?? null,
        status: e.status,
        reviewerId: e.reviewerId,
        reviewerName: r ? `${r.rank} ${r.name}` : null,
        reviewNote: e.reviewNote,
        reviewedAt: e.reviewedAt ? e.reviewedAt.toISOString() : null,
        isFlagged: e.isFlagged,
        flagReason: e.flagReason,
        createdAt: e.createdAt.toISOString(),
      };
    });

    const budgetMap = new Map(budgetRows.map((r) => [r.category, r]));
    const budgets: BudgetAllocationDTO[] = EXPENSE_CATEGORIES.map((category) => {
      const row = budgetMap.get(category);
      return {
        category,
        threeMonthBudgetCents: row?.threeMonthBudgetCents ?? 0,
        monthlyBudgetCents: row?.monthlyBudgetCents ?? 0,
        allTimeBudgetCents: row?.allTimeBudgetCents ?? 0,
      };
    });

    const allEvents: SquadEventDTO[] = eventRows.map((ev) => {
      const c = ev.coordinatorId ? memberMap.get(ev.coordinatorId) : undefined;
      const evMs = new Date(`${ev.eventDate}T00:00:00`).getTime();
      const daysUntil = Math.max(
        0,
        Math.round((evMs - todayMs) / (1000 * 60 * 60 * 24))
      );
      return {
        id: ev.id,
        title: ev.title,
        eventDate: ev.eventDate,
        eventTime: ev.eventTime,
        location: ev.location,
        coordinatorId: ev.coordinatorId,
        coordinatorName: c ? `${c.rank} ${c.name}` : null,
        estimatedBudgetCents: ev.estimatedBudgetCents,
        description: ev.description,
        priority: ev.priority,
        daysUntil,
      };
    });

    const events: SquadEventDTO[] = allEvents
      .filter((ev) => ev.eventDate >= today)
      .sort((a, b) =>
        `${a.eventDate} ${a.eventTime}`.localeCompare(
          `${b.eventDate} ${b.eventTime}`
        )
      );

    const mappedReviews: EventReviewReportDTO[] = reviewRows.map((r) => {
      const author = r.authorId ? memberMap.get(r.authorId) : undefined;
      let photos: string[] = [];
      try {
        const parsed = JSON.parse(r.photosJson);
        if (Array.isArray(parsed)) {
          photos = parsed.filter((p) => typeof p === 'string');
        }
      } catch {
        photos = [];
      }
      return {
        id: r.id,
        eventId: r.eventId,
        eventTitle: r.eventTitle,
        eventDate: r.eventDate,
        location: r.location,
        reportSummary: r.reportSummary,
        lessonsLearned: r.lessonsLearned,
        photos,
        authorId: r.authorId,
        authorName: author ? `${author.rank} ${author.name}` : null,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      };
    });

    const mappedRegulations: RegulationDTO[] = regulationRows.map((reg) => {
      const uploader = reg.uploadedById
        ? memberMap.get(reg.uploadedById)
        : undefined;
      return {
        id: reg.id,
        title: reg.title,
        category: reg.category,
        referenceCode: reg.referenceCode,
        effectiveDate: reg.effectiveDate,
        summary: reg.summary,
        documentName: reg.documentName ?? null,
        documentMimeType: reg.documentMimeType ?? null,
        documentData: reg.documentData ?? null,
        uploadedById: reg.uploadedById,
        uploadedByName: uploader ? `${uploader.rank} ${uploader.name}` : null,
        createdAt: reg.createdAt.toISOString(),
        updatedAt: reg.updatedAt.toISOString(),
      };
    });

    const mappedStaffLogs: StaffLogDTO[] = staffLogRows.map((log) => {
      const target = memberMap.get(log.memberId);
      const author = log.authorId ? memberMap.get(log.authorId) : undefined;
      return {
        id: log.id,
        memberId: log.memberId,
        memberName: target?.name ?? 'Unknown Member',
        memberRank: target?.rank ?? 'Member',
        memberServiceNumber: target?.serviceNumber ?? 'N/A',
        authorId: log.authorId,
        authorName: author ? `${author.rank} ${author.name}` : null,
        logType: log.logType,
        title: log.title,
        details: log.details,
        logDate: log.logDate,
        createdAt: log.createdAt.toISOString(),
      };
    });

    const threeMonthExpenses = mappedExpenses.filter(
      (e) => e.expenseDate >= startDate && e.expenseDate <= endDate
    );
    const currentMonthExpenses = mappedExpenses.filter((e) =>
      e.expenseDate.startsWith(currentMonth.key)
    );
    const approvedThreeMonth = threeMonthExpenses.filter(
      (e) => e.status === 'Approved'
    );
    const pendingThreeMonth = threeMonthExpenses.filter(
      (e) => e.status === 'Pending'
    );

    const totalAllocatedThreeMonthCents = budgets.reduce(
      (sum, b) => sum + b.threeMonthBudgetCents,
      0
    );
    const totalAllocatedMonthlyCents = budgets.reduce(
      (sum, b) => sum + b.monthlyBudgetCents,
      0
    );
    const totalAllocatedAllTimeCents = budgets.reduce(
      (sum, b) => sum + b.allTimeBudgetCents,
      0
    );

    const totalApprovedThreeMonthCents = approvedThreeMonth.reduce(
      (sum, e) => sum + e.amountCents,
      0
    );
    const totalPendingThreeMonthCents = pendingThreeMonth.reduce(
      (sum, e) => sum + e.amountCents,
      0
    );
    const remainingThreeMonthCents =
      totalAllocatedThreeMonthCents - totalApprovedThreeMonthCents;

    const totalApprovedCurrentMonthCents = currentMonthExpenses
      .filter((e) => e.status === 'Approved')
      .reduce((sum, e) => sum + e.amountCents, 0);
    const totalPendingCurrentMonthCents = currentMonthExpenses
      .filter((e) => e.status === 'Pending')
      .reduce((sum, e) => sum + e.amountCents, 0);
    const remainingMonthlyCents =
      totalAllocatedMonthlyCents - totalApprovedCurrentMonthCents;

    const totalApprovedAllTimeCents = mappedExpenses
      .filter((e) => e.status === 'Approved')
      .reduce((sum, e) => sum + e.amountCents, 0);
    const totalPendingAllTimeCents = mappedExpenses
      .filter((e) => e.status === 'Pending')
      .reduce((sum, e) => sum + e.amountCents, 0);
    const remainingAllTimeCents =
      totalAllocatedAllTimeCents - totalApprovedAllTimeCents;

    const pieChartSlices: BudgetCategorySlice[] = budgets.map((b) => {
      const catApproved = approvedThreeMonth
        .filter((e) => e.category === b.category)
        .reduce((s, e) => s + e.amountCents, 0);
      const catPending = pendingThreeMonth
        .filter((e) => e.category === b.category)
        .reduce((s, e) => s + e.amountCents, 0);

      const sharePercent =
        totalAllocatedThreeMonthCents > 0
          ? Number(
              (
                (b.threeMonthBudgetCents / totalAllocatedThreeMonthCents) *
                100
              ).toFixed(1)
            )
          : 0;

      return {
        category: b.category,
        allocatedCents: b.threeMonthBudgetCents,
        monthlyBudgetCents: b.monthlyBudgetCents,
        allTimeBudgetCents: b.allTimeBudgetCents,
        spentCents: catApproved,
        pendingCents: catPending,
        remainingCents: b.threeMonthBudgetCents - catApproved,
        sharePercent,
      };
    });

    const monthlyBreakdown: MonthlySummary[] = monthKeys.map(({ key, label }) => {
      const inMonth = threeMonthExpenses.filter((e) =>
        e.expenseDate.startsWith(key)
      );
      return {
        monthKey: key,
        label,
        approvedCents: inMonth
          .filter((e) => e.status === 'Approved')
          .reduce((s, e) => s + e.amountCents, 0),
        pendingCents: inMonth
          .filter((e) => e.status === 'Pending')
          .reduce((s, e) => s + e.amountCents, 0),
        count: inMonth.length,
      };
    });

    const allPending = mappedExpenses.filter((e) => e.status === 'Pending');
    const flaggedExpenseCount = threeMonthExpenses.filter(
      (e) => e.isFlagged
    ).length;

    const mappedContributions = mapBudgetContributionRows(
      contributionRows,
      memberMap
    );
    const pendingContributions = mappedContributions.filter(
      (c) => c.status === 'Pending'
    );

    const uploadedReceipts: ReceiptPreviewDTO[] = [
      ...mappedExpenses
        .filter((e) => Boolean(e.receiptImage))
        .map((e) => ({
          id: e.id,
          title: e.title,
          amountCents: e.amountCents,
          expenseDate: e.expenseDate,
          receiptImage: e.receiptImage!,
          status: e.status,
        })),
      ...mappedContributions
        .filter((c) => c.status === 'Approved' && Boolean(c.receiptImage))
        .map((c) => ({
          id: -c.id,
          title: `${c.memberRank} ${c.memberName} · ${c.category} Budget Receipt`,
          amountCents: c.amountCents,
          expenseDate: c.contributionDate,
          receiptImage: c.receiptImage!,
          status: c.status,
        })),
    ].sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));

    const staffContributions = buildStaffContributionsSummary(
      contributionRows,
      memberMap,
      currentMonth.key
    );

    const dashboard: DashboardSummaryDTO = {
      windowStart: startDate,
      windowEnd: endDate,
      windowLabel,
      currentMonthKey: currentMonth.key,
      currentMonthLabel: currentMonth.label,
      staffTotal: members.length,
      activeStaffCount: members.filter((m) => m.status === 'Active').length,
      totalAllocatedThreeMonthCents,
      totalApprovedThreeMonthCents,
      totalPendingThreeMonthCents,
      remainingThreeMonthCents,
      totalAllocatedMonthlyCents,
      totalApprovedCurrentMonthCents,
      totalPendingCurrentMonthCents,
      remainingMonthlyCents,
      totalAllocatedAllTimeCents,
      totalApprovedAllTimeCents,
      totalPendingAllTimeCents,
      remainingAllTimeCents,
      pendingApprovalCount: allPending.length,
      pendingContributionCount: pendingContributions.length,
      flaggedExpenseCount,
      pieChartSlices,
      monthlyBreakdown,
      upcomingEvents: events.slice(0, 6),
      recentPendingExpenses: allPending.slice(0, 6),
      pendingBudgetContributions: pendingContributions,
      uploadedReceipts,
      staffContributions,
      syncedAt: new Date().toISOString(),
    };

    return {
      dashboard,
      members,
      staffLogs: mappedStaffLogs,
      expenses: mappedExpenses,
      budgets,
      budgetContributions: mappedContributions,
      events,
      allEvents,
      eventReviews: mappedReviews,
      regulations: mappedRegulations,
    };
  } catch (error) {
    wrapDbError('getFullPortalSyncData', error);
  }
}

export async function getMemberExpensesCountSqlCheck() {
  try {
    const res = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(squadMembers);
    return res[0]?.count ?? 0;
  } catch (error) {
    wrapDbError('getMemberExpensesCountSqlCheck', error);
  }
}
