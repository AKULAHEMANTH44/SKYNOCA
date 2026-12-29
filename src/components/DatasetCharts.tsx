import React, { useMemo, useState } from 'react';
import type { VaultDataset } from '../types/studio';
import { parseCsv } from '../lib/localVault';

interface DatasetChartsProps {
  dataset: VaultDataset;
}

interface ParsedTable {
  headers: string[];
  rows: string[][];
}

function extractTable(dataset: VaultDataset): ParsedTable | null {
  if (dataset.format === 'csv') {
    const parsed = parseCsv(dataset.content);
    if (parsed.headers.length === 0 || parsed.rows.length === 0) return null;
    return parsed;
  }
  if (dataset.format === 'json') {
    try {
      const parsed = JSON.parse(dataset.content);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      if (arr.length === 0 || typeof arr[0] !== 'object' || arr[0] === null) return null;
      const headers = Array.from(
        new Set(arr.flatMap((row) => (row && typeof row === 'object' ? Object.keys(row) : [])))
      );
      const rows = arr.map((row) =>
        headers.map((h) => String((row as Record<string, unknown>)[h] ?? ''))
      );
      return { headers, rows };
    } catch {
      return null;
    }
  }
  return null;
}

function median(sorted: number[]): number {
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export const DatasetCharts: React.FC<DatasetChartsProps> = ({ dataset }) => {
  const table = useMemo(() => extractTable(dataset), [dataset]);
  const [selectedCol, setSelectedCol] = useState<string>('');
  const [binCount, setBinCount] = useState<number>(8);
  const [chartKind, setChartKind] = useState<'histogram' | 'trend'>('histogram');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const activeCol = useMemo(() => {
    if (!table) return '';
    if (selectedCol && table.headers.includes(selectedCol)) return selectedCol;
    // Prefer first numeric column
    for (let i = 0; i < table.headers.length; i++) {
      const nums = table.rows
        .map((r) => Number((r[i] ?? '').trim()))
        .filter((n, idx) => (table.rows[idx][i] ?? '').trim() !== '' && Number.isFinite(n));
      if (nums.length >= Math.max(1, table.rows.length * 0.5)) {
        return table.headers[i];
      }
    }
    return table.headers[0] ?? '';
  }, [table, selectedCol]);

  const analysis = useMemo(() => {
    if (!table || !activeCol) return null;
    const colIdx = table.headers.indexOf(activeCol);
    if (colIdx < 0) return null;
    const rawVals = table.rows.map((r) => (r[colIdx] ?? '').trim()).filter((v) => v !== '');
    const numericVals = rawVals.map(Number).filter((n) => Number.isFinite(n));
    const isNumeric = rawVals.length > 0 && numericVals.length >= rawVals.length * 0.7;

    if (isNumeric) {
      const sorted = [...numericVals].sort((a, b) => a - b);
      const min = sorted[0];
      const max = sorted[sorted.length - 1];
      const mean = numericVals.reduce((s, v) => s + v, 0) / numericVals.length;
      const med = median(sorted);
      const range = max - min || 1;
      const bins = Math.max(3, Math.min(20, binCount));
      const counts = new Array<number>(bins).fill(0);
      numericVals.forEach((v) => {
        const b = Math.min(bins - 1, Math.floor(((v - min) / range) * bins));
        counts[b] += 1;
      });
      const histogram = counts.map((count, i) => ({
        label: `${(min + (range / bins) * i).toFixed(max - min > 20 ? 0 : 1)}–${(
          min +
          (range / bins) * (i + 1)
        ).toFixed(max - min > 20 ? 0 : 1)}`,
        count,
      }));
      return {
        isNumeric: true as const,
        total: rawVals.length,
        min,
        max,
        mean,
        median: med,
        values: numericVals.slice(0, 100),
        histogram,
        maxCount: Math.max(...counts, 1),
      };
    }

    const freq = new Map<string, number>();
    rawVals.forEach((v) => freq.set(v, (freq.get(v) ?? 0) + 1));
    const categories = Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([label, count]) => ({ label, count }));
    return {
      isNumeric: false as const,
      total: rawVals.length,
      uniqueCount: freq.size,
      categories,
      maxCount: Math.max(...categories.map((c) => c.count), 1),
    };
  }, [table, activeCol, binCount]);

  if (!table || !analysis) {
    return (
      <div className="py-12 text-center text-xs text-[var(--ink-muted)]">
        Charts are available for tabular CSV and JSON array datasets with at least one row.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
            <span>Column</span>
            <select
              value={activeCol}
              onChange={(e) => {
                setSelectedCol(e.target.value);
                setHoverIdx(null);
              }}
              className="h-8 px-2.5 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] text-xs text-[var(--ink-primary)] focus:border-[var(--accent-noca)] focus:outline-none"
            >
              {table.headers.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </label>

          {analysis.isNumeric && (
            <>
              <div className="flex items-center gap-1 p-0.5 rounded-md border border-[var(--line-hairline)] bg-[var(--surface-canvas)]">
                {(['histogram', 'trend'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setChartKind(mode);
                      setHoverIdx(null);
                    }}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded capitalize ${
                      chartKind === mode
                        ? 'bg-[var(--accent-noca)] text-[var(--accent-noca-fg)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {mode === 'histogram' ? 'Histogram' : 'Row Trend'}
                  </button>
                ))}
              </div>
              {chartKind === 'histogram' && (
                <label className="flex items-center gap-1.5 text-xs text-[var(--ink-secondary)]">
                  <span>Bins</span>
                  <select
                    value={binCount}
                    onChange={(e) => setBinCount(Number(e.target.value))}
                    className="h-8 px-2 rounded-md bg-[var(--surface-canvas)] border border-[var(--line-hairline)] text-xs font-mono text-[var(--ink-primary)]"
                  >
                    {[5, 8, 10, 12, 16].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </>
          )}
        </div>

        {analysis.isNumeric ? (
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-[var(--ink-secondary)]">
            <span>min {analysis.min.toFixed(2)}</span>
            <span>max {analysis.max.toFixed(2)}</span>
            <span>mean {analysis.mean.toFixed(2)}</span>
            <span>median {analysis.median.toFixed(2)}</span>
          </div>
        ) : (
          <div className="text-[11px] font-mono tabular-nums text-[var(--ink-secondary)]">
            {analysis.total} rows · {analysis.uniqueCount} unique categories
          </div>
        )}
      </div>

      {/* Numeric Histogram */}
      {analysis.isNumeric && chartKind === 'histogram' && (
        <div className="rounded-lg border border-[var(--line-hairline)] bg-[var(--surface-canvas)] p-4">
          <svg viewBox="0 0 640 240" className="w-full h-56" role="img" aria-label={`Histogram for ${activeCol}`}>
            {[0.25, 0.5, 0.75, 1].map((frac) => {
              const y = 200 - frac * 170;
              return (
                <g key={frac}>
                  <line
                    x1="40"
                    y1={y}
                    x2="624"
                    y2={y}
                    stroke="var(--line-hairline)"
                    strokeDasharray="3 3"
                  />
                  <text
                    x="32"
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="var(--ink-muted)"
                    fontFamily="monospace"
                  >
                    {Math.round(analysis.maxCount * frac)}
                  </text>
                </g>
              );
            })}
            {analysis.histogram.map((bin, i) => {
              const gap = 8;
              const chartW = 584;
              const barW = Math.max(12, chartW / analysis.histogram.length - gap);
              const x = 44 + i * (chartW / analysis.histogram.length);
              const h = (bin.count / analysis.maxCount) * 170;
              const y = 200 - h;
              const isHover = hoverIdx === i;
              return (
                <g
                  key={bin.label + i}
                  onMouseEnter={() => setHoverIdx(i)}
                  onMouseLeave={() => setHoverIdx(null)}
                  className="cursor-pointer"
                >
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={Math.max(2, h)}
                    rx="3"
                    fill={isHover ? 'var(--accent-noca-hover)' : 'var(--accent-noca)'}
                    opacity={hoverIdx === null || isHover ? 0.92 : 0.45}
                  />
                  <text
                    x={x + barW / 2}
                    y={218}
                    textAnchor="middle"
                    fontSize="9"
                    fill="var(--ink-muted)"
                    fontFamily="monospace"
                  >
                    {bin.label.length > 10 ? bin.label.split('–')[0] : bin.label}
                  </text>
                  {isHover && (
                    <text
                      x={x + barW / 2}
                      y={Math.max(16, y - 6)}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="600"
                      fill="var(--ink-primary)"
                      fontFamily="monospace"
                    >
                      {bin.count} ({bin.label})
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {/* Numeric Row Trend Line */}
      {analysis.isNumeric && chartKind === 'trend' && (
        <div className="rounded-lg border border-[var(--line-hairline)] bg-[var(--surface-canvas)] p-4">
          {(() => {
            const vals = analysis.values;
            const min = Math.min(...vals);
            const max = Math.max(...vals);
            const span = max - min || 1;
            const pts = vals
              .map((v, i) => {
                const x = 44 + (vals.length === 1 ? 280 : (i / (vals.length - 1)) * 572);
                const y = 196 - ((v - min) / span) * 164;
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              })
              .join(' ');
            const areaPts = `44,200 ${pts} ${
              vals.length === 1 ? 324 : 616
            },200`;
            return (
              <svg viewBox="0 0 640 232" className="w-full h-56" role="img" aria-label={`Trend line for ${activeCol}`}>
                <polygon points={areaPts} fill="var(--accent-noca)" opacity="0.14" />
                <polyline
                  fill="none"
                  stroke="var(--accent-noca)"
                  strokeWidth="2.2"
                  points={pts}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {vals.slice(0, 60).map((v, i) => {
                  const x = 44 + (vals.length === 1 ? 280 : (i / (vals.length - 1)) * 572);
                  const y = 196 - ((v - min) / span) * 164;
                  const isHover = hoverIdx === i;
                  return (
                    <g
                      key={i}
                      onMouseEnter={() => setHoverIdx(i)}
                      onMouseLeave={() => setHoverIdx(null)}
                    >
                      <circle cx={x} cy={y} r={isHover ? 5 : 3} fill="var(--accent-noca)" />
                      {isHover && (
                        <text
                          x={x}
                          y={Math.max(18, y - 10)}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="600"
                          fill="var(--ink-primary)"
                          fontFamily="monospace"
                        >
                          #{i + 1}: {v}
                        </text>
                      )}
                    </g>
                  );
                })}
                <text x="36" y="34" textAnchor="end" fontSize="10" fill="var(--ink-muted)" fontFamily="monospace">
                  {max.toFixed(1)}
                </text>
                <text x="36" y="200" textAnchor="end" fontSize="10" fill="var(--ink-muted)" fontFamily="monospace">
                  {min.toFixed(1)}
                </text>
                <text x="330" y="222" textAnchor="middle" fontSize="10" fill="var(--ink-muted)" fontFamily="monospace">
                  Row order (1 to {vals.length})
                </text>
              </svg>
            );
          })()}
        </div>
      )}

      {/* Categorical Bar Chart */}
      {!analysis.isNumeric && (
        <div className="rounded-lg border border-[var(--line-hairline)] bg-[var(--surface-canvas)] p-4 space-y-2.5">
          {analysis.categories.map((cat) => {
            const pct = (cat.count / analysis.maxCount) * 100;
            const share = ((cat.count / analysis.total) * 100).toFixed(1);
            return (
              <div key={cat.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="text-[var(--ink-primary)] truncate">{cat.label}</span>
                  <span className="font-mono tabular-nums text-[var(--ink-secondary)] shrink-0">
                    {cat.count} ({share}%)
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-sm bg-[var(--surface-elevated)] overflow-hidden">
                  <div
                    className="h-full rounded-sm bg-[var(--accent-noca)] transition-all"
                    style={{ width: `${Math.max(2, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
