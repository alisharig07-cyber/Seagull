import React, { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { BudgetCategorySlice } from '../shared/types';
import { formatCurrency } from '../lib/api';

interface BudgetPieChartProps {
  slices: BudgetCategorySlice[];
  windowLabel: string;
  totalAllocatedCents: number;
  canManageBudget?: boolean;
  onManageBudget?: () => void;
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

export const BudgetPieChart: React.FC<BudgetPieChartProps> = ({
  slices,
  windowLabel,
  totalAllocatedCents,
  canManageBudget = false,
  onManageBudget,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const totalAllocated = slices.reduce((sum, s) => sum + s.allocatedCents, 0);
  const totalSpent = slices.reduce((sum, s) => sum + s.spentCents, 0);
  const effectiveMode: 'allocated' | 'spent' | 'empty' =
    totalAllocated > 0 ? 'allocated' : totalSpent > 0 ? 'spent' : 'empty';
  const totalValue =
    effectiveMode === 'allocated'
      ? totalAllocated
      : effectiveMode === 'spent'
      ? totalSpent
      : 0;

  let currentAngle = 0;
  const computedSlices = slices.map((slice, idx) => {
    const val =
      effectiveMode === 'spent' ? slice.spentCents : slice.allocatedCents;
    const ratio = totalValue > 0 ? val / totalValue : 0;
    const displayShare =
      effectiveMode === 'allocated'
        ? slice.sharePercent
        : Number((ratio * 100).toFixed(1));
    const sweep = ratio * 360;
    const startAngle = currentAngle;
    const endAngle = currentAngle + sweep;
    currentAngle = endAngle;
    return {
      ...slice,
      value: val,
      displayShare,
      startAngle,
      endAngle,
      color: DIGITAL_CAMO_PALETTE[idx % DIGITAL_CAMO_PALETTE.length],
    };
  });

  const activeSlice =
    hoveredIdx !== null ? computedSlices[hoveredIdx] ?? null : null;

  return (
    <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-6 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#5D6BB4]/25">
        <div>
          <p className="text-xs font-medium text-[#384375] tracking-wide">
            Rolling 3-Month Budget Distribution
          </p>
          <h3 className="text-lg font-semibold text-[#262A34] mt-0.5">
            Squad Budget Pie Chart ({windowLabel})
          </h3>
        </div>
        <div className="flex items-center gap-3">
          {canManageBudget && onManageBudget && (
            <button
              type="button"
              onClick={onManageBudget}
              className="px-3 py-1.5 text-xs font-medium text-[#262A34] bg-white/95 hover:bg-white border border-[#5D6BB4]/35 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#384375]" />
              <span>{totalAllocatedCents > 0 ? 'Edit Budget' : 'Add Budget'}</span>
            </button>
          )}
          <div className="text-right">
            <p className="text-xs text-slate-600">
              {effectiveMode === 'spent' ? '3-Mo Approved Spend' : '3-Mo Squad Budget'}
            </p>
            <p className="text-lg font-semibold font-mono tabular-nums text-[#262A34]">
              {formatCurrency(
                effectiveMode === 'spent' ? totalSpent : totalAllocatedCents
              )}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-6 items-center">
        <div className="lg:col-span-5 flex flex-col items-center justify-center">
          {effectiveMode === 'empty' ? (
            <div className="w-56 h-56 rounded-full border-2 border-dashed border-[#5D6BB4]/50 bg-white/75 flex flex-col items-center justify-center text-center p-6">
              <p className="text-base font-semibold font-mono tabular-nums text-[#262A34]">
                {formatCurrency(0)}
              </p>
              <p className="text-xs font-medium text-slate-700 mt-1">
                No Budget Added Yet
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Add Event or SORC Budget amounts or approve receipts to update this pie chart.
              </p>
              {canManageBudget && onManageBudget && (
                <button
                  type="button"
                  onClick={onManageBudget}
                  className="mt-2.5 px-3 py-1.5 text-xs font-medium text-white bg-[#384375] hover:bg-[#2A335C] rounded-lg cursor-pointer"
                >
                  Add Budget Amount
                </button>
              )}
            </div>
          ) : (
            <div className="relative w-60 h-60">
              <svg
                viewBox="0 0 240 240"
                className="w-full h-full overflow-visible"
                role="img"
                aria-label={`Last 3 months budget pie chart for ${windowLabel}`}
              >
                {computedSlices.map((s, idx) => {
                  if (s.value <= 0) return null;
                  const isFullCircle = s.endAngle - s.startAngle >= 359.9;
                  const isHovered = hoveredIdx === idx;
                  const scale = isHovered ? 1.04 : 1;

                  if (isFullCircle) {
                    return (
                      <circle
                        key={s.category}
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
                      key={s.category}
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

          <div className="mt-3 min-h-[38px] text-center">
            {activeSlice && totalValue > 0 ? (
              <div className="text-xs text-slate-700">
                <span className="font-semibold text-[#262A34]">
                  {activeSlice.category}
                </span>
                <span className="mx-1.5 text-slate-300">·</span>
                <span className="font-mono tabular-nums font-medium">
                  {formatCurrency(activeSlice.value)} ({activeSlice.displayShare}%)
                </span>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                {effectiveMode === 'allocated'
                  ? 'Hover a pie slice to inspect 3-month category allocation'
                  : effectiveMode === 'spent'
                  ? 'Showing approved spend distribution across categories'
                  : 'Chart updates automatically when receipts or budgets are approved'}
              </p>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 space-y-2.5">
          {computedSlices.map((slice, idx) => {
            const utilization =
              slice.allocatedCents > 0
                ? Math.min(
                    100,
                    Math.round((slice.spentCents / slice.allocatedCents) * 100)
                  )
                : 0;
            const isHovered = hoveredIdx === idx;

            return (
              <div
                key={slice.category}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className={`p-3 rounded-lg border transition-colors cursor-pointer ${
                  isHovered
                    ? 'bg-white border-[#384375]'
                    : 'bg-white/80 border-[#5D6BB4]/30 hover:border-[#5D6BB4]'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3 h-3 rounded-sm shrink-0"
                      style={{ backgroundColor: slice.color }}
                    />
                    <span className="text-sm font-medium text-[#262A34] truncate">
                      {slice.category}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-[#384375]">
                      {slice.displayShare}%
                    </span>
                  </div>
                  <div className="text-right font-mono tabular-nums text-xs">
                    <span className="font-semibold text-[#262A34]">
                      {formatCurrency(slice.allocatedCents)}
                    </span>
                  </div>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                  <span>Spent: {formatCurrency(slice.spentCents)}</span>
                  <span>
                    Remaining:{' '}
                    {formatCurrency(
                      Math.max(0, slice.allocatedCents - slice.spentCents)
                    )}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full bg-[#DCE4F4] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${slice.allocatedCents > 0 ? utilization : 0}%`,
                      backgroundColor: slice.color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
