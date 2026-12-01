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
  X,
  XCircle,
} from 'lucide-react';
import {
  canApproveExpenses,
  canEditLogs,
  canManageBudgets,
  EXPENSE_CATEGORIES,
  ExpenseDTO,
} from '../shared/types';
import { compressImageFile, formatCurrency } from '../lib/api';
import { exportExpensesLogsPdf } from '../lib/pdfExport';

interface BudgetRow {
  category: string;
  threeMonthBudgetCents: number;
}

interface ExpensesViewProps {
  expenses: ExpenseDTO[];
  budgets: BudgetRow[];
  currentDesignation: string;
  onSubmitExpense: (payload: {
    title: string;
    category: string;
    amountAmount: number;
    expenseDate: string;
    description: string;
    receiptImage?: string | null;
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
    threeMonthBudgetMvr: number
  ) => Promise<void>;
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  expenses,
  budgets,
  currentDesignation,
  onSubmitExpense,
  onEditExpense,
  onDeleteExpense,
  onReviewExpense,
  onUpdateBudget,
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
  } | null>(null);

  // Submit expense form
  const todayStr = new Date().toISOString().slice(0, 10);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [amountMvr, setAmountMvr] = useState('');
  const [expenseDate, setExpenseDate] = useState(todayStr);
  const [description, setDescription] = useState('');
  const [receiptImage, setReceiptImage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Edit expense log modal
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

  // Budget edit form
  const [budgetDrafts, setBudgetDrafts] = useState<Record<string, string>>({});

  const isApprover = canApproveExpenses(currentDesignation);
  const isLogEditor = canEditLogs(currentDesignation);
  const isBudgetAdmin = canManageBudgets(currentDesignation);

  const filtered = expenses.filter((e) => {
    const matchStatus = statusFilter === 'All' || e.status === statusFilter;
    const matchCat = categoryFilter === 'All' || e.category === categoryFilter;
    return matchStatus && matchCat;
  });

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

  const handleOpenBudgetModal = () => {
    const drafts: Record<string, string> = {};
    for (const b of budgets) {
      drafts[b.category] = String((b.threeMonthBudgetCents / 100).toFixed(0));
    }
    setBudgetDrafts(drafts);
    setShowBudgetModal(true);
  };

  const handleSaveBudgets = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      for (const cat of EXPENSE_CATEGORIES) {
        const val = Number(budgetDrafts[cat] ?? '0');
        if (Number.isFinite(val) && val >= 0) {
          await onUpdateBudget(cat, val);
        }
      }
      setShowBudgetModal(false);
    } finally {
      setSubmitting(false);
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
      });
      setTitle('');
      setAmountMvr('');
      setDescription('');
      setReceiptImage(null);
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

  return (
    <div className="space-y-6">
      {/* Filter & Action Toolbar */}
      <div className="seagull-camo-surface border border-blue-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-white/75 border border-blue-200/70 rounded-lg">
            {['All', 'Pending', 'Approved', 'Rejected'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[#1D4ED8] text-white shadow-sm'
                    : 'text-slate-700 hover:bg-white/80 hover:text-[#0F294D]'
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
            className="px-3 py-2 text-xs font-medium border border-blue-200 rounded-lg bg-white/95 text-slate-700 focus:outline-none focus:border-blue-600"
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
            className="px-3.5 py-2 text-xs font-medium text-[#0F294D] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-[#1D4ED8]" />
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
              onClick={handleOpenBudgetModal}
              className="px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>3-Mo Budget Caps</span>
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
            className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-blue-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Submit Expense</span>
          </button>
        </div>
      </div>

      {/* Expense Ledger Table */}
      <div className="seagull-camo-surface border border-blue-200 rounded-xl overflow-hidden shadow-xs">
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
                <tr className="bg-white/65 border-b border-blue-200 text-xs font-medium text-slate-600">
                  <th className="py-3 px-5">Expense & Notes</th>
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Receipt</th>
                  <th className="py-3 px-4 text-right">Amount (MVR)</th>
                  <th className="py-3 px-4">Status</th>
                  {(isApprover || isLogEditor) && (
                    <th className="py-3 px-5 text-right">Oversight & Logs</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((exp) => (
                  <tr key={exp.id} className="hover:bg-blue-50/30">
                    <td className="py-3.5 px-5 max-w-xs">
                      <p className="font-medium text-slate-900">{exp.title}</p>
                      {exp.description && (
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                          {exp.description}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <p className="font-medium text-slate-900">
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
                            })
                          }
                          className="text-blue-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>View Receipt</span>
                        </button>
                      ) : (
                        <span className="text-slate-400">None</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#0F294D] whitespace-nowrap">
                      {formatCurrency(exp.amountCents)}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <span
                        className={`font-semibold inline-flex items-center gap-1 ${
                          exp.status === 'Approved'
                            ? 'text-emerald-700'
                            : exp.status === 'Rejected'
                            ? 'text-red-700'
                            : 'text-blue-700'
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
                                className="px-2.5 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md cursor-pointer"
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
                                className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer"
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

      {/* Submit Expense Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-lg my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-semibold text-slate-900">
                Submit Squad Expense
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
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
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
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-600"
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
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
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
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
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
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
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
                  <label className="w-full py-4 px-3 border border-dashed border-blue-300 bg-blue-50/40 hover:bg-blue-50 rounded-lg flex flex-col items-center justify-center gap-1.5 text-xs text-blue-700 cursor-pointer transition-colors">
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
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  {submitting ? 'Submitting...' : 'Submit for Approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Expense Log Modal (Commander, Deputy Commander, Team Leader) */}
      {editTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-lg my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-semibold text-slate-900">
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
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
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
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-600"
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
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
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
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Log Status
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-600"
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
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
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
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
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
                      <label className="text-xs text-blue-700 hover:underline cursor-pointer">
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
                  <label className="w-full py-3 px-3 border border-dashed border-blue-300 bg-blue-50/40 hover:bg-blue-50 rounded-lg flex items-center justify-center gap-1.5 text-xs text-blue-700 cursor-pointer">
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
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Save Expense Log'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Review Decision Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-lg">
            <h3 className="text-base font-semibold text-slate-900">
              Confirm {reviewTarget.decision === 'Approved' ? 'Approval' : 'Rejection'}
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
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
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
                      ? 'bg-blue-600 hover:bg-blue-700'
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

      {/* 3-Month Budget Allocations Modal */}
      {showBudgetModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  3-Month Category Budget Caps
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Adjust rolling 3-month squad allocations in MVR.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBudgetModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveBudgets} className="mt-4 space-y-3">
              {EXPENSE_CATEGORIES.map((cat) => (
                <div key={cat} className="flex items-center justify-between gap-4">
                  <label className="text-sm font-medium text-slate-700">
                    {cat}
                  </label>
                  <div className="relative w-44">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400">
                      MVR
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="100"
                      value={budgetDrafts[cat] ?? '0'}
                      onChange={(e) =>
                        setBudgetDrafts((prev) => ({
                          ...prev,
                          [cat]: e.target.value,
                        }))
                      }
                      className="w-full pl-12 pr-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 text-right"
                    />
                  </div>
                </div>
              ))}
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowBudgetModal(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Save Budget Caps'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receipt Image Lightbox Modal */}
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
