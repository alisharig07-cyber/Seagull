import React, { useState } from 'react';
import { BudgetCategorySlice } from '../shared/types';
import { formatCurrency } from '../lib/api';

interface BudgetPieChartProps {
  slices: BudgetCategorySlice[];
  windowLabel: string;
  totalSpentCents: number;
  totalAllocatedCents: number;
}

const BLUE_PALETTE = [
  '#0F294D', // Deep Command Navy
  '#1D4ED8', // Royal Blue
  '#2563EB', // Cobalt Blue
  '#3B82F6', // Sky Blue
  '#60A5FA', // Ice Blue
  '#93C5FD', // Pale Azure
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
  totalSpentCents,
  totalAllocatedCents,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const usesSpentBasis = totalSpentCents > 0;
  const totalValue = usesSpentBasis
    ? slices.reduce((sum, s) => sum + s.spentCents, 0)
    : slices.reduce((sum, s) => sum + s.allocatedCents, 0);

  let currentAngle = 0;
  const computedSlices = slices.map((slice, idx) => {
    const val = usesSpentBasis ? slice.spentCents : slice.allocatedCents;
    const ratio = totalValue > 0 ? val / totalValue : 0;
    const sweep = ratio * 360;
    const startAngle = currentAngle;
    const endAngle = currentAngle + sweep;
    currentAngle = endAngle;
    return {
      ...slice,
      value: val,
      startAngle,
      endAngle,
      color: BLUE_PALETTE[idx % BLUE_PALETTE.length],
    };
  });

  const activeSlice =
    hoveredIdx !== null ? computedSlices[hoveredIdx] ?? null : null;

  return (
    <div className="seagull-camo-surface border border-blue-200 rounded-xl p-6 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-blue-200/70">
        <div>
          <p className="text-xs font-medium text-blue-700 tracking-wide">
            Rolling 3-Month Budget Distribution
          </p>
          <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
            Squad Budget Pie Chart ({windowLabel})
          </h3>
        </div>
        <div className="text-right">
          <p className="text-xs text-slate-500">
            {usesSpentBasis ? 'Approved 3-Mo Spend' : '3-Mo Allocated Cap'}
          </p>
          <p className="text-lg font-semibold font-mono tabular-nums text-[#0F294D]">
            {formatCurrency(usesSpentBasis ? totalSpentCents : totalAllocatedCents)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-6 items-center">
        <div className="lg:col-span-5 flex flex-col items-center justify-center">
          {totalValue <= 0 ? (
            <div className="w-56 h-56 rounded-full border-2 border-dashed border-blue-200 bg-blue-50/40 flex flex-col items-center justify-center text-center p-6">
              <p className="text-sm font-medium text-slate-700">No 3-Month Data</p>
              <p className="text-xs text-slate-500 mt-1">
                Submit or approve expenses in the last 3 months to visualize category shares.
              </p>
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
            {activeSlice ? (
              <div className="text-xs text-slate-700">
                <span className="font-semibold text-[#0F294D]">
                  {activeSlice.category}
                </span>
                <span className="mx-1.5 text-slate-300">·</span>
                <span className="font-mono tabular-nums font-medium">
                  {formatCurrency(activeSlice.value)} ({activeSlice.sharePercent}%)
                </span>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Hover a pie slice to inspect 3-month category spend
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
                    ? 'bg-white border-blue-400'
                    : 'bg-white/75 border-blue-200/80 hover:border-blue-300'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3 h-3 rounded-sm shrink-0"
                      style={{ backgroundColor: slice.color }}
                    />
                    <span className="text-sm font-medium text-slate-900 truncate">
                      {slice.category}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-blue-700">
                      {slice.sharePercent}%
                    </span>
                  </div>
                  <div className="text-right font-mono tabular-nums text-xs">
                    <span className="font-semibold text-slate-900">
                      {formatCurrency(slice.spentCents)}
                    </span>
                    <span className="text-slate-400 mx-1">/</span>
                    <span className="text-slate-600">
                      {formatCurrency(slice.allocatedCents)}
                    </span>
                  </div>
                </div>
                <div className="mt-2 h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${utilization}%`,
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
