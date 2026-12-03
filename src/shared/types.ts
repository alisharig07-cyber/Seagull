export const DESIGNATIONS = [
  'Commander',
  'Deputy Commander',
  'Team Leader',
  'Budget Officer',
  'Event Coordinator',
  'Member',
] as const;

export type Designation = (typeof DESIGNATIONS)[number];

export const EXPENSE_CATEGORIES = [
  'Event',
  'SORC Budget',
  'Monthly Squad Budget',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const STAFF_LEAVE_OPTIONS = [
  'On Leave',
  'Official Leave',
  '72hrs Leave',
  'Medical Leave',
] as const;
export type StaffLeaveOption = (typeof STAFF_LEAVE_OPTIONS)[number];

export const MEMBER_STATUSES = [
  'Active',
  'Deployed',
  ...STAFF_LEAVE_OPTIONS,
] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const STAFF_LOG_TYPES = [
  'Duty',
  'Training',
  'Commendation',
  'Deployment',
  'Disciplinary',
  'General',
] as const;
export type StaffLogType = (typeof STAFF_LOG_TYPES)[number];

export const REGULATION_CATEGORIES = [
  'Laws & Statutes',
  'Squadron Policy',
  'Financial & SORC',
  'Operations',
  'Conduct & Discipline',
  'Safety',
] as const;
export type RegulationCategory = (typeof REGULATION_CATEGORIES)[number];

export interface StaffLogDTO {
  id: number;
  memberId: number;
  memberName: string;
  memberRank: string;
  memberServiceNumber: string;
  authorId: number | null;
  authorName: string | null;
  logType: string;
  title: string;
  details: string;
  logDate: string;
  createdAt: string;
}

export interface EventReviewReportDTO {
  id: number;
  eventId: number | null;
  eventTitle: string;
  eventDate: string;
  location: string;
  reportSummary: string;
  lessonsLearned: string;
  photos: string[];
  authorId: number | null;
  authorName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RegulationDTO {
  id: number;
  title: string;
  category: string;
  referenceCode: string;
  effectiveDate: string;
  summary: string;
  documentName: string | null;
  documentMimeType: string | null;
  documentData: string | null;
  uploadedById: number | null;
  uploadedByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SquadMemberDTO {
  id: number;
  name: string;
  rank: string;
  serviceNumber: string;
  designation: Designation | string;
  loginId: string;
  email: string | null;
  avatarImage: string | null;
  status: string;
  hasPassword: boolean;
  totalApprovedCents: number;
  pendingCount: number;
  createdAt: string;
}

export interface BudgetAllocationDTO {
  category: string;
  threeMonthBudgetCents: number;
  monthlyBudgetCents: number;
  allTimeBudgetCents: number;
}

export interface BudgetCategorySlice {
  category: string;
  allocatedCents: number;
  monthlyBudgetCents: number;
  allTimeBudgetCents: number;
  spentCents: number;
  allTimeSpentCents: number;
  pendingCents: number;
  remainingCents: number;
  sharePercent: number;
}

export interface MonthlySummary {
  monthKey: string;
  label: string;
  approvedCents: number;
  pendingCents: number;
  count: number;
}

export interface ExpenseDTO {
  id: number;
  memberId: number;
  memberName: string;
  memberRank: string;
  memberServiceNumber: string;
  memberDesignation: string;
  title: string;
  category: string;
  amountCents: number;
  expenseDate: string;
  description: string;
  receiptImage: string | null;
  status: 'Pending' | 'Approved' | 'Rejected' | string;
  reviewerId: number | null;
  reviewerName: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  isFlagged: boolean;
  flagReason: string | null;
  createdAt: string;
}

export interface SquadEventDTO {
  id: number;
  title: string;
  eventDate: string;
  eventTime: string;
  location: string;
  coordinatorId: number | null;
  coordinatorName: string | null;
  estimatedBudgetCents: number;
  description: string;
  priority: 'Standard' | 'High' | 'Critical' | string;
  daysUntil: number;
}

export interface ReceiptPreviewDTO {
  id: number;
  title: string;
  amountCents: number;
  expenseDate: string;
  receiptImage: string;
  status: string;
}

export interface BudgetContributionDTO {
  id: number;
  memberId: number;
  memberName: string;
  memberRank: string;
  memberServiceNumber: string;
  memberDesignation: string;
  category: string;
  amountCents: number;
  contributionDate: string;
  note: string;
  receiptImage: string | null;
  status: 'Pending' | 'Approved' | 'Rejected' | string;
  appliedToBudget: boolean;
  recordedById: number | null;
  recordedByName: string | null;
  reviewerId: number | null;
  reviewerName: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface StaffContributionSummaryDTO {
  memberId: number;
  memberName: string;
  memberRank: string;
  memberServiceNumber: string;
  memberDesignation: string;
  totalContributedCents: number;
  monthlyContributedCents: number;
  contributionCount: number;
  sharePercent: number;
  latestContributionDate: string;
}

export interface DashboardSummaryDTO {
  windowStart: string;
  windowEnd: string;
  windowLabel: string;
  currentMonthKey: string;
  currentMonthLabel: string;
  staffTotal: number;
  activeStaffCount: number;
  totalAllocatedThreeMonthCents: number;
  totalApprovedThreeMonthCents: number;
  totalPendingThreeMonthCents: number;
  remainingThreeMonthCents: number;
  totalAllocatedMonthlyCents: number;
  totalApprovedCurrentMonthCents: number;
  totalPendingCurrentMonthCents: number;
  remainingMonthlyCents: number;
  totalAllocatedAllTimeCents: number;
  totalApprovedAllTimeCents: number;
  totalPendingAllTimeCents: number;
  remainingAllTimeCents: number;
  pendingApprovalCount: number;
  pendingContributionCount: number;
  flaggedExpenseCount: number;
  pieChartSlices: BudgetCategorySlice[];
  monthlyBreakdown: MonthlySummary[];
  upcomingEvents: SquadEventDTO[];
  recentPendingExpenses: ExpenseDTO[];
  pendingBudgetContributions: BudgetContributionDTO[];
  uploadedReceipts: ReceiptPreviewDTO[];
  staffContributions: StaffContributionSummaryDTO[];
  syncedAt: string;
}

export function isBudgetOfficer(designation: string): boolean {
  return designation === 'Budget Officer';
}

export function canApproveExpenses(designation: string): boolean {
  return designation === 'Budget Officer';
}

export function canEditExpenseLogs(designation: string): boolean {
  return designation === 'Budget Officer';
}

export function canManageStaff(designation: string): boolean {
  return (
    designation === 'Commander' ||
    designation === 'Deputy Commander' ||
    designation === 'Team Leader'
  );
}

export function canViewStaffLeave(designation: string): boolean {
  return (
    designation === 'Commander' ||
    designation === 'Deputy Commander' ||
    designation === 'Team Leader'
  );
}

export function canViewStaffLogs(designation: string): boolean {
  return (
    designation === 'Commander' ||
    designation === 'Deputy Commander' ||
    designation === 'Team Leader'
  );
}

export function canEditLogs(designation: string): boolean {
  return (
    designation === 'Commander' ||
    designation === 'Deputy Commander' ||
    designation === 'Team Leader'
  );
}

export function canManageBudgets(designation: string): boolean {
  return designation === 'Budget Officer';
}

export function canManageEvents(designation: string): boolean {
  return (
    designation === 'Commander' ||
    designation === 'Deputy Commander' ||
    designation === 'Team Leader' ||
    designation === 'Event Coordinator'
  );
}

export function canManageRegulations(designation: string): boolean {
  return (
    designation === 'Commander' ||
    designation === 'Deputy Commander' ||
    designation === 'Team Leader'
  );
}
