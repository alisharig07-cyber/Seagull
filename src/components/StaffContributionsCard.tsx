import React, { useState } from 'react';
import {
  CheckCircle2,
  Image as ImageIcon,
  Plus,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import {
  BudgetContributionDTO,
  StaffContributionSummaryDTO,
} from '../shared/types';
import { formatCurrency } from '../lib/api';

interface StaffContributionsCardProps {
  staffContributions: StaffContributionSummaryDTO[];
  currentMonthLabel?: string;
  isBudgetOfficer?: boolean;
  budgetContributions?: BudgetContributionDTO[];
  onUploadBudget?: () => void;
  onReviewContribution?: (
    id: number,
    decision: 'Approved' | 'Rejected'
  ) => Promise<void>;
  onDeleteContribution?: (id: number) => Promise<void>;
  onPreviewImage?: (preview: {
    title: string;
    imageUrl: string;
    amountCents?: number;
    expenseDate?: string;
  }) => void;
}

export const StaffContributionsCard: React.FC<StaffContributionsCardProps> = ({
  staffContributions,
  currentMonthLabel,
  isBudgetOfficer = false,
  budgetContributions = [],
  onUploadBudget,
  onReviewContribution,
  onDeleteContribution,
  onPreviewImage,
}) => {
  const [viewMode, setViewMode] = useState<'summary' | 'history'>('summary');
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [reviewingId, setReviewingId] = useState<number | null>(null);

  const totalContributedCents = staffContributions.reduce(
    (sum, s) => sum + s.totalContributedCents,
    0
  );
  const pendingCount = budgetContributions.filter(
    (c) => c.status === 'Pending'
  ).length;

  const handleDelete = async (id: number) => {
    if (!onDeleteContribution || deletingId !== null) return;
    setDeletingId(id);
    try {
      await onDeleteContribution(id);
    } finally {
      setDeletingId(null);
    }
  };

  const handleReview = async (
    id: number,
    decision: 'Approved' | 'Rejected'
  ) => {
    if (!onReviewContribution || reviewingId !== null) return;
    setReviewingId(id);
    try {
      await onReviewContribution(id, decision);
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#5D6BB4]/25">
        <div className="flex items-center gap-2.5">
          <Users className="w-4 h-4 text-[#384375]" />
          <div>
            <h3 className="text-base font-semibold text-[#262A34]">
              Staff Budget Contributions
            </h3>
            <p className="text-xs text-slate-600 mt-0.5 font-mono tabular-nums">
              {staffContributions.length}{' '}
              {staffContributions.length === 1 ? 'Contributor' : 'Contributors'} ·
              Total Contributed: {formatCurrency(totalContributedCents)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isBudgetOfficer && budgetContributions.length > 0 && (
            <div className="flex items-center gap-1 p-1 bg-white/80 border border-[#5D6BB4]/30 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('summary')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  viewMode === 'summary'
                    ? 'bg-[#384375] text-white'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                By Staff
              </button>
              <button
                type="button"
                onClick={() => setViewMode('history')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  viewMode === 'history'
                    ? 'bg-[#384375] text-white'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                Upload Log ({budgetContributions.length}
                {pendingCount > 0 ? ` · ${pendingCount} Pending` : ''})
              </button>
            </div>
          )}

          {onUploadBudget && (
            <button
              type="button"
              onClick={onUploadBudget}
              className="px-3.5 py-2 text-xs font-medium text-white bg-[#384375] hover:bg-[#2A335C] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isBudgetOfficer ? 'Upload Budget' : 'Upload Budget Receipt'}</span>
            </button>
          )}
        </div>
      </div>

      {viewMode === 'history' && isBudgetOfficer ? (
        <div className="overflow-x-auto mt-3">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#5D6BB4]/25 text-xs font-medium text-slate-600">
                <th className="py-2.5 pr-4">Date</th>
                <th className="py-2.5 px-4">Contributing Staff</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Notes</th>
                <th className="py-2.5 px-4">Slip</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Amount (MVR)</th>
                {(onReviewContribution || onDeleteContribution) && (
                  <th className="py-2.5 pl-4 text-right">Action</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE4F4] text-sm">
              {budgetContributions.map((item) => (
                <tr key={item.id} className="hover:bg-[#E9EFFA]/45">
                  <td className="py-3 pr-4 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {item.contributionDate}
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <p className="font-semibold text-[#262A34]">
                      {item.memberRank} {item.memberName}
                    </p>
                    <p className="text-slate-500 font-mono">
                      {item.memberServiceNumber} · {item.memberDesignation}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">
                    {item.category}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                    {item.note || '—'}
                  </td>
                  <td className="py-3 px-4 text-xs whitespace-nowrap">
                    {item.receiptImage && onPreviewImage ? (
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewImage({
                            title: `${item.memberRank} ${item.memberName} Contribution`,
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
                  <td className="py-3 px-4 text-xs whitespace-nowrap">
                    <span
                      className={`font-semibold inline-flex items-center gap-1 ${
                        item.status === 'Approved'
                          ? 'text-emerald-700'
                          : item.status === 'Rejected'
                          ? 'text-red-700'
                          : 'text-[#384375]'
                      }`}
                    >
                      {item.status === 'Approved' && (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      {item.status === 'Rejected' && (
                        <XCircle className="w-3.5 h-3.5" />
                      )}
                      {item.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#262A34] whitespace-nowrap">
                    {formatCurrency(item.amountCents)}
                  </td>
                  {(onReviewContribution || onDeleteContribution) && (
                    <td className="py-3 pl-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {onReviewContribution && item.status === 'Pending' && (
                          <>
                            <button
                              type="button"
                              disabled={reviewingId === item.id}
                              onClick={() => handleReview(item.id, 'Approved')}
                              className="px-2 py-1 text-xs font-medium bg-[#384375] hover:bg-[#2A335C] text-white rounded-md disabled:opacity-50 cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={reviewingId === item.id}
                              onClick={() => handleReview(item.id, 'Rejected')}
                              className="px-2 py-1 text-xs font-medium bg-white hover:bg-red-50 text-red-700 border border-red-200 rounded-md disabled:opacity-50 cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {onDeleteContribution && (
                          <button
                            type="button"
                            disabled={deletingId === item.id}
                            onClick={() => handleDelete(item.id)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md disabled:opacity-40 cursor-pointer"
                            title="Remove contribution entry"
                            aria-label={`Remove contribution for ${item.memberName}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : staffContributions.length === 0 ? (
        <div className="py-10 text-center">
          <Users className="w-8 h-8 text-[#5D6BB4]/50 mx-auto" />
          <p className="text-sm font-medium text-slate-700 mt-2">
            No staff budget contributions uploaded yet
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {isBudgetOfficer
              ? 'Click "Upload Budget" and select a staff member to record their contribution.'
              : 'Staff budget contributions uploaded by the Budget Officer will appear here.'}
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {staffContributions.map((sc) => (
            <div
              key={sc.memberId}
              className="bg-white/90 border border-[#5D6BB4]/25 rounded-xl p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#262A34] truncate">
                    {sc.memberRank} {sc.memberName}
                  </p>
                  <p className="text-xs text-slate-500 font-mono">
                    {sc.memberServiceNumber} · {sc.memberDesignation} ·{' '}
                    {sc.contributionCount}{' '}
                    {sc.contributionCount === 1 ? 'upload' : 'uploads'}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-sm font-mono tabular-nums font-semibold text-[#262A34]">
                    {formatCurrency(sc.totalContributedCents)}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-[#384375]">
                    {currentMonthLabel ? `${currentMonthLabel}: ` : 'This Month: '}
                    {formatCurrency(sc.monthlyContributedCents)} · {sc.sharePercent}%
                  </p>
                </div>
              </div>

              <div className="w-full h-2 bg-[#DCE4F4] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#384375] rounded-full transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(2, sc.sharePercent))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
