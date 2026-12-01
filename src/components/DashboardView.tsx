import React, { useState } from 'react';
import {
  Bell,
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  Image as ImageIcon,
  MapPin,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  canApproveExpenses,
  DashboardSummaryDTO,
  EventReviewReportDTO,
  ExpenseDTO,
  RegulationDTO,
  SquadEventDTO,
  SquadMemberDTO,
  StaffLogDTO,
} from '../shared/types';
import { formatCurrency } from '../lib/api';
import { exportCompleteLogsPdf } from '../lib/pdfExport';
import { BudgetPieChart } from './BudgetPieChart';

interface DashboardViewProps {
  summary: DashboardSummaryDTO;
  expenses: ExpenseDTO[];
  events: SquadEventDTO[];
  members: SquadMemberDTO[];
  staffLogs: StaffLogDTO[];
  eventReviews?: EventReviewReportDTO[];
  regulations?: RegulationDTO[];
  currentDesignation: string;
  onReviewExpense: (
    expenseId: number,
    decision: 'Approved' | 'Rejected',
    note?: string
  ) => Promise<void>;
  onNavigate: (
    tab: 'dashboard' | 'staff' | 'expenses' | 'events' | 'regulations'
  ) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  summary,
  expenses,
  events,
  members,
  staffLogs,
  eventReviews = [],
  regulations = [],
  currentDesignation,
  onReviewExpense,
  onNavigate,
}) => {
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<{
    title: string;
    imageUrl: string;
  } | null>(null);
  const isApprover = canApproveExpenses(currentDesignation);

  const utilizationPct =
    summary.totalAllocatedThreeMonthCents > 0
      ? Math.round(
          (summary.totalApprovedThreeMonthCents /
            summary.totalAllocatedThreeMonthCents) *
            100
        )
      : 0;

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
      staffLogs,
      eventReviews,
      regulations,
    });
  };

  return (
    <div className="space-y-6">
      {/* Geometric Blue Command Header Strip (Uploaded Design Theme) */}
      <div className="relative rounded-2xl overflow-hidden bg-[#071A3C] text-white border border-blue-900/40">
        <img
          src="/assets/aistudio/Screenshot_2026-12-01_220449_898a7c57.png"
          alt="SEAGULL Geometric Blue Header"
          className="absolute inset-0 w-full h-full object-cover opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#061530]/92 via-[#09214D]/75 to-[#061530]/80" />
        <div className="relative z-10 px-6 py-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-blue-200 tracking-wide">
              SEAGULL OPERATIONS &amp; FINANCIAL COMMAND
            </p>
            <h2 className="text-xl sm:text-2xl font-bold font-display text-white mt-0.5">
              Rolling 3-Month Budget &amp; Squad Overview
            </h2>
            <p className="text-xs text-blue-100/90 mt-1">
              Active Window: {summary.windowLabel} · {summary.staffTotal} Personnel ·{' '}
              {expenses.length} Expense Logs · {staffLogs.length} Staff Logs
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportAllPdf}
              className="px-4 py-2.5 bg-white hover:bg-blue-50 text-[#0F294D] text-xs font-semibold rounded-lg inline-flex items-center gap-2 shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#1D4ED8]" />
              <span>Export All Logs PDF</span>
            </button>
          </div>
        </div>
      </div>

      {/* Top 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div
          onClick={() => onNavigate('staff')}
          className="seagull-camo-surface border border-blue-200 hover:border-blue-400 rounded-xl p-5 transition-colors cursor-pointer shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">
              Staff Total
            </span>
            <Users className="w-4 h-4 text-blue-700" />
          </div>
          <p className="text-3xl font-semibold font-mono tabular-nums text-[#0F294D] mt-2">
            {summary.staffTotal}
          </p>
          <p className="text-xs text-slate-600 mt-1.5">
            {summary.activeStaffCount} Active ·{' '}
            {summary.staffTotal - summary.activeStaffCount} On Leave / Deployed
          </p>
        </div>

        <div className="seagull-camo-surface border border-blue-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">
              3-Month Squad Budget
            </span>
            <Wallet className="w-4 h-4 text-blue-700" />
          </div>
          <p className="text-2xl font-semibold font-mono tabular-nums text-[#0F294D] mt-2">
            {formatCurrency(summary.totalAllocatedThreeMonthCents)}
          </p>
          <p className="text-xs text-slate-600 mt-1.5">
            Window: {summary.windowLabel}
          </p>
        </div>

        <div className="seagull-camo-surface border border-blue-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">
              Approved Spend (3 Mo)
            </span>
            <CheckCircle2 className="w-4 h-4 text-blue-700" />
          </div>
          <p className="text-2xl font-semibold font-mono tabular-nums text-[#1D4ED8] mt-2">
            {formatCurrency(summary.totalApprovedThreeMonthCents)}
          </p>
          <p className="text-xs text-slate-600 mt-1.5 font-mono tabular-nums">
            {utilizationPct}% utilized ·{' '}
            {formatCurrency(summary.remainingThreeMonthCents)} left
          </p>
        </div>

        <div
          onClick={() => onNavigate('expenses')}
          className="seagull-camo-surface border border-blue-200 hover:border-blue-400 rounded-xl p-5 transition-colors cursor-pointer shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">
              Pending Requests
            </span>
            <Bell className="w-4 h-4 text-blue-700" />
          </div>
          <p className="text-3xl font-semibold font-mono tabular-nums text-[#0F294D] mt-2">
            {summary.pendingApprovalCount}
          </p>
          <p className="text-xs text-slate-600 mt-1.5 font-mono tabular-nums">
            {formatCurrency(summary.totalPendingThreeMonthCents)} awaiting review
          </p>
        </div>
      </div>

      {/* Main 2-Column Analytical & Notification Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Always Last 3 Months Pie Chart + Automated Monthly Reporting */}
        <div className="xl:col-span-7 space-y-6">
          <BudgetPieChart
            slices={summary.pieChartSlices}
            windowLabel={summary.windowLabel}
            totalSpentCents={summary.totalApprovedThreeMonthCents}
            totalAllocatedCents={summary.totalAllocatedThreeMonthCents}
          />

          {/* Automated 3-Month Monthly Breakdown & Export */}
          <div className="seagull-camo-surface border border-blue-200 rounded-xl p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-blue-200/70">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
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
                  className="px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-blue-800 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Export PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportReportCsv}
                  className="px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto mt-3">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-4">Month</th>
                    <th className="py-2.5 px-4 text-right">Requests</th>
                    <th className="py-2.5 px-4 text-right">Approved Spend</th>
                    <th className="py-2.5 pl-4 text-right">Pending</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {summary.monthlyBreakdown.map((m) => (
                    <tr key={m.monthKey} className="hover:bg-blue-50/30">
                      <td className="py-3 pr-4 font-medium text-slate-900">
                        {m.label}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {m.count}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#0F294D]">
                        {formatCurrency(m.approvedCents)}
                      </td>
                      <td className="py-3 pl-4 text-right font-mono tabular-nums text-blue-700">
                        {formatCurrency(m.pendingCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right: Upcoming Event Notifications */}
        <div className="xl:col-span-5">
          <div className="seagull-camo-surface border border-blue-200 rounded-xl p-6 shadow-xs">
            <div className="flex items-center justify-between pb-4 border-b border-blue-200/70">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#1D4ED8]" />
                <h3 className="text-base font-semibold text-slate-900">
                  Upcoming Event Notifications
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('events')}
                className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Manage Events
              </button>
            </div>

            {summary.upcomingEvents.length === 0 ? (
              <div className="py-8 text-center">
                <Calendar className="w-8 h-8 text-blue-300 mx-auto" />
                <p className="text-sm font-medium text-slate-700 mt-2">
                  No upcoming squad events
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Schedule an operation or briefing in Events & Briefings.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 mt-1">
                {summary.upcomingEvents.map((ev) => (
                  <div key={ev.id} className="py-3.5 first:pt-2 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold text-slate-900 leading-snug">
                        {ev.title}
                      </p>
                      <span
                        className={`text-xs font-mono tabular-nums whitespace-nowrap shrink-0 ${
                          ev.daysUntil <= 3
                            ? 'text-red-700 font-semibold'
                            : 'text-blue-700 font-medium'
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
        </div>
      </div>

      {/* Admin Oversight Quick-Approval Queue */}
      <div className="seagull-camo-surface border border-blue-200 rounded-xl p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-blue-200/70">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Pending Expense Requests
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isApprover
                ? 'Direct oversight queue — approve or reject submitted squad requests.'
                : 'Awaiting review by Commander, Deputy Commander, Team Leader, or Budget Officer.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('expenses')}
            className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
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
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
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
              <tbody className="divide-y divide-slate-100 text-sm">
                {summary.recentPendingExpenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-blue-50/30">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-900">{exp.title}</div>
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
                            })
                          }
                          className="text-blue-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                      ) : (
                        <span className="text-slate-400">None</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#0F294D]">
                      {formatCurrency(exp.amountCents)}
                    </td>
                    {isApprover && (
                      <td className="py-3 pl-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={reviewingId === exp.id}
                            onClick={() => handleQuickReview(exp.id, 'Approved')}
                            className="px-2.5 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md inline-flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            disabled={reviewingId === exp.id}
                            onClick={() => handleQuickReview(exp.id, 'Rejected')}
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

      {/* Receipt Preview Lightbox */}
      {receiptPreview && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-semibold text-slate-900 truncate">
                Receipt — {receiptPreview.title}
              </h3>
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
              alt={`Receipt for ${receiptPreview.title}`}
              className="w-full max-h-[70vh] object-contain rounded-lg bg-slate-50 border border-slate-200"
            />
          </div>
        </div>
      )}
    </div>
  );
};
