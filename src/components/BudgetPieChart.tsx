import React, { useState } from 'react';
import { Plus, SlidersHorizontal } from 'lucide-react';
import { BudgetCategorySlice } from '../shared/types';
import { formatCurrency } from '../lib/api';

interface BudgetPieChartProps {
  slices: BudgetCategorySlice[];
  windowLabel: string;
  totalAllocatedMonthlyCents: number;
  totalAllocatedAllTimeCents: number;
  totalSpentMonthlyCents: number;
  totalSpentAllTimeCents: number;
  canManageBudget?: boolean;
  onManageBudget?: () => void;
  onUploadSpending?: () => void;
}

const DIGITAL_CAMO_PALETTE = [
  '#384375', // Deep Tactical Indigo
  '#5D6BB4', // Digital Cobalt Periwinkle
  '#262A34', // Obsidian Charcoal
  '#7D8BCE', // Soft Periwinkle
  '#A5B3E3', // Ice Periwinkle
  '#DCE4F4', // Pale Frost Blue
];

function polarToCartesian(
  cx: number,
  cy: number,
  r: number,
  angleInDegrees: number
) {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;
  return {
    x: cx + r * Math.cos(angleInRadians),
    y: cy + r * Math.sin(angleInRadians),
  };
}

function describePieSlice(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return [
    'M',
    cx,
    cy,
    'L',
    start.x,
    start.y,
    'A',
    r,
    r,
    0,
    largeArcFlag,
    0,
    end.x,
    end.y,
    'Z',
  ].join(' ');
}

interface ComputedPieItem {
  category: string;
  value: number;
  share: number;
  startAngle: number;
  endAngle: number;
  color: string;
}

function buildPieGeometry(
  slices: BudgetCategorySlice[],
  valueAccessor: (s: BudgetCategorySlice) => number
): { total: number; items: ComputedPieItem[] } {
  const total = slices.reduce((sum, s) => sum + Math.max(0, valueAccessor(s)), 0);
  let currentAngle = 0;
  const items = slices.map((slice, idx) => {
    const val = Math.max(0, valueAccessor(slice));
    const ratio = total > 0 ? val / total : 0;
    const share = Number((ratio * 100).toFixed(1));
    const sweep = ratio * 360;
    const startAngle = currentAngle;
    const endAngle = currentAngle + sweep;
    currentAngle = endAngle;
    return {
      category: slice.category,
      value: val,
      share,
      startAngle,
      endAngle,
      color: DIGITAL_CAMO_PALETTE[idx % DIGITAL_CAMO_PALETTE.length],
    };
  });
  return { total, items };
}

export const BudgetPieChart: React.FC<BudgetPieChartProps> = ({
  slices,
  windowLabel,
  totalAllocatedMonthlyCents,
  totalAllocatedAllTimeCents,
  totalSpentMonthlyCents,
  totalSpentAllTimeCents,
  canManageBudget = false,
  onManageBudget,
  onUploadSpending,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Left Pie: Budget Allocation (monthly first, falls back to all-time if monthly is zero)
  const budgetUsesAllTimeFallback =
    totalAllocatedMonthlyCents === 0 && totalAllocatedAllTimeCents > 0;
  const budgetPie = buildPieGeometry(slices, (s) =>
    budgetUsesAllTimeFallback ? s.allTimeBudgetCents : s.monthlyBudgetCents
  );

  // Right Pie: Approved Spending (current month first, falls back to all-time spend if month is zero)
  const spendUsesAllTimeFallback =
    totalSpentMonthlyCents === 0 && totalSpentAllTimeCents > 0;
  const spendPie = buildPieGeometry(slices, (s) =>
    spendUsesAllTimeFallback ? s.allTimeSpentCents : s.spentCents
  );

  const activeBudgetSlice =
    hoveredIdx !== null ? budgetPie.items[hoveredIdx] ?? null : null;
  const activeSpendSlice =
    hoveredIdx !== null ? spendPie.items[hoveredIdx] ?? null : null;

  return (
    <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-6 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#5D6BB4]/25">
        <div>
          <p className="text-xs font-medium text-[#384375] tracking-wide">
            Monthly &amp; All-Time Financial Breakdown ({windowLabel})
          </p>
          <h3 className="text-lg font-semibold text-[#262A34] mt-0.5">
            Squad Budget &amp; Spending Pie Charts
          </h3>
        </div>
        {canManageBudget && (onManageBudget || onUploadSpending) && (
          <div className="flex flex-wrap items-center gap-2">
            {onManageBudget && (
              <button
                type="button"
                onClick={onManageBudget}
                className="px-3 py-1.5 text-xs font-medium text-[#262A34] bg-white/95 hover:bg-white border border-[#5D6BB4]/35 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#384375]" />
                <span>
                  {totalAllocatedAllTimeCents > 0 ? 'Add / Edit Budget' : 'Add Budget'}
                </span>
              </button>
            )}
            {onUploadSpending && (
              <button
                type="button"
                onClick={onUploadSpending}
                className="px-3 py-1.5 text-xs font-medium text-white bg-[#384375] hover:bg-[#2A335C] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Upload Spending</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Dual Pie Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-6 pb-6 border-b border-[#5D6BB4]/20">
        {/* Left Chart: Squad Budget Allocation */}
        <div className="flex flex-col items-center">
          <div className="w-full flex items-baseline justify-between gap-2 mb-3">
            <div>
              <p className="text-xs font-semibold text-[#262A34]">
                Squad Budget ({budgetUsesAllTimeFallback ? 'All-Time' : windowLabel})
              </p>
              <p className="text-[11px] text-slate-500">
                Updates when budget logs are approved
              </p>
            </div>
            <div className="text-right font-mono tabular-nums">
              <p className="text-sm font-semibold text-[#262A34]">
                {formatCurrency(totalAllocatedMonthlyCents)}
              </p>
              <p className="text-[11px] text-slate-500">
                Total: {formatCurrency(totalAllocatedAllTimeCents)}
              </p>
            </div>
          </div>

          {budgetPie.total === 0 ? (
            <div className="w-48 h-48 rounded-full border-2 border-dashed border-[#5D6BB4]/50 bg-white/75 flex flex-col items-center justify-center text-center p-5">
              <p className="text-sm font-semibold font-mono tabular-nums text-[#262A34]">
                {formatCurrency(0)}
              </p>
              <p className="text-xs font-medium text-slate-700 mt-1">
                No Budget Added Yet
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Approve a budget log or add amounts to update.
              </p>
            </div>
          ) : (
            <div className="relative w-48 h-48">
              <svg
                viewBox="0 0 240 240"
                className="w-full h-full overflow-visible"
                role="img"
                aria-label={`Squad budget pie chart for ${windowLabel}`}
              >
                {budgetPie.items.map((s, idx) => {
                  if (s.value <= 0) return null;
                  const isFullCircle = s.endAngle - s.startAngle >= 359.9;
                  const scale = hoveredIdx === idx ? 1.04 : 1;

                  if (isFullCircle) {
                    return (
                      <circle
                        key={`budget-${s.category}`}
                        cx={120}
                        cy={120}
                        r={104}
                        fill={s.color}
                        stroke="#FFFFFF"
                        strokeWidth={2}
                        className="transition-transform duration-150 cursor-pointer origin-center"
                        style={{ transform: `scale(${scale})` }}
                        onMouseEnter={() => setHoveredIdx(idx)}
                        onMouseLeave={() => setHoveredIdx(null)}
                      />
                    );
                  }

                  return (
                    <path
                      key={`budget-${s.category}`}
                      d={describePieSlice(120, 120, 104, s.startAngle, s.endAngle)}
                      fill={s.color}
                      stroke="#FFFFFF"
                      strokeWidth={2}
                      className="transition-transform duration-150 cursor-pointer origin-center"
                      style={{ transform: `scale(${scale})` }}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    />
                  );
                })}
              </svg>
            </div>
          )}

          <div className="mt-3 min-h-[24px] text-center">
            {activeBudgetSlice && budgetPie.total > 0 ? (
              <div className="text-xs text-slate-700">
                <span className="font-semibold text-[#262A34]">
                  {activeBudgetSlice.category}
                </span>
                <span className="mx-1.5 text-slate-300">·</span>
                <span className="font-mono tabular-nums font-medium">
                  {formatCurrency(activeBudgetSlice.value)} ({activeBudgetSlice.share}%)
                </span>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">
                Hover slices to inspect budget categories
              </p>
            )}
          </div>
        </div>

        {/* Right Chart: Approved Spending Breakdown */}
        <div className="flex flex-col items-center">
          <div className="w-full flex items-baseline justify-between gap-2 mb-3">
            <div>
              <p className="text-xs font-semibold text-[#262A34]">
                Approved Spending ({spendUsesAllTimeFallback ? 'All-Time' : windowLabel})
              </p>
              <p className="text-[11px] text-slate-500">
                Updates when Budget Officer logs spending
              </p>
            </div>
            <div className="text-right font-mono tabular-nums">
              <p className="text-sm font-semibold text-[#384375]">
                {formatCurrency(totalSpentMonthlyCents)}
              </p>
              <p className="text-[11px] text-slate-500">
                All-Time: {formatCurrency(totalSpentAllTimeCents)}
              </p>
            </div>
          </div>

          {spendPie.total === 0 ? (
            <div className="w-48 h-48 rounded-full border-2 border-dashed border-[#5D6BB4]/50 bg-white/75 flex flex-col items-center justify-center text-center p-5">
              <p className="text-sm font-semibold font-mono tabular-nums text-[#262A34]">
                {formatCurrency(0)}
              </p>
              <p className="text-xs font-medium text-slate-700 mt-1">
                No Spending Recorded Yet
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Budget Officer spending uploads appear here.
              </p>
            </div>
          ) : (
            <div className="relative w-48 h-48">
              <svg
                viewBox="0 0 240 240"
                className="w-full h-full overflow-visible"
                role="img"
                aria-label={`Approved spending pie chart for ${windowLabel}`}
              >
                {spendPie.items.map((s, idx) => {
                  if (s.value <= 0) return null;
                  const isFullCircle = s.endAngle - s.startAngle >= 359.9;
                  const scale = hoveredIdx === idx ? 1.04 : 1;

                  if (isFullCircle) {
                    return (
                      <circle
                        key={`spend-${s.category}`}
                        cx={120}
                        cy={120}
                        r={104}
                        fill={s.color}
                        stroke="#FFFFFF"
                        strokeWidth={2}
                        className="transition-transform duration-150 cursor-pointer origin-center"
                        style={{ transform: `scale(${scale})` }}
                        onMouseEnter={() => setHoveredIdx(idx)}
                        onMouseLeave={() => setHoveredIdx(null)}
                      />
                    );
                  }

                  return (
                    <path
                      key={`spend-${s.category}`}
                      d={describePieSlice(120, 120, 104, s.startAngle, s.endAngle)}
                      fill={s.color}
                      stroke="#FFFFFF"
                      strokeWidth={2}
                      className="transition-transform duration-150 cursor-pointer origin-center"
                      style={{ transform: `scale(${scale})` }}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    />
                  );
                })}
              </svg>
            </div>
          )}

          <div className="mt-3 min-h-[24px] text-center">
            {activeSpendSlice && spendPie.total > 0 ? (
              <div className="text-xs text-slate-700">
                <span className="font-semibold text-[#262A34]">
                  {activeSpendSlice.category}
                </span>
                <span className="mx-1.5 text-slate-300">·</span>
                <span className="font-mono tabular-nums font-medium">
                  {formatCurrency(activeSpendSlice.value)} ({activeSpendSlice.share}%)
                </span>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">
                Hover slices to inspect spending categories
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Category Breakdown List (Event, SORC Budget, Monthly Squad Budget) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-5">
        {slices.map((slice, idx) => {
          const color = DIGITAL_CAMO_PALETTE[idx % DIGITAL_CAMO_PALETTE.length];
          const isHovered = hoveredIdx === idx;
          const budgetItem = budgetPie.items[idx];
          const spendItem = spendPie.items[idx];

          return (
            <div
              key={slice.category}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className={`p-3.5 rounded-lg border transition-colors cursor-pointer ${
                isHovered
                  ? 'bg-white border-[#384375]'
                  : 'bg-white/80 border-[#5D6BB4]/30 hover:border-[#5D6BB4]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3 h-3 rounded-sm shrink-0"
                    style={{ backgroundColor: color }}
                  />
                  <span className="text-xs font-semibold text-[#262A34] truncate">
                    {slice.category}
                  </span>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[#384375] shrink-0">
                  {budgetItem?.share ?? 0}%
                </span>
              </div>

              <div className="mt-2.5 space-y-1 text-[11px] font-mono tabular-nums">
                <div className="flex items-center justify-between text-slate-600">
                  <span>Monthly Budget:</span>
                  <span className="font-semibold text-[#262A34]">
                    {formatCurrency(slice.monthlyBudgetCents)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>Total Budget:</span>
                  <span className="font-semibold text-[#262A34]">
                    {formatCurrency(slice.allTimeBudgetCents)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600 pt-1 border-t border-slate-100">
                  <span>Spent ({windowLabel}):</span>
                  <span className="font-semibold text-[#384375]">
                    {formatCurrency(slice.spentCents)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-500">
                  <span>All-Time Spend ({spendItem?.share ?? 0}%):</span>
                  <span>{formatCurrency(slice.allTimeSpentCents)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
