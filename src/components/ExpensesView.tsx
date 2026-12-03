import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Image as ImageIcon,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  Upload,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  BudgetAllocationDTO,
  BudgetContributionDTO,
  canApproveExpenses,
  canEditExpenseLogs,
  canManageBudgets,
  DashboardSummaryDTO,
  EXPENSE_CATEGORIES,
  ExpenseDTO,
  isBudgetOfficer,
  SquadMemberDTO,
} from '../shared/types';
import { compressImageFile, formatCurrency } from '../lib/api';
import { exportExpensesLogsPdf } from '../lib/pdfExport';
import { BudgetUploadModal } from './BudgetUploadModal';
import { BudgetPieChart } from './BudgetPieChart';
import { StaffContributionsCard } from './StaffContributionsCard';

interface ExpensesViewProps {
  expenses: ExpenseDTO[];
  budgets: BudgetAllocationDTO[];
  budgetContributions?: BudgetContributionDTO[];
  members?: SquadMemberDTO[];
  summary?: DashboardSummaryDTO | null;
  currentMemberId?: number;
  currentDesignation: string;
  onSubmitExpense: (payload: {
    title: string;
    category: string;
    amountAmount: number;
    expenseDate: string;
    description: string;
    receiptImage?: string | null;
    recordAsApproved?: boolean;
  }) => Promise<void>;
  onEditExpense: (
    id: number,
    payload: {
      title?: string;
      category?: string;
      amountAmount?: number;
      expenseDate?: string;
      description?: string;
      status?: string;
      reviewNote?: string | null;
      receiptImage?: string | null;
    }
  ) => Promise<void>;
  onDeleteExpense: (id: number) => Promise<void>;
  onReviewExpense: (
    id: number,
    decision: 'Approved' | 'Rejected',
    reviewNote?: string
  ) => Promise<void>;
  onUpdateBudget: (
    category: string,
    payload: {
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
    reviewNote?: string
  ) => Promise<void>;
  onDeleteContribution?: (id: number) => Promise<void>;
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  expenses,
  budgets,
  budgetContributions = [],
  members = [],
  summary,
  currentMemberId,
  currentDesignation,
  onSubmitExpense,
  onEditExpense,
  onDeleteExpense,
  onReviewExpense,
  onUpdateBudget,
  onUploadContribution,
  onReviewContribution,
  onDeleteContribution,
}) => {
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<{
    expense: ExpenseDTO;
    decision: 'Approved' | 'Rejected';
  } | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [receiptPreview, setReceiptPreview] = useState<{
    title: string;
    imageUrl: string;
    amountCents?: number;
    expenseDate?: string;
  } | null>(null);

  // Submit expense form
  const todayStr = new Date().toISOString().slice(0, 10);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [amountMvr, setAmountMvr] = useState('');
  const [expenseDate, setExpenseDate] = useState(todayStr);
  const [description, setDescription] = useState('');
  const [receiptImage, setReceiptImage] = useState<string | null>(null);
  const [recordAsApproved, setRecordAsApproved] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Edit expense log modal (Budget Officer only)
  const [editTarget, setEditTarget] = useState<ExpenseDTO | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [editAmountMvr, setEditAmountMvr] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editStatus, setEditStatus] = useState('Pending');
  const [editDesc, setEditDesc] = useState('');
  const [editReviewNote, setEditReviewNote] = useState('');
  const [editReceipt, setEditReceipt] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [reviewingContributionId, setReviewingContributionId] = useState<
    number | null
  >(null);
  const [contributionNotice, setContributionNotice] = useState<string | null>(
    null
  );

  const [budgetModalMode, setBudgetModalMode] = useState<'upload' | 'totals'>('upload');

  const userIsBudgetOfficer = isBudgetOfficer(currentDesignation);
  const isApprover = canApproveExpenses(currentDesignation);
  const isLogEditor = canEditExpenseLogs(currentDesignation);
  const isBudgetAdmin = canManageBudgets(currentDesignation);
  const pendingContributions =
    summary?.pendingBudgetContributions ??
    budgetContributions.filter((c) => c.status === 'Pending');

  const filtered = expenses.filter((e) => {
    const matchStatus = statusFilter === 'All' || e.status === statusFilter;
    const matchCat = categoryFilter === 'All' || e.category === categoryFilter;
    return matchStatus && matchCat;
  });

  const memberReceiptItems =
    summary?.uploadedReceipts && summary.uploadedReceipts.length > 0
      ? summary.uploadedReceipts
      : expenses
          .filter((e) => Boolean(e.receiptImage))
          .map((e) => ({
            id: e.id,
            title: e.title,
            amountCents: e.amountCents,
            expenseDate: e.expenseDate,
            receiptImage: e.receiptImage!,
            status: e.status,
          }));

  const handleReceiptUpload = async (
    file: File | undefined,
    setter: (val: string | null) => void,
    errorSetter: (err: string | null) => void
  ) => {
    if (!file) return;
    errorSetter(null);
    try {
      const compressed = await compressImageFile(file, 1200, 0.8);
      setter(compressed);
    } catch (err: any) {
      errorSetter(err.message || 'Failed to load receipt image.');
    }
  };

  const handleOpenBudgetModal = (mode: 'upload' | 'totals' = 'upload') => {
    setBudgetModalMode(mode);
    setShowBudgetModal(true);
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

  const handleReviewContributionClick = async (
    id: number,
    decision: 'Approved' | 'Rejected'
  ) => {
    if (!onReviewContribution || reviewingContributionId !== null) return;
    setReviewingContributionId(id);
    try {
      await onReviewContribution(id, decision);
    } finally {
      setReviewingContributionId(null);
    }
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await onSubmitExpense({
        title,
        category,
        amountAmount: Number(amountMvr),
        expenseDate,
        description,
        receiptImage,
        recordAsApproved: userIsBudgetOfficer ? recordAsApproved : false,
      });
      setTitle('');
      setAmountMvr('');
      setDescription('');
      setReceiptImage(null);
      setRecordAsApproved(true);
      setShowSubmitModal(false);
    } catch (err: any) {
      setFormError(err.message || 'Failed to submit expense');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (exp: ExpenseDTO) => {
    setEditTarget(exp);
    setEditTitle(exp.title);
    setEditCategory(
      EXPENSE_CATEGORIES.includes(exp.category as any)
        ? exp.category
        : EXPENSE_CATEGORIES[0]
    );
    setEditAmountMvr((exp.amountCents / 100).toFixed(2));
    setEditDate(exp.expenseDate);
    setEditStatus(exp.status);
    setEditDesc(exp.description);
    setEditReviewNote(exp.reviewNote || '');
    setEditReceipt(exp.receiptImage);
    setEditError(null);
  };

  const handleEditExpenseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditError(null);
    setSubmitting(true);
    try {
      await onEditExpense(editTarget.id, {
        title: editTitle,
        category: editCategory,
        amountAmount: Number(editAmountMvr),
        expenseDate: editDate,
        status: editStatus,
        description: editDesc,
        reviewNote: editReviewNote.trim() || null,
        receiptImage: editReceipt,
      });
      setEditTarget(null);
    } catch (err: any) {
      setEditError(err.message || 'Failed to update expense log.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteClick = async (id: number) => {
    if (deletingId !== null) return;
    setDeletingId(id);
    try {
      await onDeleteExpense(id);
    } finally {
      setDeletingId(null);
    }
  };

  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setSubmitting(true);
    try {
      await onReviewExpense(
        reviewTarget.expense.id,
        reviewTarget.decision,
        reviewNote
      );
      setReviewNote('');
      setReviewTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Date',
      'Title',
      'Category',
      'Amount (MVR)',
      'Status',
      'Submitted By',
      'Service No',
      'Has Receipt',
    ];
    const rows = filtered.map((e) => [
      String(e.id),
      e.expenseDate,
      `"${e.title.replace(/"/g, '""')}"`,
      e.category,
      (e.amountCents / 100).toFixed(2),
      e.status,
      `"${e.memberRank} ${e.memberName}"`,
      e.memberServiceNumber,
      e.receiptImage ? 'Yes' : 'No',
    ]);
    const csv = [headers, ...rows].map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `seagull-expenses-${todayStr}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const allTimeBudgetCents =
    summary?.totalAllocatedAllTimeCents ??
    budgets.reduce((s, b) => s + b.allTimeBudgetCents, 0);
  const monthlyBudgetCents =
    summary?.totalAllocatedMonthlyCents ??
    budgets.reduce((s, b) => s + b.monthlyBudgetCents, 0);

  return (
    <div className="space-y-6">
      {!userIsBudgetOfficer ? (
        <>
          {/* Member View: Total Amount, Monthly Amount & Dual Pie Charts */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">
                  Total Amount (All-Time)
                </span>
                <Wallet className="w-4 h-4 text-[#384375]" />
              </div>
              <p className="text-2xl font-semibold font-mono tabular-nums text-[#262A34] mt-2">
                {formatCurrency(allTimeBudgetCents)}
              </p>
              <p className="text-xs text-slate-600 mt-1.5 font-mono tabular-nums">
                Total Approved Spend:{' '}
                {formatCurrency(summary?.totalApprovedAllTimeCents ?? 0)}
              </p>
            </div>

            <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">
                  Monthly Amount
                  {summary?.currentMonthLabel
                    ? ` (${summary.currentMonthLabel})`
                    : ''}
                </span>
                <Wallet className="w-4 h-4 text-[#384375]" />
              </div>
              <p className="text-2xl font-semibold font-mono tabular-nums text-[#262A34] mt-2">
                {formatCurrency(monthlyBudgetCents)}
              </p>
              <p className="text-xs text-slate-600 mt-1.5 font-mono tabular-nums">
                Monthly Approved Spend:{' '}
                {formatCurrency(summary?.totalApprovedCurrentMonthCents ?? 0)}
              </p>
            </div>
          </div>

          {summary && (
            <BudgetPieChart
              slices={summary.pieChartSlices}
              windowLabel={summary.currentMonthLabel}
              totalAllocatedMonthlyCents={summary.totalAllocatedMonthlyCents}
              totalAllocatedAllTimeCents={summary.totalAllocatedAllTimeCents}
              totalSpentMonthlyCents={summary.totalApprovedCurrentMonthCents}
              totalSpentAllTimeCents={summary.totalApprovedAllTimeCents}
              canManageBudget={false}
            />
          )}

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

          {/* Action Toolbar for Members: Upload Receipt to Budget + Submit Expense */}
          <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
            <div>
              <h2 className="text-base font-semibold text-[#262A34]">
                Uploaded Receipt Images ({memberReceiptItems.length})
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                View uploaded squad receipt images, upload receipts to the budget, or submit expense claims.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {onUploadContribution && (
                <button
                  type="button"
                  onClick={() => handleOpenBudgetModal('upload')}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#4E5DA8] hover:bg-[#384375] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Receipt to Budget</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setReceiptImage(null);
                  setCategory(EXPENSE_CATEGORIES[0]);
                  setShowSubmitModal(true);
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-[#384375] hover:bg-[#2A335C] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Submit Expense</span>
              </button>
            </div>
          </div>

          {/* Uploaded Receipt Images Gallery Grid */}
          {memberReceiptItems.length === 0 ? (
            <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-12 text-center shadow-xs">
              <ImageIcon className="w-9 h-9 text-[#5D6BB4]/50 mx-auto" />
              <p className="text-sm font-medium text-slate-700 mt-2">
                No uploaded receipt images yet
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Upload a budget receipt or submit an expense with an attached receipt image to display it here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {memberReceiptItems.map((rec) => (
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
                  className="group text-left seagull-camo-surface border border-[#5D6BB4]/35 hover:border-[#384375] rounded-xl overflow-hidden shadow-xs transition-colors cursor-pointer"
                >
                  <div className="aspect-[4/3] bg-[#E9EFFA] overflow-hidden">
                    <img
                      src={rec.receiptImage}
                      alt={`Uploaded receipt ${rec.expenseDate}`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  </div>
                  <div className="p-3.5 space-y-1">
                    <p className="text-sm font-mono tabular-nums font-semibold text-[#262A34]">
                      {formatCurrency(rec.amountCents)}
                    </p>
                    <p className="text-xs font-mono tabular-nums text-slate-500">
                      {rec.expenseDate}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}

          <StaffContributionsCard
            staffContributions={summary?.staffContributions ?? []}
            currentMonthLabel={summary?.currentMonthLabel}
            onUploadBudget={
              onUploadContribution
                ? () => handleOpenBudgetModal('upload')
                : undefined
            }
          />
        </>
      ) : (
        <>
          {/* Budget Officer Full Financial & Oversight View */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">
                  All-Time Total Budget
                </span>
                {isBudgetAdmin && (
                  <button
                    type="button"
                    onClick={() => handleOpenBudgetModal('totals')}
                    className="text-[11px] font-medium text-[#384375] hover:underline cursor-pointer"
                  >
                    Edit
                  </button>
                )}
              </div>
              <p className="text-xl font-semibold font-mono tabular-nums text-[#262A34] mt-1.5">
                {formatCurrency(allTimeBudgetCents)}
              </p>
              <p className="text-[11px] text-slate-600 mt-1 font-mono tabular-nums">
                {summary
                  ? `Approved Spend: ${formatCurrency(
                      summary.totalApprovedAllTimeCents
                    )} · Left: ${formatCurrency(
                      Math.max(0, summary.remainingAllTimeCents)
                    )}`
                  : 'Total allocated budget of all time'}
              </p>
            </div>

            <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">
                  Monthly Total Budget
                  {summary?.currentMonthLabel
                    ? ` (${summary.currentMonthLabel})`
                    : ''}
                </span>
                {isBudgetAdmin && (
                  <button
                    type="button"
                    onClick={() => handleOpenBudgetModal('totals')}
                    className="text-[11px] font-medium text-[#384375] hover:underline cursor-pointer"
                  >
                    Edit
                  </button>
                )}
              </div>
              <p className="text-xl font-semibold font-mono tabular-nums text-[#262A34] mt-1.5">
                {formatCurrency(monthlyBudgetCents)}
              </p>
              <p className="text-[11px] text-slate-600 mt-1 font-mono tabular-nums">
                {summary
                  ? `Month Spend: ${formatCurrency(
                      summary.totalApprovedCurrentMonthCents
                    )} · Left: ${formatCurrency(
                      Math.max(0, summary.remainingMonthlyCents)
                    )}`
                  : 'Current monthly budget allocation'}
              </p>
            </div>
          </div>

          {summary && (
            <BudgetPieChart
              slices={summary.pieChartSlices}
              windowLabel={summary.currentMonthLabel}
              totalAllocatedMonthlyCents={summary.totalAllocatedMonthlyCents}
              totalAllocatedAllTimeCents={summary.totalAllocatedAllTimeCents}
              totalSpentMonthlyCents={summary.totalApprovedCurrentMonthCents}
              totalSpentAllTimeCents={summary.totalApprovedAllTimeCents}
              canManageBudget={isBudgetAdmin}
              onManageBudget={() => handleOpenBudgetModal('upload')}
              onUploadSpending={() => {
                setFormError(null);
                setReceiptImage(null);
                setRecordAsApproved(true);
                setCategory(EXPENSE_CATEGORIES[0]);
                setShowSubmitModal(true);
              }}
            />
          )}

          {/* Filter & Action Toolbar */}
          <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 p-1 bg-white/80 border border-[#5D6BB4]/30 rounded-lg">
                {['All', 'Pending', 'Approved', 'Rejected'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === st
                        ? 'bg-[#384375] text-white shadow-sm'
                        : 'text-slate-700 hover:bg-white hover:text-[#262A34]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <select
                aria-label="Filter by expense category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 text-xs font-medium border border-[#5D6BB4]/35 rounded-lg bg-white/95 text-slate-700 focus:outline-none focus:border-[#384375]"
              >
                <option value="All">All Categories</option>
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  exportExpensesLogsPdf(
                    filtered,
                    `${statusFilter} / ${categoryFilter}`
                  )
                }
                className="px-3.5 py-2 text-xs font-medium text-[#262A34] bg-[#E9EFFA] border border-[#5D6BB4]/35 hover:bg-[#DCE4F4] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-[#384375]" />
                <span>Export PDF</span>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>

              {isBudgetAdmin && (
                <button
                  type="button"
                  onClick={() => handleOpenBudgetModal('upload')}
                  className="px-3.5 py-2 text-xs font-medium text-[#384375] bg-[#E9EFFA] hover:bg-[#DCE4F4] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Upload / Edit Budgets</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setReceiptImage(null);
                  setRecordAsApproved(true);
                  setCategory(EXPENSE_CATEGORIES[0]);
                  setShowSubmitModal(true);
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-[#384375] hover:bg-[#2A335C] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{userIsBudgetOfficer ? 'Upload Spending' : 'Submit Expense'}</span>
              </button>
            </div>
          </div>

          {/* Expense Ledger Table */}
          <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl overflow-hidden shadow-xs">
            {filtered.length === 0 ? (
              <div className="p-12 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No expense requests match the selected filters
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Submit a new squad expense or clear filters to view the SQL ledger.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-white/75 border-b border-[#5D6BB4]/25 text-xs font-medium text-slate-600">
                      <th className="py-3 px-5">Expense &amp; Notes</th>
                      <th className="py-3 px-4">Member</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Receipt</th>
                      <th className="py-3 px-4 text-right">Amount (MVR)</th>
                      <th className="py-3 px-4">Status</th>
                      {(isApprover || isLogEditor) && (
                        <th className="py-3 px-5 text-right">Oversight &amp; Logs</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE4F4] text-sm">
                    {filtered.map((exp) => (
                      <tr key={exp.id} className="hover:bg-[#E9EFFA]/45">
                        <td className="py-3.5 px-5 max-w-xs">
                          <p className="font-medium text-[#262A34]">
                            {exp.title}
                          </p>
                          {exp.description && (
                            <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                              {exp.description}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <p className="font-medium text-[#262A34]">
                            {exp.memberRank} {exp.memberName}
                          </p>
                          <p className="text-slate-500 font-mono">
                            {exp.memberServiceNumber} · {exp.memberDesignation}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-700">
                          {exp.category}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {exp.expenseDate}
                        </td>
                        <td className="py-3.5 px-4 text-xs whitespace-nowrap">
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
                              <span>View Receipt</span>
                            </button>
                          ) : (
                            <span className="text-slate-400">None</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#262A34] whitespace-nowrap">
                          {formatCurrency(exp.amountCents)}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <span
                            className={`font-semibold inline-flex items-center gap-1 ${
                              exp.status === 'Approved'
                                ? 'text-emerald-700'
                                : exp.status === 'Rejected'
                                ? 'text-red-700'
                                : 'text-[#384375]'
                            }`}
                          >
                            {exp.status === 'Approved' && (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            {exp.status === 'Rejected' && (
                              <XCircle className="w-3.5 h-3.5" />
                            )}
                            {exp.status}
                          </span>
                          {exp.reviewerName && (
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              By {exp.reviewerName}
                            </p>
                          )}
                        </td>
                        {(isApprover || isLogEditor) && (
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              {isApprover && exp.status === 'Pending' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReviewNote('');
                                      setReviewTarget({
                                        expense: exp,
                                        decision: 'Approved',
                                      });
                                    }}
                                    className="px-2.5 py-1.5 text-xs font-medium bg-[#384375] hover:bg-[#2A335C] text-white rounded-md cursor-pointer"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReviewNote('');
                                      setReviewTarget({
                                        expense: exp,
                                        decision: 'Rejected',
                                      });
                                    }}
                                    className="px-2.5 py-1.5 text-xs font-medium bg-white hover:bg-red-50 text-red-700 border border-red-200 rounded-md cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                              {isLogEditor && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(exp)}
                                    className="p-1.5 text-slate-500 hover:text-[#384375] hover:bg-[#E9EFFA] rounded-md cursor-pointer"
                                    title="Edit expense log"
                                    aria-label={`Edit ${exp.title}`}
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={deletingId === exp.id}
                                    onClick={() => handleDeleteClick(exp.id)}
                                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-40 rounded-md cursor-pointer"
                                    title="Delete expense log"
                                    aria-label={`Delete ${exp.title}`}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </>
                              )}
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

          <StaffContributionsCard
            staffContributions={summary?.staffContributions ?? []}
            currentMonthLabel={summary?.currentMonthLabel}
            isBudgetOfficer={isBudgetAdmin}
            budgetContributions={budgetContributions}
            onUploadBudget={
              onUploadContribution
                ? () => handleOpenBudgetModal('upload')
                : undefined
            }
            onReviewContribution={
              onReviewContribution
                ? (id, decision) => handleReviewContributionClick(id, decision)
                : undefined
            }
            onDeleteContribution={onDeleteContribution}
            onPreviewImage={setReceiptPreview}
          />

          {pendingContributions.length > 0 && (
            <div className="seagull-camo-surface border border-[#5D6BB4]/45 rounded-xl p-6 shadow-xs">
              <div className="pb-4 border-b border-[#5D6BB4]/25">
                <h3 className="text-base font-semibold text-[#262A34]">
                  Pending Member Budget Receipts ({pendingContributions.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Approving these receipts automatically updates Monthly Squad Amount, Total Amount, staff shares, and the budget pie chart (spending amounts stay unchanged).
                </p>
              </div>
              <div className="overflow-x-auto mt-3">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#5D6BB4]/25 text-xs font-medium text-slate-600">
                      <th className="py-2.5 pr-4">Contributing Staff</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Receipt</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                      {isApprover && onReviewContribution && (
                        <th className="py-2.5 pl-4 text-right">Oversight</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE4F4] text-sm">
                    {pendingContributions.map((item) => (
                      <tr key={item.id} className="hover:bg-[#E9EFFA]/45">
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
                              <span>View Receipt</span>
                            </button>
                          ) : (
                            <span className="text-slate-400">None</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#262A34]">
                          {formatCurrency(item.amountCents)}
                        </td>
                        {isApprover && onReviewContribution && (
                          <td className="py-3 pl-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={reviewingContributionId === item.id}
                                onClick={() =>
                                  handleReviewContributionClick(
                                    item.id,
                                    'Approved'
                                  )
                                }
                                className="px-2.5 py-1.5 text-xs font-medium bg-[#384375] hover:bg-[#2A335C] text-white rounded-md cursor-pointer disabled:opacity-50"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={reviewingContributionId === item.id}
                                onClick={() =>
                                  handleReviewContributionClick(
                                    item.id,
                                    'Rejected'
                                  )
                                }
                                className="px-2.5 py-1.5 text-xs font-medium bg-white hover:bg-red-50 text-red-700 border border-red-200 rounded-md cursor-pointer disabled:opacity-50"
                              >
                                Reject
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
        </>
      )}

      {/* Submit Expense Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-[#171B26]/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#5D6BB4]/35 rounded-2xl w-full max-w-md p-6 shadow-lg my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-semibold text-[#262A34]">
                {userIsBudgetOfficer
                  ? 'Upload Spending Amount (MVR)'
                  : 'Submit Squad Expense'}
              </h3>
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <p className="mt-3 text-xs text-red-600 bg-red-50 p-2.5 rounded-lg">
                {formError}
              </p>
            )}

            <form onSubmit={handleCreateExpense} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Expense Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Event Logistics & Briefing Supplies"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#384375]"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Amount (MVR)
                  </label>
                  <input
                    type="number"
                    required
                    step="0.01"
                    min="0.01"
                    value={amountMvr}
                    onChange={(e) => setAmountMvr(e.target.value)}
                    placeholder="1250.00"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Expense Date
                </label>
                <input
                  type="date"
                  required
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Justification / Notes
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Purpose, mission code, or vendor details..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375]"
                />
              </div>

              {/* Upload Receipt Image */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Upload Receipt Image
                </label>
                {receiptImage ? (
                  <div className="space-y-2">
                    <img
                      src={receiptImage}
                      alt="Receipt preview"
                      className="w-full h-36 object-cover rounded-lg border border-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() => setReceiptImage(null)}
                      className="text-xs text-red-600 hover:underline cursor-pointer"
                    >
                      Remove Receipt Image
                    </button>
                  </div>
                ) : (
                  <label className="w-full py-4 px-3 border border-dashed border-[#5D6BB4]/50 bg-[#E9EFFA]/60 hover:bg-[#E9EFFA] rounded-lg flex flex-col items-center justify-center gap-1.5 text-xs text-[#384375] cursor-pointer transition-colors">
                    <Upload className="w-4 h-4" />
                    <span>Click to upload receipt image (PNG, JPG, WebP)</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) =>
                        handleReceiptUpload(
                          e.target.files?.[0],
                          setReceiptImage,
                          setFormError
                        )
                      }
                    />
                  </label>
                )}
              </div>

              {userIsBudgetOfficer && (
                <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[#EDF2FC] border border-[#5D6BB4]/30 text-xs text-[#262A34] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={recordAsApproved}
                    onChange={(e) => setRecordAsApproved(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#384375] focus:ring-[#384375]"
                  />
                  <span>
                    Record immediately as <strong>Approved Spending</strong> (updates Spending Amount and Spending Pie Chart only — budget totals stay unchanged).
                  </span>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#384375] hover:bg-[#2A335C] rounded-lg cursor-pointer"
                >
                  {submitting
                    ? 'Submitting...'
                    : userIsBudgetOfficer && recordAsApproved
                    ? 'Upload Spending'
                    : 'Submit for Approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Expense Log Modal (Budget Officer Only) */}
      {editTarget && isLogEditor && (
        <div className="fixed inset-0 z-50 bg-[#171B26]/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#5D6BB4]/35 rounded-2xl w-full max-w-md p-6 shadow-lg my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-semibold text-[#262A34]">
                Edit Expense Log
              </h3>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && (
              <p className="mt-3 text-xs text-red-600 bg-red-50 p-2.5 rounded-lg">
                {editError}
              </p>
            )}

            <form onSubmit={handleEditExpenseSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Expense Title
                </label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#384375]"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Amount (MVR)
                  </label>
                  <input
                    type="number"
                    required
                    step="0.01"
                    min="0.01"
                    value={editAmountMvr}
                    onChange={(e) => setEditAmountMvr(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Expense Date
                  </label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Log Status
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#384375]"
                  >
                    <option value="Pending">Pending</option>
                    <option value="Approved">Approved</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Review Note
                </label>
                <input
                  type="text"
                  value={editReviewNote}
                  onChange={(e) => setEditReviewNote(e.target.value)}
                  placeholder="Optional oversight note"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Receipt Image
                </label>
                {editReceipt ? (
                  <div className="space-y-2">
                    <img
                      src={editReceipt}
                      alt="Receipt preview"
                      className="w-full h-32 object-cover rounded-lg border border-slate-200"
                    />
                    <div className="flex items-center gap-3">
                      <label className="text-xs text-[#384375] hover:underline cursor-pointer">
                        Replace Image
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) =>
                            handleReceiptUpload(
                              e.target.files?.[0],
                              setEditReceipt,
                              setEditError
                            )
                          }
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setEditReceipt(null)}
                        className="text-xs text-red-600 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="w-full py-3 px-3 border border-dashed border-[#5D6BB4]/50 bg-[#E9EFFA]/60 hover:bg-[#E9EFFA] rounded-lg flex items-center justify-center gap-1.5 text-xs text-[#384375] cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>Upload Receipt Image</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) =>
                        handleReceiptUpload(
                          e.target.files?.[0],
                          setEditReceipt,
                          setEditError
                        )
                      }
                    />
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#384375] hover:bg-[#2A335C] rounded-lg cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Save Expense Log'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Review Decision Modal (Budget Officer Only) */}
      {reviewTarget && isApprover && (
        <div className="fixed inset-0 z-50 bg-[#171B26]/60 flex items-center justify-center p-4">
          <div className="bg-white border border-[#5D6BB4]/35 rounded-2xl w-full max-w-md p-6 shadow-lg">
            <h3 className="text-base font-semibold text-[#262A34]">
              Confirm{' '}
              {reviewTarget.decision === 'Approved' ? 'Approval' : 'Rejection'}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {reviewTarget.expense.title} —{' '}
              <span className="font-mono font-semibold text-slate-800">
                {formatCurrency(reviewTarget.expense.amountCents)}
              </span>
            </p>
            <form onSubmit={handleConfirmReview} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Oversight Note (optional)
                </label>
                <textarea
                  rows={2}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Add verification note or rejection reason..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`px-4 py-2 text-xs font-medium text-white rounded-lg cursor-pointer ${
                    reviewTarget.decision === 'Approved'
                      ? 'bg-[#384375] hover:bg-[#2A335C]'
                      : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {reviewTarget.decision === 'Approved'
                    ? 'Confirm Approve'
                    : 'Confirm Reject'}
                </button>
              </div>
            </form>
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

      {/* Receipt Image Lightbox Modal */}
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
    </div>
  );
};
