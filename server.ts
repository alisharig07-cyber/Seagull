import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  claimInitialCommander,
  createBudgetContribution,
  createEventReviewReport,
  createExpenseRequest,
  createRegulation,
  createSquadEvent,
  createSquadMember,
  createStaffLog,
  deleteBudgetContribution,
  deleteEventReviewReport,
  deleteExpenseLog,
  deleteRegulation,
  deleteSquadEvent,
  deleteSquadMember,
  deleteStaffLog,
  ensurePersistentSessionSecret,
  getAllMembers,
  getBudgetAllocationsList,
  getBudgetContributionsList,
  getDashboardSummary,
  getEventReviewReportsList,
  getExpensesList,
  getFullPortalSyncData,
  getMemberById,
  getMemberByLoginId,
  getRegulationsList,
  getStaffLogsList,
  getUpcomingEventsList,
  hasClaimedCommander,
  resetSquadMemberPassword,
  reviewBudgetContribution,
  reviewExpenseRequest,
  updateEventReviewReport,
  updateExpenseLog,
  updateRegulation,
  updateSquadEvent,
  updateSquadEventBudget,
  updateSquadMember,
  updateStaffLog,
  upsertBudgetAllocation,
} from './src/db/repository.ts';
import { signPortalToken, verifyPassword } from './src/lib/crypto.ts';
import {
  type AuthRequest,
  requireAuth,
  requireDesignation,
} from './src/middleware/auth.ts';
import {
  canViewStaffLeave,
  canViewStaffLogs,
  type DashboardSummaryDTO,
  DESIGNATIONS,
  EXPENSE_CATEGORIES,
  type ExpenseDTO,
  isBudgetOfficer,
  MEMBER_STATUSES,
  REGULATION_CATEGORIES,
  STAFF_LOG_TYPES,
} from './src/shared/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '20mb' }));

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeDesignation(input: string): string {
  const trimmed = (input || '').trim();
  if (trimmed.toLowerCase() === 'event cordinator') {
    return 'Event Coordinator';
  }
  return trimmed;
}

function normalizeMemberStatus(input: string): string {
  const trimmed = (input || '').trim();
  const matched = MEMBER_STATUSES.find(
    (st) => st.toLowerCase() === trimmed.toLowerCase()
  );
  return matched ?? trimmed;
}

function redactExpensesForMember(list: ExpenseDTO[]): ExpenseDTO[] {
  return list
    .filter((e) => Boolean(e.receiptImage))
    .map((e) => ({
      ...e,
      memberName: 'Squad Receipt',
      memberRank: '',
      memberServiceNumber: '',
      memberDesignation: '',
      category: '',
      description: '',
      reviewerId: null,
      reviewerName: null,
      reviewNote: null,
      reviewedAt: null,
      isFlagged: false,
      flagReason: null,
    }));
}

function redactDashboardForMember(
  summary: DashboardSummaryDTO,
  canSeeLeave: boolean
): DashboardSummaryDTO {
  return {
    ...summary,
    activeStaffCount: canSeeLeave ? summary.activeStaffCount : summary.staffTotal,
    totalAllocatedThreeMonthCents: 0,
    totalApprovedThreeMonthCents: 0,
    totalPendingThreeMonthCents: 0,
    remainingThreeMonthCents: 0,
    totalPendingCurrentMonthCents: 0,
    remainingMonthlyCents: 0,
    totalPendingAllTimeCents: 0,
    remainingAllTimeCents: 0,
    pendingApprovalCount: 0,
    pendingContributionCount: 0,
    flaggedExpenseCount: 0,
    pieChartSlices: [],
    monthlyBreakdown: [],
    recentPendingExpenses: [],
    pendingBudgetContributions: [],
    upcomingEvents: summary.upcomingEvents.map((ev) => ({
      ...ev,
      estimatedBudgetCents: 0,
    })),
  };
}

function validateOptionalImageDataUrl(input: unknown): string | null | undefined {
  if (input === undefined) return undefined;
  if (input === null || input === '') return null;
  if (typeof input !== 'string') {
    throw new Error('Invalid image payload.');
  }
  if (!/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(input)) {
    throw new Error('Image must be a valid PNG, JPEG, WebP, or GIF upload.');
  }
  if (input.length > 6 * 1024 * 1024) {
    throw new Error('Uploaded image exceeds maximum size limit.');
  }
  return input;
}

function validateImagePhotosArray(input: unknown): string[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input)) {
    throw new Error('Photos must be provided as an array of images.');
  }
  if (input.length > 8) {
    throw new Error('Maximum of 8 completed event pictures allowed per report.');
  }
  const validated: string[] = [];
  for (const item of input) {
    const valid = validateOptionalImageDataUrl(item);
    if (valid) {
      validated.push(valid);
    }
  }
  return validated;
}

function validateOptionalDocumentUpload(input: {
  documentName?: unknown;
  documentData?: unknown;
}): {
  documentName?: string | null;
  documentMimeType?: string | null;
  documentData?: string | null;
} {
  if (input.documentData === undefined) {
    return {};
  }
  if (input.documentData === null || input.documentData === '') {
    return {
      documentName: null,
      documentMimeType: null,
      documentData: null,
    };
  }
  if (typeof input.documentData !== 'string') {
    throw new Error('Invalid document upload payload.');
  }
  const match = input.documentData.match(
    /^data:(application\/pdf|text\/plain|image\/(?:png|jpeg|jpg|webp));base64,[A-Za-z0-9+/=]+$/
  );
  if (!match) {
    throw new Error(
      'Document must be a valid PDF, TXT, PNG, JPEG, or WebP file.'
    );
  }
  if (input.documentData.length > 10 * 1024 * 1024) {
    throw new Error('Uploaded regulation document exceeds 10 MB limit.');
  }
  const cleanName =
    typeof input.documentName === 'string' && input.documentName.trim()
      ? input.documentName.trim().slice(0, 140)
      : 'regulation-document';
  return {
    documentName: cleanName,
    documentMimeType: match[1],
    documentData: input.documentData,
  };
}

// ---------- Auth & Bootstrap Routes ----------

app.get('/api/auth/bootstrap-status', async (_req, res) => {
  try {
    const claimed = await hasClaimedCommander();
    res.json({ needsCommanderSetup: !claimed });
  } catch (error: any) {
    console.error('Bootstrap status check failed:', error);
    res.status(500).json({ error: error.message || 'Failed to check portal setup status' });
  }
});

app.post('/api/auth/claim-admin', async (req, res) => {
  try {
    const { name, rank, serviceNumber, loginId, password, email } = req.body ?? {};
    if (
      typeof name !== 'string' ||
      typeof rank !== 'string' ||
      typeof serviceNumber !== 'string' ||
      typeof loginId !== 'string' ||
      typeof password !== 'string' ||
      name.trim().length < 2 ||
      rank.trim().length < 2 ||
      serviceNumber.trim().length < 2 ||
      loginId.trim().length < 3 ||
      password.length < 6
    ) {
      return res.status(400).json({
        error:
          'Please provide valid name, rank, service number, login ID (min 3 chars), and password (min 6 chars).',
      });
    }

    const commander = await claimInitialCommander({
      name,
      rank,
      serviceNumber,
      loginId,
      password,
      email: typeof email === 'string' ? email : undefined,
    });

    if (!commander) {
      return res.status(409).json({
        error:
          'Commander account has already been claimed. Please sign in with your credentials.',
      });
    }

    await ensurePersistentSessionSecret();
    const token = signPortalToken({
      memberId: commander.id,
      loginId: commander.loginId,
      designation: commander.designation,
    });

    res.status(201).json({
      token,
      member: {
        id: commander.id,
        name: commander.name,
        rank: commander.rank,
        serviceNumber: commander.serviceNumber,
        designation: commander.designation,
        loginId: commander.loginId,
        email: commander.email,
        avatarImage: commander.avatarImage ?? null,
        status: commander.status,
      },
    });
  } catch (error: any) {
    console.error('Claim admin failed:', error);
    res.status(500).json({ error: error.message || 'Failed to initialize Commander account' });
  }
});

app.post('/api/auth/member-login', async (req, res) => {
  try {
    const { loginId, password } = req.body ?? {};
    if (
      typeof loginId !== 'string' ||
      typeof password !== 'string' ||
      !loginId.trim() ||
      !password
    ) {
      return res
        .status(400)
        .json({ error: 'Login ID and password are required.' });
    }

    const member = await getMemberByLoginId(loginId);
    if (!member) {
      return res.status(401).json({ error: 'Invalid Login ID or password.' });
    }

    if (member.passwordHash === 'UNCLAIMED') {
      return res.status(403).json({
        error:
          'This squad account does not have an active password yet. Contact your Commander, Deputy Commander, or Team Leader to set a password.',
      });
    }

    const valid = verifyPassword(password, member.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid Login ID or password.' });
    }

    await ensurePersistentSessionSecret();
    const token = signPortalToken({
      memberId: member.id,
      loginId: member.loginId,
      designation: member.designation,
    });

    res.json({
      token,
      member: {
        id: member.id,
        name: member.name,
        rank: member.rank,
        serviceNumber: member.serviceNumber,
        designation: member.designation,
        loginId: member.loginId,
        email: member.email,
        avatarImage: member.avatarImage ?? null,
        status: member.status,
      },
    });
  } catch (error: any) {
    console.error('Member login error:', error);
    res.status(500).json({ error: 'Login verification failed' });
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ member: req.member, authMode: req.authMode });
});

// ---------- Dashboard Route ----------

app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const summary = await getDashboardSummary();
    const canSeeLeave = canViewStaffLeave(req.member?.designation || '');
    const budgetAdmin = isBudgetOfficer(req.member?.designation || '');
    if (!budgetAdmin) {
      return res.json(redactDashboardForMember(summary, canSeeLeave));
    }
    if (!canSeeLeave) {
      summary.activeStaffCount = summary.staffTotal;
    }
    res.json(summary);
  } catch (error: any) {
    console.error('Dashboard fetch error:', error);
    res.status(500).json({ error: error.message || 'Failed to load dashboard' });
  }
});

app.get('/api/portal/sync', requireAuth, async (req: AuthRequest, res) => {
  try {
    const syncData = await getFullPortalSyncData();
    const designation = req.member?.designation || '';
    const canSeeLeave = canViewStaffLeave(designation);
    const canSeeStaffLogs = canViewStaffLogs(designation);
    const budgetAdmin = isBudgetOfficer(designation);

    const safeMembers = syncData.members.map((m) => ({
      ...m,
      status: canSeeLeave ? m.status : 'Restricted',
      totalApprovedCents: budgetAdmin ? m.totalApprovedCents : 0,
      pendingCount: budgetAdmin ? m.pendingCount : 0,
    }));

    const safeDashboard = budgetAdmin
      ? {
          ...syncData.dashboard,
          activeStaffCount: canSeeLeave
            ? syncData.dashboard.activeStaffCount
            : syncData.dashboard.staffTotal,
        }
      : redactDashboardForMember(syncData.dashboard, canSeeLeave);

    const safeExpenses = budgetAdmin
      ? syncData.expenses
      : redactExpensesForMember(syncData.expenses);
    const safeBudgets = budgetAdmin ? syncData.budgets : [];
    const safeEvents = budgetAdmin
      ? syncData.events
      : syncData.events.map((ev) => ({ ...ev, estimatedBudgetCents: 0 }));
    const safeAllEvents = budgetAdmin
      ? syncData.allEvents
      : syncData.allEvents.map((ev) => ({ ...ev, estimatedBudgetCents: 0 }));

    res.json({
      member: req.member,
      authMode: req.authMode,
      ...syncData,
      dashboard: safeDashboard,
      members: safeMembers,
      staffLogs: canSeeStaffLogs ? syncData.staffLogs : [],
      expenses: safeExpenses,
      budgets: safeBudgets,
      budgetContributions: budgetAdmin ? syncData.budgetContributions : [],
      events: safeEvents,
      allEvents: safeAllEvents,
    });
  } catch (error: any) {
    console.error('Portal sync error:', error);
    res.status(500).json({ error: error.message || 'Failed to synchronize squad data' });
  }
});

// ---------- Staff Management Routes (Commander, Deputy Commander, Team Leader) ----------

app.get('/api/members', requireAuth, async (req: AuthRequest, res) => {
  try {
    const search =
      typeof req.query.search === 'string' ? req.query.search : undefined;
    const members = await getAllMembers(search);
    const designation = req.member?.designation || '';
    const canSeeLeave = canViewStaffLeave(designation);
    const budgetAdmin = isBudgetOfficer(designation);
    const safeMembers = members.map((m) => ({
      ...m,
      status: canSeeLeave ? m.status : 'Restricted',
      totalApprovedCents: budgetAdmin ? m.totalApprovedCents : 0,
      pendingCount: budgetAdmin ? m.pendingCount : 0,
    }));
    res.json({ members: safeMembers });
  } catch (error: any) {
    console.error('Members fetch error:', error);
    res.status(500).json({ error: error.message || 'Failed to load squad members' });
  }
});

app.post(
  '/api/members',
  requireAuth,
  requireDesignation(['Commander', 'Deputy Commander', 'Team Leader']),
  async (req: AuthRequest, res) => {
    try {
      const {
        name,
        rank,
        serviceNumber,
        designation,
        loginId,
        password,
        email,
        avatarImage,
        status,
      } = req.body ?? {};

      const cleanDesignation = normalizeDesignation(String(designation || ''));

      if (
        typeof name !== 'string' ||
        typeof rank !== 'string' ||
        typeof serviceNumber !== 'string' ||
        typeof loginId !== 'string' ||
        typeof password !== 'string' ||
        name.trim().length < 2 ||
        rank.trim().length < 2 ||
        serviceNumber.trim().length < 2 ||
        loginId.trim().length < 3 ||
        password.length < 6
      ) {
        return res.status(400).json({
          error:
            'Name, rank, service number, login ID (min 3 chars), and password (min 6 chars) are required.',
        });
      }

      if (!DESIGNATIONS.includes(cleanDesignation as any)) {
        return res.status(400).json({ error: 'Invalid designation selected.' });
      }

      const validAvatar = validateOptionalImageDataUrl(avatarImage);
      const normalizedStatus =
        typeof status === 'string' && status.trim()
          ? normalizeMemberStatus(status)
          : 'Active';
      if (!MEMBER_STATUSES.includes(normalizedStatus as any)) {
        return res.status(400).json({ error: 'Invalid status selected.' });
      }
      const cleanStatus = normalizedStatus;

      const created = await createSquadMember({
        name,
        rank,
        serviceNumber,
        designation: cleanDesignation,
        loginId,
        password,
        email: typeof email === 'string' ? email : null,
        avatarImage: validAvatar ?? null,
        status: cleanStatus,
      });

      res.status(201).json({
        member: {
          id: created.id,
          name: created.name,
          rank: created.rank,
          serviceNumber: created.serviceNumber,
          designation: created.designation,
          loginId: created.loginId,
          email: created.email,
          avatarImage: created.avatarImage ?? null,
          status: created.status,
          hasPassword: true,
          totalApprovedCents: 0,
          pendingCount: 0,
          createdAt: created.createdAt.toISOString(),
        },
      });
    } catch (error: any) {
      console.error('Create member error:', error);
      const msg =
        error?.cause?.code === '23505'
          ? 'Service number or Login ID is already assigned to another member.'
          : error.message || 'Failed to add member';
      res.status(error?.cause?.code === '23505' ? 409 : 400).json({ error: msg });
    }
  }
);

app.patch(
  '/api/members/:id',
  requireAuth,
  requireDesignation(['Commander', 'Deputy Commander', 'Team Leader']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid member ID' });
      }
      const {
        name,
        rank,
        serviceNumber,
        designation,
        loginId,
        status,
        email,
        avatarImage,
      } = req.body ?? {};

      const cleanDesignation =
        designation !== undefined
          ? normalizeDesignation(String(designation))
          : undefined;
      if (
        cleanDesignation !== undefined &&
        !DESIGNATIONS.includes(cleanDesignation as any)
      ) {
        return res.status(400).json({ error: 'Invalid designation' });
      }
      const cleanStatus =
        status !== undefined
          ? normalizeMemberStatus(String(status))
          : undefined;
      if (cleanStatus !== undefined && !MEMBER_STATUSES.includes(cleanStatus as any)) {
        return res.status(400).json({ error: 'Invalid status' });
      }
      if (name !== undefined && (typeof name !== 'string' || name.trim().length < 2)) {
        return res.status(400).json({ error: 'Name must be at least 2 characters.' });
      }
      if (rank !== undefined && (typeof rank !== 'string' || rank.trim().length < 2)) {
        return res.status(400).json({ error: 'Rank must be at least 2 characters.' });
      }
      if (
        serviceNumber !== undefined &&
        (typeof serviceNumber !== 'string' || serviceNumber.trim().length < 2)
      ) {
        return res.status(400).json({ error: 'Valid service number is required.' });
      }
      if (
        loginId !== undefined &&
        (typeof loginId !== 'string' || loginId.trim().length < 3)
      ) {
        return res.status(400).json({ error: 'Login ID must be at least 3 characters.' });
      }

      const validAvatar = validateOptionalImageDataUrl(avatarImage);

      const updated = await updateSquadMember(id, {
        name,
        rank,
        serviceNumber,
        designation: cleanDesignation,
        loginId,
        status: cleanStatus,
        email,
        avatarImage: validAvatar,
      });

      if (!updated) {
        return res.status(404).json({ error: 'Member not found' });
      }
      res.json({ member: updated });
    } catch (error: any) {
      console.error('Update member error:', error);
      const msg =
        error?.cause?.code === '23505'
          ? 'Service number or Login ID is already assigned to another member.'
          : error.message || 'Failed to update member';
      res.status(error?.cause?.code === '23505' ? 409 : 400).json({ error: msg });
    }
  }
);

app.post(
  '/api/members/:id/reset-password',
  requireAuth,
  requireDesignation(['Commander', 'Deputy Commander', 'Team Leader']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { password } = req.body ?? {};
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid member ID' });
      }
      if (typeof password !== 'string' || password.length < 6) {
        return res
          .status(400)
          .json({ error: 'New password must be at least 6 characters.' });
      }
      const updated = await resetSquadMemberPassword(id, password);
      if (!updated) {
        return res.status(404).json({ error: 'Member not found' });
      }
      res.json({ success: true });
    } catch (error: any) {
      console.error('Reset password error:', error);
      res.status(500).json({ error: error.message || 'Failed to reset password' });
    }
  }
);

app.delete(
  '/api/members/:id',
  requireAuth,
  requireDesignation(['Commander', 'Deputy Commander', 'Team Leader']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid member ID' });
      }
      if (req.member && req.member.id === id) {
        return res
          .status(400)
          .json({ error: 'You cannot remove your own active account.' });
      }
      const deleted = await deleteSquadMember(id);
      if (!deleted) {
        return res.status(404).json({ error: 'Member not found' });
      }
      res.json({ success: true });
    } catch (error: any) {
      console.error('Delete member error:', error);
      res.status(500).json({ error: error.message || 'Failed to remove member' });
    }
  }
);

// ---------- Staff Logbook Routes (Commander, Deputy Commander, Team Leader) ----------

app.get(
  '/api/staff-logs',
  requireAuth,
  requireDesignation(['Commander', 'Deputy Commander', 'Team Leader']),
  async (req: AuthRequest, res) => {
    try {
      const memberIdParam = req.query.memberId;
      let memberId: number | undefined = undefined;
      if (typeof memberIdParam === 'string' && memberIdParam.trim() !== '') {
        const parsed = Number(memberIdParam);
        if (!Number.isInteger(parsed) || parsed <= 0) {
          return res.status(400).json({ error: 'Invalid member ID filter' });
        }
        memberId = parsed;
      }
      const logs = await getStaffLogsList(memberId);
      res.json({ logs });
    } catch (error: any) {
      console.error('Staff logs fetch error:', error);
      res.status(500).json({ error: error.message || 'Failed to load staff logs' });
    }
  }
);

app.post(
  '/api/staff-logs',
  requireAuth,
  requireDesignation(['Commander', 'Deputy Commander', 'Team Leader']),
  async (req: AuthRequest, res) => {
    try {
      if (!req.member) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      const { memberId, logType, title, details, logDate } = req.body ?? {};
      const parsedMemberId = Number(memberId);

      if (
        !Number.isInteger(parsedMemberId) ||
        parsedMemberId <= 0 ||
        typeof title !== 'string' ||
        title.trim().length < 2 ||
        typeof details !== 'string' ||
        details.trim().length < 2 ||
        typeof logDate !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(logDate)
      ) {
        return res.status(400).json({
          error:
            'Valid staff member, log title, details, and YYYY-MM-DD date are required.',
        });
      }

      const cleanType =
        typeof logType === 'string' && STAFF_LOG_TYPES.includes(logType as any)
          ? logType
          : 'General';

      const targetMember = await getMemberById(parsedMemberId);
      if (!targetMember) {
        return res.status(404).json({ error: 'Staff member not found' });
      }

      const created = await createStaffLog({
        memberId: parsedMemberId,
        authorId: req.member.id,
        logType: cleanType,
        title,
        details,
        logDate,
      });

      res.status(201).json({ log: created });
    } catch (error: any) {
      console.error('Create staff log error:', error);
      res.status(500).json({ error: error.message || 'Failed to create staff log' });
    }
  }
);

app.patch(
  '/api/staff-logs/:id',
  requireAuth,
  requireDesignation(['Commander', 'Deputy Commander', 'Team Leader']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid staff log ID' });
      }
      const { logType, title, details, logDate } = req.body ?? {};

      if (logType !== undefined && !STAFF_LOG_TYPES.includes(logType as any)) {
        return res.status(400).json({ error: 'Invalid staff log type' });
      }
      if (title !== undefined && (typeof title !== 'string' || title.trim().length < 2)) {
        return res.status(400).json({ error: 'Title must be at least 2 characters.' });
      }
      if (details !== undefined && (typeof details !== 'string' || details.trim().length < 2)) {
        return res.status(400).json({ error: 'Details must be at least 2 characters.' });
      }
      if (
        logDate !== undefined &&
        (typeof logDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(logDate))
      ) {
        return res.status(400).json({ error: 'Invalid log date (YYYY-MM-DD).' });
      }

      const updated = await updateStaffLog(id, {
        logType,
        title,
        details,
        logDate,
      });
      if (!updated) {
        return res.status(404).json({ error: 'Staff log not found' });
      }
      res.json({ log: updated });
    } catch (error: any) {
      console.error('Update staff log error:', error);
      res.status(500).json({ error: error.message || 'Failed to update staff log' });
    }
  }
);

app.delete(
  '/api/staff-logs/:id',
  requireAuth,
  requireDesignation(['Commander', 'Deputy Commander', 'Team Leader']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid staff log ID' });
      }
      const deleted = await deleteStaffLog(id);
      if (!deleted) {
        return res.status(404).json({ error: 'Staff log not found' });
      }
      res.json({ success: true });
    } catch (error: any) {
      console.error('Delete staff log error:', error);
      res.status(500).json({ error: error.message || 'Failed to delete staff log' });
    }
  }
);

// ---------- Expense & Oversight Log Routes ----------

app.get('/api/expenses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const budgetAdmin = isBudgetOfficer(req.member?.designation || '');
    const status =
      budgetAdmin && typeof req.query.status === 'string'
        ? req.query.status
        : undefined;
    const category =
      budgetAdmin && typeof req.query.category === 'string'
        ? req.query.category
        : undefined;
    const threeMonthsOnly = budgetAdmin && req.query.threeMonthsOnly === 'true';

    const list = await getExpensesList({
      status,
      category,
      threeMonthsOnly,
    });
    res.json({
      expenses: budgetAdmin ? list : redactExpensesForMember(list),
    });
  } catch (error: any) {
    console.error('Expenses fetch error:', error);
    res.status(500).json({ error: error.message || 'Failed to load expenses' });
  }
});

app.post('/api/expenses', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.member) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const {
      title,
      category,
      amountAmount,
      amountDollars,
      expenseDate,
      description,
      receiptImage,
    } = req.body ?? {};
    const parsedAmount = Number(amountAmount ?? amountDollars);

    if (
      typeof title !== 'string' ||
      title.trim().length < 2 ||
      typeof category !== 'string' ||
      !EXPENSE_CATEGORIES.includes(category as any) ||
      !Number.isFinite(parsedAmount) ||
      parsedAmount <= 0 ||
      typeof expenseDate !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)
    ) {
      return res.status(400).json({
        error:
          'Valid title, category (Event or SORC Budget), positive MVR amount, and YYYY-MM-DD date are required.',
      });
    }

    const validReceipt = validateOptionalImageDataUrl(receiptImage);
    const amountCents = Math.round(parsedAmount * 100);
    const created = await createExpenseRequest({
      memberId: req.member.id,
      title,
      category,
      amountCents,
      expenseDate,
      description: typeof description === 'string' ? description : '',
      receiptImage: validReceipt ?? null,
    });

    res.status(201).json({ expense: created });
  } catch (error: any) {
    console.error('Create expense error:', error);
    res.status(400).json({ error: error.message || 'Failed to submit expense' });
  }
});

app.patch(
  '/api/expenses/:id',
  requireAuth,
  requireDesignation(['Budget Officer']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid expense ID' });
      }
      const {
        title,
        category,
        amountAmount,
        amountDollars,
        expenseDate,
        description,
        status,
        reviewNote,
        receiptImage,
      } = req.body ?? {};

      if (
        title !== undefined &&
        (typeof title !== 'string' || title.trim().length < 2)
      ) {
        return res
          .status(400)
          .json({ error: 'Expense title must be at least 2 characters.' });
      }
      if (description !== undefined && typeof description !== 'string') {
        return res.status(400).json({ error: 'Invalid description value.' });
      }
      if (
        reviewNote !== undefined &&
        reviewNote !== null &&
        typeof reviewNote !== 'string'
      ) {
        return res.status(400).json({ error: 'Invalid review note value.' });
      }
      if (
        category !== undefined &&
        !EXPENSE_CATEGORIES.includes(category as any)
      ) {
        return res.status(400).json({ error: 'Invalid category.' });
      }
      if (
        status !== undefined &&
        !['Pending', 'Approved', 'Rejected'].includes(status)
      ) {
        return res.status(400).json({ error: 'Invalid status.' });
      }
      if (
        expenseDate !== undefined &&
        (typeof expenseDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(expenseDate))
      ) {
        return res.status(400).json({ error: 'Invalid date format (YYYY-MM-DD).' });
      }

      let amountCents: number | undefined = undefined;
      if (amountAmount !== undefined || amountDollars !== undefined) {
        const parsed = Number(amountAmount ?? amountDollars);
        if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 20_000_000) {
          return res.status(400).json({
            error: 'Amount must be between 0.01 and 20,000,000 MVR.',
          });
        }
        amountCents = Math.round(parsed * 100);
      }

      const validReceipt = validateOptionalImageDataUrl(receiptImage);

      const updated = await updateExpenseLog(id, {
        title,
        category,
        amountCents,
        expenseDate,
        description,
        status,
        reviewNote,
        receiptImage: validReceipt,
      });

      if (!updated) {
        return res.status(404).json({ error: 'Expense log not found' });
      }
      res.json({ expense: updated });
    } catch (error: any) {
      console.error('Edit expense error:', error);
      res.status(400).json({ error: error.message || 'Failed to update expense log' });
    }
  }
);

app.delete(
  '/api/expenses/:id',
  requireAuth,
  requireDesignation(['Budget Officer']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid expense ID' });
      }
      const deleted = await deleteExpenseLog(id);
      if (!deleted) {
        return res.status(404).json({ error: 'Expense log not found' });
      }
      res.json({ success: true });
    } catch (error: any) {
      console.error('Delete expense error:', error);
      res.status(500).json({ error: error.message || 'Failed to delete expense log' });
    }
  }
);

app.patch(
  '/api/expenses/:id/review',
  requireAuth,
  requireDesignation(['Budget Officer']),
  async (req: AuthRequest, res) => {
    try {
      if (!req.member) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid expense ID' });
      }
      const { decision, reviewNote } = req.body ?? {};
      if (decision !== 'Approved' && decision !== 'Rejected') {
        return res
          .status(400)
          .json({ error: 'Decision must be Approved or Rejected.' });
      }

      const updated = await reviewExpenseRequest(
        id,
        req.member.id,
        decision,
        typeof reviewNote === 'string' ? reviewNote : undefined
      );

      if (!updated) {
        return res.status(404).json({ error: 'Expense request not found' });
      }
      res.json({ expense: updated });
    } catch (error: any) {
      console.error('Review expense error:', error);
      res.status(500).json({ error: error.message || 'Failed to review expense' });
    }
  }
);

// ---------- Budget Allocation Routes ----------

app.get(
  '/api/budgets',
  requireAuth,
  requireDesignation(['Budget Officer']),
  async (_req: AuthRequest, res) => {
    try {
      const budgets = await getBudgetAllocationsList();
      res.json({ budgets });
    } catch (error: any) {
      console.error('Budgets fetch error:', error);
      res.status(500).json({ error: error.message || 'Failed to fetch budgets' });
    }
  }
);

app.put(
  '/api/budgets',
  requireAuth,
  requireDesignation(['Budget Officer']),
  async (req: AuthRequest, res) => {
    try {
      const {
        category,
        threeMonthBudgetMvr,
        threeMonthBudgetDollars,
        monthlyBudgetMvr,
        allTimeBudgetMvr,
      } = req.body ?? {};

      if (
        typeof category !== 'string' ||
        !EXPENSE_CATEGORIES.includes(category as any)
      ) {
        return res.status(400).json({
          error: 'Valid category is required.',
        });
      }

      const rawThreeMonth = threeMonthBudgetMvr ?? threeMonthBudgetDollars;
      const updates: {
        threeMonthBudgetCents?: number;
        monthlyBudgetCents?: number;
        allTimeBudgetCents?: number;
      } = {};

      if (rawThreeMonth !== undefined) {
        const parsed = Number(rawThreeMonth);
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 20_000_000) {
          return res.status(400).json({
            error: '3-month MVR budget must be between 0 and 20,000,000 MVR.',
          });
        }
        updates.threeMonthBudgetCents = Math.round(parsed * 100);
      }

      if (monthlyBudgetMvr !== undefined) {
        const parsed = Number(monthlyBudgetMvr);
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 20_000_000) {
          return res.status(400).json({
            error: 'Monthly MVR budget must be between 0 and 20,000,000 MVR.',
          });
        }
        updates.monthlyBudgetCents = Math.round(parsed * 100);
      }

      if (allTimeBudgetMvr !== undefined) {
        const parsed = Number(allTimeBudgetMvr);
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 20_000_000) {
          return res.status(400).json({
            error: 'All-time MVR budget must be between 0 and 20,000,000 MVR.',
          });
        }
        updates.allTimeBudgetCents = Math.round(parsed * 100);
      }

      if (
        updates.threeMonthBudgetCents === undefined &&
        updates.monthlyBudgetCents === undefined &&
        updates.allTimeBudgetCents === undefined
      ) {
        return res.status(400).json({
          error: 'At least one non-negative MVR budget amount is required.',
        });
      }

      const updated = await upsertBudgetAllocation(category, updates);
      res.json({ budget: updated });
    } catch (error: any) {
      console.error('Update budget error:', error);
      res.status(500).json({ error: error.message || 'Failed to update budget' });
    }
  }
);

// ---------- Staff Budget Contributions & Member Budget Receipt Routes ----------

app.get(
  '/api/budget-contributions',
  requireAuth,
  requireDesignation(['Budget Officer']),
  async (_req: AuthRequest, res) => {
    try {
      const contributions = await getBudgetContributionsList();
      res.json({ contributions });
    } catch (error: any) {
      console.error('Budget contributions fetch error:', error);
      res
        .status(500)
        .json({ error: error.message || 'Failed to load budget contributions' });
    }
  }
);

app.post(
  '/api/budget-contributions',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      if (!req.member) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      const {
        memberId,
        category,
        amountMvr,
        contributionDate,
        note,
        receiptImage,
        addToBudgetTotals,
      } = req.body ?? {};

      const parsedMemberId = Number(memberId ?? req.member.id);
      const parsedAmount = Number(amountMvr);

      if (
        !Number.isInteger(parsedMemberId) ||
        parsedMemberId <= 0 ||
        typeof category !== 'string' ||
        !EXPENSE_CATEGORIES.includes(category as any) ||
        !Number.isFinite(parsedAmount) ||
        parsedAmount <= 0 ||
        parsedAmount > 20_000_000 ||
        typeof contributionDate !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(contributionDate)
      ) {
        return res.status(400).json({
          error:
            'Valid staff member, category, positive MVR amount, and YYYY-MM-DD date are required.',
        });
      }

      const targetMember = await getMemberById(parsedMemberId);
      if (!targetMember) {
        return res.status(404).json({ error: 'Selected staff member not found.' });
      }

      const budgetAdmin = isBudgetOfficer(req.member.designation);
      const validReceipt = validateOptionalImageDataUrl(receiptImage);
      if (!budgetAdmin && !validReceipt) {
        return res.status(400).json({
          error:
            'Please attach a receipt image when uploading a receipt to the budget.',
        });
      }

      const created = await createBudgetContribution({
        memberId: parsedMemberId,
        category,
        amountCents: Math.round(parsedAmount * 100),
        contributionDate,
        note: typeof note === 'string' ? note : '',
        receiptImage: validReceipt ?? null,
        status: budgetAdmin ? 'Approved' : 'Pending',
        addToBudgetTotals: budgetAdmin ? addToBudgetTotals !== false : false,
        recordedById: req.member.id,
      });

      res.status(201).json({ contribution: created });
    } catch (error: any) {
      console.error('Create budget contribution error:', error);
      res
        .status(400)
        .json({ error: error.message || 'Failed to upload staff budget contribution' });
    }
  }
);

app.patch(
  '/api/budget-contributions/:id/review',
  requireAuth,
  requireDesignation(['Budget Officer']),
  async (req: AuthRequest, res) => {
    try {
      if (!req.member) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid contribution ID' });
      }
      const { decision, reviewNote } = req.body ?? {};
      if (decision !== 'Approved' && decision !== 'Rejected') {
        return res
          .status(400)
          .json({ error: 'Decision must be Approved or Rejected.' });
      }

      const updated = await reviewBudgetContribution(
        id,
        req.member.id,
        decision,
        typeof reviewNote === 'string' ? reviewNote : undefined
      );
      if (!updated) {
        return res.status(404).json({ error: 'Budget contribution not found' });
      }
      res.json({ contribution: updated });
    } catch (error: any) {
      console.error('Review budget contribution error:', error);
      res
        .status(400)
        .json({ error: error.message || 'Failed to review budget contribution' });
    }
  }
);

app.delete(
  '/api/budget-contributions/:id',
  requireAuth,
  requireDesignation(['Budget Officer']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid contribution ID' });
      }
      const deleted = await deleteBudgetContribution(id);
      if (!deleted) {
        return res.status(404).json({ error: 'Budget contribution not found' });
      }
      res.json({ success: true });
    } catch (error: any) {
      console.error('Delete budget contribution error:', error);
      res
        .status(500)
        .json({ error: error.message || 'Failed to remove budget contribution' });
    }
  }
);

// ---------- Upcoming Events Routes ----------

app.get('/api/events', requireAuth, async (req: AuthRequest, res) => {
  try {
    const events = await getUpcomingEventsList();
    const budgetAdmin = isBudgetOfficer(req.member?.designation || '');
    res.json({
      events: budgetAdmin
        ? events
        : events.map((ev) => ({ ...ev, estimatedBudgetCents: 0 })),
    });
  } catch (error: any) {
    console.error('Events fetch error:', error);
    res.status(500).json({ error: error.message || 'Failed to load events' });
  }
});

app.post(
  '/api/events',
  requireAuth,
  requireDesignation([
    'Commander',
    'Deputy Commander',
    'Team Leader',
    'Event Coordinator',
  ]),
  async (req: AuthRequest, res) => {
    try {
      const {
        title,
        eventDate,
        eventTime,
        location,
        coordinatorId,
        estimatedBudgetMvr,
        estimatedBudgetDollars,
        description,
        priority,
      } = req.body ?? {};

      if (
        typeof title !== 'string' ||
        title.trim().length < 2 ||
        typeof eventDate !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(eventDate) ||
        typeof location !== 'string' ||
        location.trim().length < 2
      ) {
        return res.status(400).json({
          error: 'Event title, date (YYYY-MM-DD), and location are required.',
        });
      }

      const validPriority =
        priority === 'High' || priority === 'Critical' ? priority : 'Standard';
      const budgetAdmin = isBudgetOfficer(req.member?.designation || '');

      const created = await createSquadEvent({
        title,
        eventDate,
        eventTime: typeof eventTime === 'string' ? eventTime : '09:00',
        location,
        coordinatorId:
          coordinatorId && Number.isInteger(Number(coordinatorId))
            ? Number(coordinatorId)
            : req.member?.id ?? null,
        estimatedBudgetCents: budgetAdmin
          ? Math.max(
              0,
              Math.round(
                (Number(estimatedBudgetMvr ?? estimatedBudgetDollars) || 0) * 100
              )
            )
          : 0,
        description: typeof description === 'string' ? description : '',
        priority: validPriority,
      });

      res.status(201).json({ event: created });
    } catch (error: any) {
      console.error('Create event error:', error);
      res.status(500).json({ error: error.message || 'Failed to schedule event' });
    }
  }
);

app.patch(
  '/api/events/:id',
  requireAuth,
  requireDesignation([
    'Commander',
    'Deputy Commander',
    'Team Leader',
    'Event Coordinator',
  ]),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid event ID' });
      }
      const {
        title,
        eventDate,
        eventTime,
        location,
        coordinatorId,
        estimatedBudgetMvr,
        estimatedBudgetDollars,
        description,
        priority,
      } = req.body ?? {};

      if (
        eventDate !== undefined &&
        (typeof eventDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate))
      ) {
        return res.status(400).json({ error: 'Invalid event date (YYYY-MM-DD).' });
      }

      const validPriority =
        priority === 'High' || priority === 'Critical' || priority === 'Standard'
          ? priority
          : undefined;
      const budgetAdmin = isBudgetOfficer(req.member?.designation || '');

      const updated = await updateSquadEvent(id, {
        title,
        eventDate,
        eventTime,
        location,
        coordinatorId:
          coordinatorId !== undefined
            ? coordinatorId
              ? Number(coordinatorId)
              : null
            : undefined,
        estimatedBudgetCents:
          budgetAdmin &&
          (estimatedBudgetMvr !== undefined || estimatedBudgetDollars !== undefined)
            ? Math.max(
                0,
                Math.round(
                  (Number(estimatedBudgetMvr ?? estimatedBudgetDollars) || 0) * 100
                )
              )
            : undefined,
        description,
        priority: validPriority,
      });

      if (!updated) {
        return res.status(404).json({ error: 'Event not found' });
      }
      res.json({
        event: budgetAdmin ? updated : { ...updated, estimatedBudgetCents: 0 },
      });
    } catch (error: any) {
      console.error('Update event error:', error);
      res.status(500).json({ error: error.message || 'Failed to update event' });
    }
  }
);

app.patch(
  '/api/events/:id/budget',
  requireAuth,
  requireDesignation(['Budget Officer']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid event ID' });
      }
      const { estimatedBudgetMvr, estimatedBudgetDollars } = req.body ?? {};
      const parsed = Number(estimatedBudgetMvr ?? estimatedBudgetDollars);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 20_000_000) {
        return res.status(400).json({
          error: 'Estimated budget must be between 0 and 20,000,000 MVR.',
        });
      }
      const updated = await updateSquadEventBudget(id, Math.round(parsed * 100));
      if (!updated) {
        return res.status(404).json({ error: 'Event not found' });
      }
      res.json({ event: updated });
    } catch (error: any) {
      console.error('Update event budget error:', error);
      res
        .status(500)
        .json({ error: error.message || 'Failed to update event budget' });
    }
  }
);

app.delete(
  '/api/events/:id',
  requireAuth,
  requireDesignation([
    'Commander',
    'Deputy Commander',
    'Team Leader',
    'Event Coordinator',
  ]),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid event ID' });
      }
      const deleted = await deleteSquadEvent(id);
      if (!deleted) {
        return res.status(404).json({ error: 'Event not found' });
      }
      res.json({ success: true });
    } catch (error: any) {
      console.error('Delete event error:', error);
      res.status(500).json({ error: error.message || 'Failed to delete event' });
    }
  }
);

// ---------- Event After-Review Reports Routes ----------

app.get('/api/event-reviews', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const reviews = await getEventReviewReportsList();
    res.json({ reviews });
  } catch (error: any) {
    console.error('Event reviews fetch error:', error);
    res.status(500).json({ error: error.message || 'Failed to load after-review reports' });
  }
});

app.post(
  '/api/event-reviews',
  requireAuth,
  requireDesignation([
    'Commander',
    'Deputy Commander',
    'Team Leader',
    'Event Coordinator',
  ]),
  async (req: AuthRequest, res) => {
    try {
      if (!req.member) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      const {
        eventId,
        eventTitle,
        eventDate,
        location,
        reportSummary,
        lessonsLearned,
        photos,
      } = req.body ?? {};

      if (
        typeof eventTitle !== 'string' ||
        eventTitle.trim().length < 2 ||
        typeof eventDate !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(eventDate) ||
        typeof reportSummary !== 'string' ||
        reportSummary.trim().length < 4
      ) {
        return res.status(400).json({
          error:
            'Event title, date (YYYY-MM-DD), and written after-review report are required.',
        });
      }

      const validPhotos = validateImagePhotosArray(photos);
      const parsedEventId =
        eventId && Number.isInteger(Number(eventId)) && Number(eventId) > 0
          ? Number(eventId)
          : null;

      const created = await createEventReviewReport({
        eventId: parsedEventId,
        eventTitle,
        eventDate,
        location: typeof location === 'string' ? location : '',
        reportSummary,
        lessonsLearned: typeof lessonsLearned === 'string' ? lessonsLearned : '',
        photos: validPhotos,
        authorId: req.member.id,
      });

      res.status(201).json({ review: created });
    } catch (error: any) {
      console.error('Create event review error:', error);
      res.status(400).json({ error: error.message || 'Failed to save after-review report' });
    }
  }
);

app.patch(
  '/api/event-reviews/:id',
  requireAuth,
  requireDesignation([
    'Commander',
    'Deputy Commander',
    'Team Leader',
    'Event Coordinator',
  ]),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid after-review report ID' });
      }
      const {
        eventId,
        eventTitle,
        eventDate,
        location,
        reportSummary,
        lessonsLearned,
        photos,
      } = req.body ?? {};

      if (
        eventTitle !== undefined &&
        (typeof eventTitle !== 'string' || eventTitle.trim().length < 2)
      ) {
        return res.status(400).json({ error: 'Event title must be at least 2 characters.' });
      }
      if (
        eventDate !== undefined &&
        (typeof eventDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate))
      ) {
        return res.status(400).json({ error: 'Invalid event date (YYYY-MM-DD).' });
      }
      if (
        reportSummary !== undefined &&
        (typeof reportSummary !== 'string' || reportSummary.trim().length < 4)
      ) {
        return res.status(400).json({ error: 'Review report must be at least 4 characters.' });
      }

      const validPhotos =
        photos !== undefined ? validateImagePhotosArray(photos) : undefined;

      const updated = await updateEventReviewReport(id, {
        eventId:
          eventId !== undefined
            ? eventId && Number.isInteger(Number(eventId))
              ? Number(eventId)
              : null
            : undefined,
        eventTitle,
        eventDate,
        location,
        reportSummary,
        lessonsLearned,
        photos: validPhotos,
      });

      if (!updated) {
        return res.status(404).json({ error: 'After-review report not found' });
      }
      res.json({ review: updated });
    } catch (error: any) {
      console.error('Update event review error:', error);
      res.status(400).json({ error: error.message || 'Failed to update after-review report' });
    }
  }
);

app.delete(
  '/api/event-reviews/:id',
  requireAuth,
  requireDesignation([
    'Commander',
    'Deputy Commander',
    'Team Leader',
    'Event Coordinator',
  ]),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid after-review report ID' });
      }
      const deleted = await deleteEventReviewReport(id);
      if (!deleted) {
        return res.status(404).json({ error: 'After-review report not found' });
      }
      res.json({ success: true });
    } catch (error: any) {
      console.error('Delete event review error:', error);
      res.status(500).json({ error: error.message || 'Failed to delete after-review report' });
    }
  }
);

// ---------- Regulations & Laws Routes ----------

app.get('/api/regulations', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const items = await getRegulationsList();
    res.json({ regulations: items });
  } catch (error: any) {
    console.error('Regulations fetch error:', error);
    res.status(500).json({ error: error.message || 'Failed to load regulations' });
  }
});

app.post(
  '/api/regulations',
  requireAuth,
  requireDesignation(['Commander', 'Deputy Commander', 'Team Leader']),
  async (req: AuthRequest, res) => {
    try {
      if (!req.member) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      const {
        title,
        category,
        referenceCode,
        effectiveDate,
        summary,
        documentName,
        documentData,
      } = req.body ?? {};

      if (
        typeof title !== 'string' ||
        title.trim().length < 2 ||
        typeof effectiveDate !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate) ||
        typeof summary !== 'string' ||
        summary.trim().length < 4
      ) {
        return res.status(400).json({
          error:
            'Regulation title, effective date (YYYY-MM-DD), and summary/details are required.',
        });
      }

      const cleanCategory =
        typeof category === 'string' && REGULATION_CATEGORIES.includes(category as any)
          ? category
          : 'Squadron Policy';

      const docUpload = validateOptionalDocumentUpload({
        documentName,
        documentData,
      });

      const created = await createRegulation({
        title,
        category: cleanCategory,
        referenceCode: typeof referenceCode === 'string' ? referenceCode : '',
        effectiveDate,
        summary,
        documentName: docUpload.documentName ?? null,
        documentMimeType: docUpload.documentMimeType ?? null,
        documentData: docUpload.documentData ?? null,
        uploadedById: req.member.id,
      });

      res.status(201).json({ regulation: created });
    } catch (error: any) {
      console.error('Create regulation error:', error);
      res.status(400).json({ error: error.message || 'Failed to upload regulation' });
    }
  }
);

app.patch(
  '/api/regulations/:id',
  requireAuth,
  requireDesignation(['Commander', 'Deputy Commander', 'Team Leader']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid regulation ID' });
      }
      const {
        title,
        category,
        referenceCode,
        effectiveDate,
        summary,
        documentName,
        documentData,
      } = req.body ?? {};

      if (
        title !== undefined &&
        (typeof title !== 'string' || title.trim().length < 2)
      ) {
        return res.status(400).json({ error: 'Title must be at least 2 characters.' });
      }
      if (
        category !== undefined &&
        !REGULATION_CATEGORIES.includes(category as any)
      ) {
        return res.status(400).json({ error: 'Invalid regulation category.' });
      }
      if (
        effectiveDate !== undefined &&
        (typeof effectiveDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate))
      ) {
        return res.status(400).json({ error: 'Invalid effective date (YYYY-MM-DD).' });
      }
      if (
        summary !== undefined &&
        (typeof summary !== 'string' || summary.trim().length < 4)
      ) {
        return res.status(400).json({ error: 'Summary must be at least 4 characters.' });
      }

      const docUpload = validateOptionalDocumentUpload({
        documentName,
        documentData,
      });

      const updated = await updateRegulation(id, {
        title,
        category,
        referenceCode,
        effectiveDate,
        summary,
        ...docUpload,
      });
      if (!updated) {
        return res.status(404).json({ error: 'Regulation not found' });
      }
      res.json({ regulation: updated });
    } catch (error: any) {
      console.error('Update regulation error:', error);
      res.status(400).json({ error: error.message || 'Failed to update regulation' });
    }
  }
);

app.delete(
  '/api/regulations/:id',
  requireAuth,
  requireDesignation(['Commander', 'Deputy Commander', 'Team Leader']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid regulation ID' });
      }
      const deleted = await deleteRegulation(id);
      if (!deleted) {
        return res.status(404).json({ error: 'Regulation not found' });
      }
      res.json({ success: true });
    } catch (error: any) {
      console.error('Delete regulation error:', error);
      res.status(500).json({ error: error.message || 'Failed to delete regulation' });
    }
  }
);

// ---------- Briefing Video Generation (gemini-omni-1.2-flash via Interactions API) ----------

app.post(
  '/api/ai/generate-briefing-video',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      const { prompt, aspectRatio } = req.body ?? {};
      if (typeof prompt !== 'string' || prompt.trim().length < 8) {
        return res.status(400).json({
          error: 'Please enter a descriptive briefing video prompt (at least 8 characters).',
        });
      }
      const chosenAspect: '16:9' | '9:16' =
        aspectRatio === '9:16' ? '9:16' : '16:9';

      const ai = getGeminiClient();

      const interaction = await ai.interactions.create(
        {
          model: 'gemini-omni-1.2-flash',
          input: prompt.trim(),
          background: false,
          store: false,
          stream: false,
          response_format: {
            type: 'video',
            aspect_ratio: chosenAspect,
            duration: '6s',
            resolution: '720p',
          },
        },
        { timeout: 300000 }
      );

      const videoPart = interaction.output_video;
      if (!videoPart || (!videoPart.data && !videoPart.uri)) {
        return res
          .status(502)
          .json({ error: 'Video generation returned no playable media.' });
      }

      const mimeType = videoPart.mime_type || 'video/mp4';
      const videoUrl = videoPart.data
        ? `data:${mimeType};base64,${videoPart.data}`
        : videoPart.uri;

      res.json({
        videoUrl,
        mimeType,
        aspectRatio: chosenAspect,
      });
    } catch (error: any) {
      console.error('Briefing video generation error:', error);
      const status = error?.status === 403 || error?.status === 429 ? error.status : 500;
      const message =
        error?.status === 403 || error?.status === 429
          ? 'Briefing video generation uses gemini-omni-1.2-flash, which requires a billing-enabled Gemini API key in Settings > Secrets.'
          : error?.message || 'Briefing video generation failed.';
      res.status(status).json({ error: message });
    }
  }
);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Return structured JSON 404 for unknown API routes rather than falling through to SPA HTML
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

// ---------- Vite / Static Serving ----------

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SEAGULL Portal running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
