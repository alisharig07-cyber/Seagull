import React, { useEffect, useState } from 'react';
import { Upload, UserCheck, X } from 'lucide-react';
import {
  BudgetAllocationDTO,
  DashboardSummaryDTO,
  EXPENSE_CATEGORIES,
  SquadMemberDTO,
} from '../shared/types';
import { compressImageFile, formatCurrency } from '../lib/api';

interface BudgetUploadModalProps {
  isOpen: boolean;
  initialMode?: 'upload' | 'totals';
  isBudgetOfficer?: boolean;
  currentMemberId?: number;
  members: SquadMemberDTO[];
  budgets?: BudgetAllocationDTO[];
  summary?: DashboardSummaryDTO | null;
  onClose: () => void;
  onUploadContribution: (payload: {
    memberId: number;
    category: string;
    amountMvr: number;
    contributionDate: string;
    note: string;
    receiptImage?: string | null;
    addToBudgetTotals: boolean;
  }) => Promise<void>;
  onUpdateBudget?: (
    category: string,
    payload: {
      threeMonthBudgetMvr?: number;
      monthlyBudgetMvr?: number;
      allTimeBudgetMvr?: number;
    }
  ) => Promise<void>;
}

export const BudgetUploadModal: React.FC<BudgetUploadModalProps> = ({
  isOpen,
  initialMode = 'upload',
  isBudgetOfficer = true,
  currentMemberId,
  members,
  budgets = [],
  summary,
  onClose,
  onUploadContribution,
  onUpdateBudget,
}) => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [mode, setMode] = useState<'upload' | 'totals'>(
    isBudgetOfficer ? initialMode : 'upload'
  );

  // Upload budget contribution state
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [amountMvr, setAmountMvr] = useState('');
  const [contributionDate, setContributionDate] = useState(todayStr);
  const [note, setNote] = useState('');
  const [receiptImage, setReceiptImage] = useState<string | null>(null);
  const [addToBudgetTotals, setAddToBudgetTotals] = useState(true);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Direct category totals state
  const [budgetDrafts, setBudgetDrafts] = useState<
    Record<string, { monthly: string; threeMonth: string; allTime: string }>
  >({});

  useEffect(() => {
    if (!isOpen) return;
    setMode(isBudgetOfficer ? initialMode : 'upload');
    setUploadError(null);
    if (!selectedMemberId) {
      if (currentMemberId) {
        setSelectedMemberId(String(currentMemberId));
      } else if (members.length > 0) {
        setSelectedMemberId(String(members[0].id));
      }
    }

    const fmt = (cents: number) =>
      String((cents / 100).toFixed(2).replace(/\.00$/, ''));
    const drafts: Record<
      string,
      { monthly: string; threeMonth: string; allTime: string }
    > = {};
    for (const cat of EXPENSE_CATEGORIES) {
      const budgetRow = budgets.find((b) => b.category === cat);
      const sliceRow = summary?.pieChartSlices.find((s) => s.category === cat);
      const threeMo =
        budgetRow?.threeMonthBudgetCents ?? sliceRow?.allocatedCents ?? 0;
      const monthly =
        budgetRow?.monthlyBudgetCents ?? sliceRow?.monthlyBudgetCents ?? 0;
      const allTime =
        budgetRow?.allTimeBudgetCents ?? sliceRow?.allTimeBudgetCents ?? 0;
      drafts[cat] = {
        monthly: fmt(monthly),
        threeMonth: fmt(threeMo),
        allTime: fmt(allTime),
      };
    }
    setBudgetDrafts(drafts);
  }, [isOpen, initialMode, isBudgetOfficer, currentMemberId, members, budgets, summary]);

  if (!isOpen) return null;

  const handleReceiptChange = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    try {
      const compressed = await compressImageFile(file, 1200, 0.8);
      setReceiptImage(compressed);
    } catch (err: any) {
      setUploadError(err.message || 'Failed to load receipt image.');
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    const parsedId = Number(selectedMemberId);
    const parsedAmount = Number(amountMvr);
    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      setUploadError('Please select a specific staff member.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setUploadError('Please enter a valid positive MVR amount.');
      return;
    }
    if (!isBudgetOfficer && !receiptImage) {
      setUploadError(
        'Please attach a receipt image before submitting to the budget.'
      );
      return;
    }
    setSaving(true);
    try {
      await onUploadContribution({
        memberId: parsedId,
        category,
        amountMvr: parsedAmount,
        contributionDate,
        note,
        receiptImage,
        addToBudgetTotals: isBudgetOfficer ? addToBudgetTotals : false,
      });
      setAmountMvr('');
      setNote('');
      setReceiptImage(null);
      onClose();
    } catch (err: any) {
      setUploadError(err.message || 'Failed to upload staff budget entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTotals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateBudget) return;
    setSaving(true);
    try {
      for (const cat of EXPENSE_CATEGORIES) {
        const entry = budgetDrafts[cat];
        const monthlyVal = Number(entry?.monthly ?? '0');
        const threeMonthVal = Number(entry?.threeMonth ?? '0');
        const allTimeVal = Number(entry?.allTime ?? '0');
        await onUpdateBudget(cat, {
          monthlyBudgetMvr:
            Number.isFinite(monthlyVal) && monthlyVal >= 0 ? monthlyVal : 0,
          threeMonthBudgetMvr:
            Number.isFinite(threeMonthVal) && threeMonthVal >= 0
              ? threeMonthVal
              : 0,
          allTimeBudgetMvr:
            Number.isFinite(allTimeVal) && allTimeVal >= 0 ? allTimeVal : 0,
        });
      }
      onClose();
    } catch (err: any) {
      setUploadError(err.message || 'Failed to update budget allocations.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#171B26]/65 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-[#5D6BB4]/35 rounded-2xl w-full max-w-2xl p-6 shadow-xl my-8">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-semibold text-[#262A34]">
              {isBudgetOfficer
                ? 'Upload Budget & Staff Contributions (MVR)'
                : 'Upload Receipt to Budget (MVR)'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isBudgetOfficer
                ? 'Select a specific staff member when uploading a budget amount, or adjust category totals.'
                : 'Select the contributing staff member and attach the receipt image for Budget Officer approval.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher (Budget Officer Only) */}
        {isBudgetOfficer && onUpdateBudget && (
          <div className="mt-4 inline-flex items-center gap-1 p-1 bg-[#E9EFFA] border border-[#5D6BB4]/30 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setUploadError(null);
                setMode('upload');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'upload'
                  ? 'bg-[#384375] text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white/80'
              }`}
            >
              Upload Budget by Staff
            </button>
            <button
              type="button"
              onClick={() => {
                setUploadError(null);
                setMode('totals');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'totals'
                  ? 'bg-[#384375] text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white/80'
              }`}
            >
              Edit Category Totals
            </button>
          </div>
        )}

        {uploadError && (
          <p className="mt-3 text-xs text-red-700 bg-red-50 border border-red-200 p-2.5 rounded-lg">
            {uploadError}
          </p>
        )}

        {mode === 'upload' ? (
          <form onSubmit={handleUploadSubmit} className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Contributing Staff Member
              </label>
              <div className="relative">
                <select
                  required
                  aria-label="Contributing Staff Member"
                  value={selectedMemberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#384375]"
                >
                  <option value="" disabled>
                    Select a squad staff member...
                  </option>
                  {members.map((m) => (
                    <option key={m.id} value={String(m.id)}>
                      {m.rank} {m.name} ({m.serviceNumber}) — {m.designation}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5 text-[#384375]" />
                <span>
                  This amount will be credited to the selected staff member&apos;s contribution record.
                </span>
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Budget Category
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
                  placeholder="1500.00"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Contribution Date
                </label>
                <input
                  type="date"
                  required
                  value={contributionDate}
                  onChange={(e) => setContributionDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Reference / Notes (optional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g., Monthly squad contribution, Event funding deposit..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {isBudgetOfficer
                  ? 'Upload Deposit Slip / Budget Receipt (optional)'
                  : 'Upload Receipt Image (required)'}
              </label>
              {receiptImage ? (
                <div className="space-y-2">
                  <img
                    src={receiptImage}
                    alt="Budget deposit slip preview"
                    className="w-full h-32 object-cover rounded-lg border border-slate-200"
                  />
                  <button
                    type="button"
                    onClick={() => setReceiptImage(null)}
                    className="text-xs text-red-600 hover:underline cursor-pointer"
                  >
                    Remove Image
                  </button>
                </div>
              ) : (
                <label className="w-full py-3.5 px-3 border border-dashed border-[#5D6BB4]/50 bg-[#E9EFFA]/60 hover:bg-[#E9EFFA] rounded-lg flex items-center justify-center gap-2 text-xs text-[#384375] cursor-pointer transition-colors">
                  <Upload className="w-4 h-4" />
                  <span>Click to attach slip or receipt image</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => handleReceiptChange(e.target.files?.[0])}
                  />
                </label>
              )}
            </div>

            {isBudgetOfficer ? (
              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[#EDF2FC] border border-[#5D6BB4]/30 text-xs text-[#262A34] cursor-pointer">
                <input
                  type="checkbox"
                  checked={addToBudgetTotals}
                  onChange={(e) => setAddToBudgetTotals(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-[#384375] focus:ring-[#384375]"
                />
                <span>
                  Automatically add this amount to the squad&apos;s{' '}
                  <strong>All-Time</strong>, <strong>3-Month</strong>, and{' '}
                  <strong>Monthly</strong> budget totals (based on the contribution date).
                </span>
              </label>
            ) : (
              <div className="p-3 rounded-lg bg-[#EDF2FC] border border-[#5D6BB4]/30 text-xs text-[#262A34]">
                Once approved by a <strong>Budget Officer</strong>, this receipt amount will automatically update the squad&apos;s{' '}
                <strong>Total</strong>, <strong>3-Month</strong>, and{' '}
                <strong>Monthly</strong> amounts, the pie chart, and staff contributions.
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || members.length === 0}
                className="px-4 py-2 text-xs font-medium text-white bg-[#384375] hover:bg-[#2A335C] rounded-lg cursor-pointer disabled:opacity-50"
              >
                {saving
                  ? 'Uploading...'
                  : isBudgetOfficer
                  ? 'Upload Budget Contribution'
                  : 'Submit Receipt for Approval'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSaveTotals} className="mt-4 space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="py-2 pr-3 font-semibold">Category</th>
                    <th className="py-2 px-2 font-semibold text-right">
                      Monthly Budget (MVR)
                    </th>
                    <th className="py-2 px-2 font-semibold text-right">
                      3-Month Budget (MVR)
                    </th>
                    <th className="py-2 pl-2 font-semibold text-right">
                      All-Time Total (MVR)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {EXPENSE_CATEGORIES.map((cat) => {
                    const entry = budgetDrafts[cat] ?? {
                      monthly: '0',
                      threeMonth: '0',
                      allTime: '0',
                    };
                    return (
                      <tr key={cat}>
                        <td className="py-3 pr-3 font-medium text-sm text-slate-800 whitespace-nowrap">
                          {cat}
                        </td>
                        <td className="py-3 px-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={entry.monthly}
                            onChange={(e) =>
                              setBudgetDrafts((prev) => ({
                                ...prev,
                                [cat]: {
                                  ...(prev[cat] ?? {
                                    monthly: '0',
                                    threeMonth: '0',
                                    allTime: '0',
                                  }),
                                  monthly: e.target.value,
                                },
                              }))
                            }
                            aria-label={`${cat} monthly budget MVR`}
                            className="w-full min-w-[110px] px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375] text-right"
                          />
                        </td>
                        <td className="py-3 px-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={entry.threeMonth}
                            onChange={(e) =>
                              setBudgetDrafts((prev) => ({
                                ...prev,
                                [cat]: {
                                  ...(prev[cat] ?? {
                                    monthly: '0',
                                    threeMonth: '0',
                                    allTime: '0',
                                  }),
                                  threeMonth: e.target.value,
                                },
                              }))
                            }
                            aria-label={`${cat} 3-month budget MVR`}
                            className="w-full min-w-[110px] px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375] text-right"
                          />
                        </td>
                        <td className="py-3 pl-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={entry.allTime}
                            onChange={(e) =>
                              setBudgetDrafts((prev) => ({
                                ...prev,
                                [cat]: {
                                  ...(prev[cat] ?? {
                                    monthly: '0',
                                    threeMonth: '0',
                                    allTime: '0',
                                  }),
                                  allTime: e.target.value,
                                },
                              }))
                            }
                            aria-label={`${cat} all-time budget MVR`}
                            className="w-full min-w-[110px] px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375] text-right"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t border-slate-200 bg-[#E9EFFA] text-xs font-semibold text-[#262A34]">
                  <tr>
                    <td className="py-2.5 pr-3">Calculated Total</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                      {formatCurrency(
                        EXPENSE_CATEGORIES.reduce(
                          (sum, cat) =>
                            sum +
                            Math.round(
                              (Number(budgetDrafts[cat]?.monthly) || 0) * 100
                            ),
                          0
                        )
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                      {formatCurrency(
                        EXPENSE_CATEGORIES.reduce(
                          (sum, cat) =>
                            sum +
                            Math.round(
                              (Number(budgetDrafts[cat]?.threeMonth) || 0) * 100
                            ),
                          0
                        )
                      )}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono tabular-nums">
                      {formatCurrency(
                        EXPENSE_CATEGORIES.reduce(
                          (sum, cat) =>
                            sum +
                            Math.round(
                              (Number(budgetDrafts[cat]?.allTime) || 0) * 100
                            ),
                          0
                        )
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-white bg-[#384375] hover:bg-[#2A335C] rounded-lg cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Category Totals'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
