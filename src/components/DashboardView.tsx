import React, { useState } from 'react';
import {
  Bell,
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  Image as ImageIcon,
  MapPin,
  Plus,
  SlidersHorizontal,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  BudgetAllocationDTO,
  BudgetContributionDTO,
  canApproveExpenses,
  canManageBudgets,
  canViewStaffLeave,
  canViewStaffLogs,
  DashboardSummaryDTO,
  EventReviewReportDTO,
  ExpenseDTO,
  isBudgetOfficer,
  RegulationDTO,
  SquadEventDTO,
  SquadMemberDTO,
  StaffLogDTO,
} from '../shared/types';
import { formatCurrency } from '../lib/api';
import { exportCompleteLogsPdf } from '../lib/pdfExport';
import { BudgetPieChart } from './BudgetPieChart';
import { BudgetUploadModal } from './BudgetUploadModal';
import { StaffContributionsCard } from './StaffContributionsCard';

interface DashboardViewProps {
  summary: DashboardSummaryDTO;
  expenses: ExpenseDTO[];
  budgets?: BudgetAllocationDTO[];
  budgetContributions?: BudgetContributionDTO[];
  events: SquadEventDTO[];
  members: SquadMemberDTO[];
  staffLogs: StaffLogDTO[];
  eventReviews?: EventReviewReportDTO[];
  regulations?: RegulationDTO[];
  currentMemberId?: number;
  currentDesignation: string;
  onReviewExpense: (
    expenseId: number,
    decision: 'Approved' | 'Rejected',
    note?: string
  ) => Promise<void>;
  onUpdateBudget?: (
    category: string,
    payload: {
      threeMonthBudgetMvr?: number;
      monthlyBudgetMvr?: number;
      allTimeBudgetMvr?: number;
    }
  ) => Promise<void>;
  onUploadContribution?: (payload: {
    memberId: number;
    category: string;
    amountMvr: number;
    contributionDate: string;
    note: string;
    receiptImage?: string | null;
    addToBudgetTotals: boolean;
  }) => Promise<void>;
  onReviewContribution?: (
    id: number,
    decision: 'Approved' | 'Rejected',
    note?: string
  ) => Promise<void>;
  onDeleteContribution?: (id: number) => Promise<void>;
  onNavigate: (
    tab: 'dashboard' | 'staff' | 'expenses' | 'events' | 'regulations'
  ) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  summary,
  expenses,
  budgets = [],
  budgetContributions = [],
  events,
  members,
  staffLogs,
  eventReviews = [],
  regulations = [],
  currentMemberId,
  currentDesignation,
  onReviewExpense,
  onUpdateBudget,
  onUploadContribution,
  onReviewContribution,
  onDeleteContribution,
  onNavigate,
}) => {
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [reviewingContributionId, setReviewingContributionId] = useState<
    number | null
  >(null);
  const [contributionNotice, setContributionNotice] = useState<string | null>(
    null
  );
  const [receiptPreview, setReceiptPreview] = useState<{
    title: string;
    imageUrl: string;
    amountCents?: number;
    expenseDate?: string;
  } | null>(null);
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [budgetModalMode, setBudgetModalMode] = useState<'upload' | 'totals'>('upload');

  const userIsBudgetOfficer = isBudgetOfficer(currentDesignation);
  const canSeeStaffLogs = canViewStaffLogs(currentDesignation);
  const isApprover = canApproveExpenses(currentDesignation);
  const isBudgetAdmin =
    canManageBudgets(currentDesignation) && Boolean(onUpdateBudget);

  const utilizationPct =
    summary.totalAllocatedThreeMonthCents > 0
      ? Math.round(
          (summary.totalApprovedThreeMonthCents /
            summary.totalAllocatedThreeMonthCents) *
            100
        )
      : 0;

  const uploadedReceipts = summary.uploadedReceipts ?? [];
  const pendingContributions = summary.pendingBudgetContributions ?? [];
  const totalPendingAllCount =
    summary.pendingApprovalCount + (summary.pendingContributionCount ?? 0);

  const handleQuickReview = async (
    id: number,
    decision: 'Approved' | 'Rejected'
  ) => {
    setReviewingId(id);
    try {
      await onReviewExpense(id, decision);
    } finally {
      setReviewingId(null);
    }
  };

  const handleQuickReviewContribution = async (
    id: number,
    decision: 'Approved' | 'Rejected'
  ) => {
    if (!onReviewContribution) return;
    setReviewingContributionId(id);
    try {
      await onReviewContribution(id, decision);
    } finally {
      setReviewingContributionId(null);
    }
  };

  const handleContributionSubmit = async (payload: {
    memberId: number;
    category: string;
    amountMvr: number;
    contributionDate: string;
    note: string;
    receiptImage?: string | null;
    addToBudgetTotals: boolean;
  }) => {
    if (!onUploadContribution) return;
    await onUploadContribution(payload);
    if (!isBudgetAdmin) {
      setContributionNotice(
        'Receipt uploaded and sent to Budget Officer for approval. Amounts, staff shares, and charts will update automatically once approved.'
      );
    }
  };

  const handleExportReportCsv = () => {
    const header = [
      'Category',
      '3-Month Allocated (MVR)',
      'Approved Spent (MVR)',
      'Pending (MVR)',
      'Remaining (MVR)',
      'Share (%)',
    ];
    const rows = summary.pieChartSlices.map((s) => [
      s.category,
      (s.allocatedCents / 100).toFixed(2),
      (s.spentCents / 100).toFixed(2),
      (s.pendingCents / 100).toFixed(2),
      (s.remainingCents / 100).toFixed(2),
      String(s.sharePercent),
    ]);
    const csv = [header, ...rows].map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `seagull-3month-budget-report-${summary.windowEnd}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportAllPdf = () => {
    exportCompleteLogsPdf({
      summary,
      expenses,
      events,
      members,
      staffLogs: canSeeStaffLogs ? staffLogs : [],
      eventReviews,
      regulations,
      includeStaffLogs: canSeeStaffLogs,
    });
  };

  const handleOpenBudgetModal = (mode: 'upload' | 'totals' = 'upload') => {
    setBudgetModalMode(mode);
    setShowBudgetModal(true);
  };

  return (
    <div className="space-y-6">
      {/* Digital Pixel Camo Command Header Strip */}
      <div className="relative rounded-2xl overflow-hidden bg-[#1D2230] text-white border border-[#384375]">
        <img
          src="/assets/aistudio/IMG-20261003-WA0036_a5bd9d87.jpg"
          alt="SEAGULL Digital Pixel Camouflage Header"
          className="absolute inset-0 w-full h-full object-cover opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#171B26]/92 via-[#2A335C]/75 to-[#171B26]/82" />
        <div className="relative z-10 px-6 py-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#DCE4F4] tracking-wide">
              {userIsBudgetOfficer
                ? 'SEAGULL FINANCIAL COMMAND & BUDGET OVERSIGHT'
                : 'SEAGULL OPERATIONS & RECEIPT SUMMARY'}
            </p>
            <h2 className="text-xl sm:text-2xl font-bold font-display text-white mt-0.5">
              {userIsBudgetOfficer
                ? 'Rolling 3-Month Budget & Squad Overview'
                : 'Squad Totals, Monthly Summary & Receipts'}
            </h2>
            <p className="text-xs text-[#DCE4F4]/90 mt-1">
              {userIsBudgetOfficer
                ? `Active Window: ${summary.windowLabel} · ${summary.staffTotal} Personnel · ${expenses.length} Expense Logs${
                    canSeeStaffLogs ? ` · ${staffLogs.length} Staff Logs` : ''
                  }`
                : `${summary.currentMonthLabel} · ${summary.staffTotal} Personnel · ${uploadedReceipts.length} Uploaded Receipt Images`}
            </p>
          </div>
          {userIsBudgetOfficer ? (
            <div className="flex flex-wrap items-center gap-2.5">
              {isBudgetAdmin && onUploadContribution && (
                <button
                  type="button"
                  onClick={() => handleOpenBudgetModal('upload')}
                  className="px-4 py-2.5 bg-[#4E5DA8] hover:bg-[#384375] text-white border border-white/25 text-xs font-semibold rounded-lg inline-flex items-center gap-2 shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Upload Budget</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleExportAllPdf}
                className="px-4 py-2.5 bg-white hover:bg-[#EDF2FC] text-[#262A34] text-xs font-semibold rounded-lg inline-flex items-center gap-2 shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-4 h-4 text-[#384375]" />
                <span>Export All Logs PDF</span>
              </button>
            </div>
          ) : (
            onUploadContribution && (
              <button
                type="button"
                onClick={() => handleOpenBudgetModal('upload')}
                className="px-4 py-2.5 bg-[#4E5DA8] hover:bg-[#384375] text-white border border-white/25 text-xs font-semibold rounded-lg inline-flex items-center gap-2 shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Upload Receipt to Budget</span>
              </button>
            )
          )}
        </div>
      </div>

      {contributionNotice && (
        <div className="p-3.5 rounded-xl bg-[#EDF2FC] border border-[#5D6BB4]/40 text-xs text-[#262A34] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#384375] shrink-0" />
            <span>{contributionNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setContributionNotice(null)}
            className="text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Member View: Total Amount, Monthly Amount & Staff Total Only */}
      {!userIsBudgetOfficer ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div
              onClick={() => onNavigate('staff')}
              className="seagull-camo-surface border border-[#5D6BB4]/35 hover:border-[#384375] rounded-xl p-5 transition-colors cursor-pointer shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600">
                  Staff Total
                </span>
                <Users className="w-4 h-4 text-[#384375]" />
              </div>
              <p className="text-3xl font-semibold font-mono tabular-nums text-[#262A34] mt-2">
                {summary.staffTotal}
              </p>
              <p className="text-xs text-slate-600 mt-1.5">
                {canViewStaffLeave(currentDesignation)
                  ? `${summary.activeStaffCount} Active · ${
                      summary.staffTotal - summary.activeStaffCount
                    } On Leave / Deployed`
                  : 'Registered squad personnel'}
              </p>
            </div>

            <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">
                  Total Amount (All-Time)
                </span>
                <Wallet className="w-4 h-4 text-[#384375]" />
              </div>
              <p className="text-2xl font-semibold font-mono tabular-nums text-[#262A34] mt-2">
                {formatCurrency(summary.totalAllocatedAllTimeCents)}
              </p>
              <p className="text-xs text-slate-600 mt-1.5 font-mono tabular-nums">
                Approved Spend: {formatCurrency(summary.totalApprovedAllTimeCents)}
              </p>
            </div>

            <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">
                  Monthly Amount ({summary.currentMonthLabel})
                </span>
                <Wallet className="w-4 h-4 text-[#384375]" />
              </div>
              <p className="text-2xl font-semibold font-mono tabular-nums text-[#262A34] mt-2">
                {formatCurrency(summary.totalAllocatedMonthlyCents)}
              </p>
              <p className="text-xs text-slate-600 mt-1.5 font-mono tabular-nums">
                Month Spend: {formatCurrency(summary.totalApprovedCurrentMonthCents)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Uploaded Receipt Images Gallery (Read-Only for Members) */}
            <div className="xl:col-span-7 seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-6 shadow-xs">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#5D6BB4]/25">
                <div className="flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-[#384375]" />
                  <div>
                    <h3 className="text-base font-semibold text-[#262A34]">
                      Uploaded Receipt Images ({uploadedReceipts.length})
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Verified receipt images submitted to the squad ledger.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('expenses')}
                  className="text-xs font-medium text-[#384375] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Receipts &amp; Amounts
                </button>
              </div>

              {uploadedReceipts.length === 0 ? (
                <div className="py-12 text-center">
                  <ImageIcon className="w-8 h-8 text-[#5D6BB4]/50 mx-auto" />
                  <p className="text-sm font-medium text-slate-700 mt-2">
                    No receipt images uploaded yet
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Uploaded receipt photos will appear here automatically.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mt-4">
                  {uploadedReceipts.slice(0, 6).map((rec) => (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() =>
                        setReceiptPreview({
                          title: rec.title,
                          imageUrl: rec.receiptImage,
                          amountCents: rec.amountCents,
                          expenseDate: rec.expenseDate,
                        })
                      }
                      className="group text-left bg-white/90 border border-[#5D6BB4]/30 hover:border-[#384375] rounded-xl overflow-hidden transition-colors cursor-pointer"
                    >
                      <div className="aspect-[4/3] bg-[#E9EFFA] overflow-hidden">
                        <img
                          src={rec.receiptImage}
                          alt={`Receipt ${rec.expenseDate}`}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      </div>
                      <div className="p-3 space-y-1">
                        <p className="text-xs font-mono tabular-nums font-semibold text-[#262A34]">
                          {formatCurrency(rec.amountCents)}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-slate-500">
                          {rec.expenseDate}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Upcoming Event Notifications (without budget estimates) */}
            <div className="xl:col-span-5 seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-6 shadow-xs">
              <div className="flex items-center justify-between pb-4 border-b border-[#5D6BB4]/25">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#384375]" />
                  <h3 className="text-base font-semibold text-[#262A34]">
                    Upcoming Event Notifications
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('events')}
                  className="text-xs font-medium text-[#384375] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View Events
                </button>
              </div>

              {summary.upcomingEvents.length === 0 ? (
                <div className="py-8 text-center">
                  <Calendar className="w-8 h-8 text-[#5D6BB4]/50 mx-auto" />
                  <p className="text-sm font-medium text-slate-700 mt-2">
                    No upcoming squad events
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Scheduled operations and briefings appear here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#DCE4F4] mt-1">
                  {summary.upcomingEvents.map((ev) => (
                    <div key={ev.id} className="py-3.5 first:pt-2 last:pb-0">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-semibold text-[#262A34] leading-snug">
                          {ev.title}
                        </p>
                        <span
                          className={`text-xs font-mono tabular-nums whitespace-nowrap shrink-0 ${
                            ev.daysUntil <= 3
                              ? 'text-red-700 font-semibold'
                              : 'text-[#384375] font-medium'
                          }`}
                        >
                          {ev.daysUntil === 0
                            ? 'Today'
                            : ev.daysUntil === 1
                            ? 'Tomorrow'
                            : `In ${ev.daysUntil}d`}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <span className="font-mono tabular-nums text-slate-700">
                          {ev.eventDate} · {ev.eventTime}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          {ev.location}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            ev.priority === 'Critical'
                              ? 'text-red-700 font-medium'
                              : ev.priority === 'High'
                              ? 'text-amber-700 font-medium'
                              : 'text-slate-600'
                          }
                        >
                          {ev.priority} Priority
                        </span>
                      </div>
                      {ev.coordinatorName && (
                        <p className="text-xs text-slate-500 mt-1">
                          Coordinator: {ev.coordinatorName}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <StaffContributionsCard
            staffContributions={summary.staffContributions ?? []}
            currentMonthLabel={summary.currentMonthLabel}
            onUploadBudget={
              onUploadContribution
                ? () => handleOpenBudgetModal('upload')
                : undefined
            }
          />
        </>
      ) : (
        <>
          {/* Budget Officer Full Financial Command View */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div
              onClick={() => onNavigate('staff')}
              className="seagull-camo-surface border border-[#5D6BB4]/35 hover:border-[#384375] rounded-xl p-5 transition-colors cursor-pointer shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600">
                  Staff Total
                </span>
                <Users className="w-4 h-4 text-[#384375]" />
              </div>
              <p className="text-3xl font-semibold font-mono tabular-nums text-[#262A34] mt-2">
                {summary.staffTotal}
              </p>
              <p className="text-xs text-slate-600 mt-1.5">
                {canViewStaffLeave(currentDesignation)
                  ? `${summary.activeStaffCount} Active · ${
                      summary.staffTotal - summary.activeStaffCount
                    } On Leave / Deployed`
                  : 'Registered squad personnel'}
              </p>
            </div>

            <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">
                  All-Time Total Budget
                </span>
                <div className="flex items-center gap-2">
                  {isBudgetAdmin && (
                    <button
                      type="button"
                      onClick={() => handleOpenBudgetModal('totals')}
                      className="text-[11px] font-medium text-[#384375] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>
                        {summary.totalAllocatedAllTimeCents > 0 ? 'Edit' : 'Add'}
                      </span>
                    </button>
                  )}
                  <Wallet className="w-4 h-4 text-[#384375]" />
                </div>
              </div>
              <p className="text-2xl font-semibold font-mono tabular-nums text-[#262A34] mt-2">
                {formatCurrency(summary.totalAllocatedAllTimeCents)}
              </p>
              <p className="text-xs text-slate-600 mt-1.5 font-mono tabular-nums">
                {summary.totalAllocatedAllTimeCents > 0
                  ? `Spent: ${formatCurrency(
                      summary.totalApprovedAllTimeCents
                    )} · Left: ${formatCurrency(
                      Math.max(0, summary.remainingAllTimeCents)
                    )}`
                  : 'Zero until all-time budget amounts are added'}
              </p>
            </div>

            <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">
                  3-Month Squad Budget
                </span>
                <div className="flex items-center gap-2">
                  {isBudgetAdmin && (
                    <button
                      type="button"
                      onClick={() => handleOpenBudgetModal('totals')}
                      className="text-[11px] font-medium text-[#384375] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>
                        {summary.totalAllocatedThreeMonthCents > 0
                          ? 'Edit'
                          : 'Add'}
                      </span>
                    </button>
                  )}
                  <Wallet className="w-4 h-4 text-[#384375]" />
                </div>
              </div>
              <p className="text-2xl font-semibold font-mono tabular-nums text-[#262A34] mt-2">
                {formatCurrency(summary.totalAllocatedThreeMonthCents)}
              </p>
              <p className="text-xs text-slate-600 mt-1.5">
                {summary.totalAllocatedThreeMonthCents > 0
                  ? `Window: ${summary.windowLabel}`
                  : 'Zero until 3-month budget amounts are added'}
              </p>
            </div>

            <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">
                  Monthly Total Budget ({summary.currentMonthLabel})
                </span>
                <div className="flex items-center gap-2">
                  {isBudgetAdmin && (
                    <button
                      type="button"
                      onClick={() => handleOpenBudgetModal('totals')}
                      className="text-[11px] font-medium text-[#384375] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>
                        {summary.totalAllocatedMonthlyCents > 0 ? 'Edit' : 'Add'}
                      </span>
                    </button>
                  )}
                  <Wallet className="w-4 h-4 text-[#384375]" />
                </div>
              </div>
              <p className="text-2xl font-semibold font-mono tabular-nums text-[#262A34] mt-2">
                {formatCurrency(summary.totalAllocatedMonthlyCents)}
              </p>
              <p className="text-xs text-slate-600 mt-1.5 font-mono tabular-nums">
                {summary.totalAllocatedMonthlyCents > 0
                  ? `Spent: ${formatCurrency(
                      summary.totalApprovedCurrentMonthCents
                    )} · Left: ${formatCurrency(
                      Math.max(0, summary.remainingMonthlyCents)
                    )}`
                  : 'Zero until monthly budget amounts are added'}
              </p>
            </div>
          </div>

          {/* Spend & Oversight Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600">
                  Approved Spend (3 Mo)
                </span>
                <CheckCircle2 className="w-4 h-4 text-[#384375]" />
              </div>
              <p className="text-2xl font-semibold font-mono tabular-nums text-[#384375] mt-2">
                {formatCurrency(summary.totalApprovedThreeMonthCents)}
              </p>
              <p className="text-xs text-slate-600 mt-1.5 font-mono tabular-nums">
                {utilizationPct}% utilized ·{' '}
                {formatCurrency(Math.max(0, summary.remainingThreeMonthCents))}{' '}
                left
              </p>
            </div>

            <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600">
                  All-Time Approved Spend
                </span>
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              </div>
              <p className="text-2xl font-semibold font-mono tabular-nums text-[#262A34] mt-2">
                {formatCurrency(summary.totalApprovedAllTimeCents)}
              </p>
              <p className="text-xs text-slate-600 mt-1.5 font-mono tabular-nums">
                {summary.currentMonthLabel}:{' '}
                {formatCurrency(summary.totalApprovedCurrentMonthCents)} approved
              </p>
            </div>

            <div
              onClick={() => onNavigate('expenses')}
              className="seagull-camo-surface border border-[#5D6BB4]/35 hover:border-[#384375] rounded-xl p-5 transition-colors cursor-pointer shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600">
                  Pending Requests
                </span>
                <Bell className="w-4 h-4 text-[#384375]" />
              </div>
              <p className="text-2xl font-semibold font-mono tabular-nums text-[#262A34] mt-2">
                {totalPendingAllCount}
              </p>
              <p className="text-xs text-slate-600 mt-1.5 font-mono tabular-nums">
                {summary.pendingApprovalCount} expense ·{' '}
                {summary.pendingContributionCount ?? 0} budget receipts
              </p>
            </div>
          </div>

          {/* Main 2-Column Analytical & Notification Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-7 space-y-6">
              <BudgetPieChart
                slices={summary.pieChartSlices}
                windowLabel={summary.windowLabel}
                totalAllocatedCents={summary.totalAllocatedThreeMonthCents}
                canManageBudget={isBudgetAdmin}
                onManageBudget={() => handleOpenBudgetModal('upload')}
              />

              {/* Automated 3-Month Monthly Breakdown & Export */}
              <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-6 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#5D6BB4]/25">
                  <div>
                    <h3 className="text-base font-semibold text-[#262A34]">
                      Automated 3-Month Expenditure Summary
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Live PostgreSQL aggregation across {summary.windowLabel}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportAllPdf}
                      className="px-3.5 py-2 text-xs font-medium text-white bg-[#384375] hover:bg-[#2A335C] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Export PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportReportCsv}
                      className="px-3.5 py-2 text-xs font-medium text-[#384375] bg-[#E9EFFA] hover:bg-[#DCE4F4] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export CSV</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto mt-3">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#5D6BB4]/25 text-xs font-medium text-slate-600">
                        <th className="py-2.5 pr-4">Month</th>
                        <th className="py-2.5 px-4 text-right">Requests</th>
                        <th className="py-2.5 px-4 text-right">Approved Spend</th>
                        <th className="py-2.5 pl-4 text-right">Pending</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE4F4] text-sm">
                      {summary.monthlyBreakdown.map((m) => (
                        <tr key={m.monthKey} className="hover:bg-[#E9EFFA]/40">
                          <td className="py-3 pr-4 font-medium text-[#262A34]">
                            {m.label}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                            {m.count}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#262A34]">
                            {formatCurrency(m.approvedCents)}
                          </td>
                          <td className="py-3 pl-4 text-right font-mono tabular-nums text-[#384375]">
                            {formatCurrency(m.pendingCents)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t border-[#5D6BB4]/30 bg-[#E9EFFA]/60 text-xs font-semibold">
                      <tr>
                        <td className="py-2.5 pr-4 text-[#262A34]">
                          3-Month Total ({summary.windowLabel})
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {summary.monthlyBreakdown.reduce((s, m) => s + m.count, 0)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#262A34]">
                          {formatCurrency(summary.totalApprovedThreeMonthCents)}
                        </td>
                        <td className="py-2.5 pl-4 text-right font-mono tabular-nums text-[#384375]">
                          {formatCurrency(summary.totalPendingThreeMonthCents)}
                        </td>
                      </tr>
                      <tr className="border-t border-[#5D6BB4]/25 bg-[#DCE4F4]/60">
                        <td className="py-2.5 pr-4 text-[#262A34]">
                          All-Time Total
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {expenses.length}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#262A34]">
                          {formatCurrency(summary.totalApprovedAllTimeCents)}
                        </td>
                        <td className="py-2.5 pl-4 text-right font-mono tabular-nums text-[#384375]">
                          {formatCurrency(summary.totalPendingAllTimeCents)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>

            {/* Right: Upcoming Event Notifications */}
            <div className="xl:col-span-5 space-y-6">
              <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-6 shadow-xs">
                <div className="flex items-center justify-between pb-4 border-b border-[#5D6BB4]/25">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#384375]" />
                    <h3 className="text-base font-semibold text-[#262A34]">
                      Upcoming Event Notifications
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('events')}
                    className="text-xs font-medium text-[#384375] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Manage Events
                  </button>
                </div>

                {summary.upcomingEvents.length === 0 ? (
                  <div className="py-8 text-center">
                    <Calendar className="w-8 h-8 text-[#5D6BB4]/50 mx-auto" />
                    <p className="text-sm font-medium text-slate-700 mt-2">
                      No upcoming squad events
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Schedule an operation or briefing in Events & Briefings.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#DCE4F4] mt-1">
                    {summary.upcomingEvents.map((ev) => (
                      <div key={ev.id} className="py-3.5 first:pt-2 last:pb-0">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-semibold text-[#262A34] leading-snug">
                            {ev.title}
                          </p>
                          <span
                            className={`text-xs font-mono tabular-nums whitespace-nowrap shrink-0 ${
                              ev.daysUntil <= 3
                                ? 'text-red-700 font-semibold'
                                : 'text-[#384375] font-medium'
                            }`}
                          >
                            {ev.daysUntil === 0
                              ? 'Today'
                              : ev.daysUntil === 1
                              ? 'Tomorrow'
                              : `In ${ev.daysUntil}d`}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                          <span className="font-mono tabular-nums text-slate-700">
                            {ev.eventDate} · {ev.eventTime}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-slate-400" />
                            {ev.location}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              ev.priority === 'Critical'
                                ? 'text-red-700 font-medium'
                                : ev.priority === 'High'
                                ? 'text-amber-700 font-medium'
                                : 'text-slate-600'
                            }
                          >
                            {ev.priority} Priority
                          </span>
                        </div>
                        {ev.coordinatorName && (
                          <p className="text-xs text-slate-500 mt-1">
                            Coordinator: {ev.coordinatorName} · Est. Budget{' '}
                            <span className="font-mono tabular-nums text-slate-700">
                              {formatCurrency(ev.estimatedBudgetCents)}
                            </span>
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Uploaded Receipt Gallery for Budget Officer */}
              {uploadedReceipts.length > 0 && (
                <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-6 shadow-xs">
                  <div className="flex items-center justify-between pb-3 border-b border-[#5D6BB4]/25">
                    <h3 className="text-sm font-semibold text-[#262A34]">
                      Recent Uploaded Receipts ({uploadedReceipts.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => onNavigate('expenses')}
                      className="text-xs font-medium text-[#384375] hover:underline cursor-pointer"
                    >
                      View All
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5 mt-3">
                    {uploadedReceipts.slice(0, 6).map((rec) => (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() =>
                          setReceiptPreview({
                            title: rec.title,
                            imageUrl: rec.receiptImage,
                            amountCents: rec.amountCents,
                            expenseDate: rec.expenseDate,
                          })
                        }
                        className="group bg-white border border-[#5D6BB4]/30 hover:border-[#384375] rounded-lg overflow-hidden text-left cursor-pointer"
                      >
                        <img
                          src={rec.receiptImage}
                          alt={rec.title}
                          className="w-full h-16 object-cover group-hover:scale-105 transition-transform"
                        />
                        <div className="p-1.5">
                          <p className="text-[11px] font-mono font-semibold text-[#262A34] truncate">
                            {formatCurrency(rec.amountCents)}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Pending Member Budget Receipts Queue (Budget Officer Only) */}
          {pendingContributions.length > 0 && (
            <div className="seagull-camo-surface border border-[#5D6BB4]/45 rounded-xl p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#5D6BB4]/25">
                <div>
                  <h3 className="text-base font-semibold text-[#262A34]">
                    Pending Budget Receipts ({pendingContributions.length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Approving a member&apos;s budget receipt automatically updates Total, 3-Month, Monthly amounts, staff shares, and the pie chart.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto mt-3">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#5D6BB4]/25 text-xs font-medium text-slate-600">
                      <th className="py-2.5 pr-4">Contributing Staff</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Notes</th>
                      <th className="py-2.5 px-4">Receipt</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                      {isApprover && onReviewContribution && (
                        <th className="py-2.5 pl-4 text-right">Oversight</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE4F4] text-sm">
                    {pendingContributions.map((item) => (
                      <tr key={item.id} className="hover:bg-[#E9EFFA]/40">
                        <td className="py-3 pr-4 text-xs">
                          <span className="font-semibold text-[#262A34]">
                            {item.memberRank} {item.memberName}
                          </span>
                          <span className="block text-slate-500 font-mono">
                            {item.memberServiceNumber} · {item.memberDesignation}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          {item.category}
                        </td>
                        <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600">
                          {item.contributionDate}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                          {item.note || '—'}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          {item.receiptImage ? (
                            <button
                              type="button"
                              onClick={() =>
                                setReceiptPreview({
                                  title: `${item.memberRank} ${item.memberName} Budget Receipt`,
                                  imageUrl: item.receiptImage!,
                                  amountCents: item.amountCents,
                                  expenseDate: item.contributionDate,
                                })
                              }
                              className="text-[#384375] hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ImageIcon className="w-3.5 h-3.5" />
                              <span>View</span>
                            </button>
                          ) : (
                            <span className="text-slate-400">None</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#262A34]">
                          {formatCurrency(item.amountCents)}
                        </td>
                        {isApprover && onReviewContribution && (
                          <td className="py-3 pl-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={reviewingContributionId === item.id}
                                onClick={() =>
                                  handleQuickReviewContribution(
                                    item.id,
                                    'Approved'
                                  )
                                }
                                className="px-2.5 py-1.5 text-xs font-medium bg-[#384375] hover:bg-[#2A335C] text-white rounded-md inline-flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                disabled={reviewingContributionId === item.id}
                                onClick={() =>
                                  handleQuickReviewContribution(
                                    item.id,
                                    'Rejected'
                                  )
                                }
                                className="px-2.5 py-1.5 text-xs font-medium bg-white hover:bg-red-50 text-red-700 border border-red-200 rounded-md inline-flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Budget Officer Quick-Approval Queue */}
          <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#5D6BB4]/25">
              <div>
                <h3 className="text-base font-semibold text-[#262A34]">
                  Pending Expense Requests
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Direct Budget Officer oversight queue — approve or reject submitted squad requests.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('expenses')}
                className="text-xs font-medium text-[#384375] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                View All Expenses
              </button>
            </div>

            {summary.recentPendingExpenses.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                All expense requests have been reviewed.
              </p>
            ) : (
              <div className="overflow-x-auto mt-3">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#5D6BB4]/25 text-xs font-medium text-slate-600">
                      <th className="py-2.5 pr-4">Expense Request</th>
                      <th className="py-2.5 px-4">Submitted By</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Receipt</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                      {isApprover && (
                        <th className="py-2.5 pl-4 text-right">Oversight</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE4F4] text-sm">
                    {summary.recentPendingExpenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-[#E9EFFA]/40">
                        <td className="py-3 pr-4">
                          <div className="font-medium text-[#262A34]">
                            {exp.title}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          <span className="font-medium text-slate-800">
                            {exp.memberRank} {exp.memberName}
                          </span>
                          <span className="block text-slate-400 font-mono">
                            {exp.memberServiceNumber} · {exp.memberDesignation}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          {exp.category}
                        </td>
                        <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600">
                          {exp.expenseDate}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          {exp.receiptImage ? (
                            <button
                              type="button"
                              onClick={() =>
                                setReceiptPreview({
                                  title: exp.title,
                                  imageUrl: exp.receiptImage!,
                                  amountCents: exp.amountCents,
                                  expenseDate: exp.expenseDate,
                                })
                              }
                              className="text-[#384375] hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ImageIcon className="w-3.5 h-3.5" />
                              <span>View</span>
                            </button>
                          ) : (
                            <span className="text-slate-400">None</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#262A34]">
                          {formatCurrency(exp.amountCents)}
                        </td>
                        {isApprover && (
                          <td className="py-3 pl-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={reviewingId === exp.id}
                                onClick={() =>
                                  handleQuickReview(exp.id, 'Approved')
                                }
                                className="px-2.5 py-1.5 text-xs font-medium bg-[#384375] hover:bg-[#2A335C] text-white rounded-md inline-flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                disabled={reviewingId === exp.id}
                                onClick={() =>
                                  handleQuickReview(exp.id, 'Rejected')
                                }
                                className="px-2.5 py-1.5 text-xs font-medium bg-white hover:bg-red-50 text-red-700 border border-red-200 rounded-md inline-flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          {/* Staff Budget Contributions */}
          <StaffContributionsCard
            staffContributions={summary.staffContributions ?? []}
            currentMonthLabel={summary.currentMonthLabel}
            isBudgetOfficer={isBudgetAdmin}
            budgetContributions={budgetContributions}
            onUploadBudget={
              onUploadContribution
                ? () => handleOpenBudgetModal('upload')
                : undefined
            }
            onReviewContribution={
              onReviewContribution
                ? (id, decision) => handleQuickReviewContribution(id, decision)
                : undefined
            }
            onDeleteContribution={onDeleteContribution}
            onPreviewImage={setReceiptPreview}
          />
        </>
      )}

      {/* Receipt Preview Lightbox */}
      {receiptPreview && (
        <div className="fixed inset-0 z-50 bg-[#171B26]/70 flex items-center justify-center p-4">
          <div className="bg-white border border-[#5D6BB4]/35 rounded-2xl max-w-xl w-full p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#262A34] truncate">
                  {userIsBudgetOfficer
                    ? `Receipt — ${receiptPreview.title}`
                    : 'Uploaded Receipt Image'}
                </h3>
                {(receiptPreview.amountCents !== undefined ||
                  receiptPreview.expenseDate) && (
                  <p className="text-xs font-mono tabular-nums text-[#384375] mt-0.5">
                    {receiptPreview.amountCents !== undefined
                      ? formatCurrency(receiptPreview.amountCents)
                      : ''}
                    {receiptPreview.amountCents !== undefined &&
                    receiptPreview.expenseDate
                      ? ' · '
                      : ''}
                    {receiptPreview.expenseDate || ''}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setReceiptPreview(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={receiptPreview.imageUrl}
              alt="Receipt image"
              className="w-full max-h-[70vh] object-contain rounded-lg bg-slate-50 border border-slate-200"
            />
          </div>
        </div>
      )}

      {/* Upload Budget / Receipt Modal (Budget Officer or Member Receipt Upload) */}
      {onUploadContribution && (
        <BudgetUploadModal
          isOpen={showBudgetModal}
          initialMode={isBudgetAdmin ? budgetModalMode : 'upload'}
          isBudgetOfficer={isBudgetAdmin}
          currentMemberId={currentMemberId}
          members={members}
          budgets={budgets}
          summary={summary}
          onClose={() => setShowBudgetModal(false)}
          onUploadContribution={handleContributionSubmit}
          onUpdateBudget={isBudgetAdmin ? onUpdateBudget : undefined}
        />
      )}
    </div>
  );
};
