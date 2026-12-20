import * as React from "react";

import { formatAxisMoney, formatMoney } from "@/lib/money";
import type { ForecastPoint } from "@/lib/forecast";
import type { MonthPoint } from "@/lib/stats";
import { cn } from "@/lib/utils";

// ——— Shared helpers ————————————————————————————————————————————————————————

function useMeasuredWidth<T extends HTMLDivElement>() {
  const ref = React.useRef<T>(null);
  const [width, setWidth] = React.useState(0);

  React.useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setWidth(Math.round(element.getBoundingClientRect().width));
    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return [ref, width] as const;
}

function niceMax(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 100;
  const exponent = Math.floor(Math.log10(value));
  const base = 10 ** exponent;
  const fraction = value / base;
  let nice: number;
  if (fraction <= 1) nice = 1;
  else if (fraction <= 1.5) nice = 1.5;
  else if (fraction <= 2) nice = 2;
  else if (fraction <= 2.5) nice = 2.5;
  else if (fraction <= 3) nice = 3;
  else if (fraction <= 4) nice = 4;
  else if (fraction <= 5) nice = 5;
  else if (fraction <= 6) nice = 6;
  else if (fraction <= 8) nice = 8;
  else nice = 10;
  return nice * base;
}

interface Point {
  x: number;
  y: number;
}

function smoothPath(points: Point[], tension = 0.16, minY = -Infinity, maxY = Infinity): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  const clampY = (value: number) => Math.min(maxY, Math.max(minY, value));
  let path = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const p0 = points[index - 1] ?? points[index];
    const p1 = points[index];
    const p2 = points[index + 1];
    const p3 = points[index + 2] ?? p2;
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = clampY(p1.y + (p2.y - p0.y) * tension);
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = clampY(p2.y - (p3.y - p1.y) * tension);
    path += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return path;
}

function TooltipRow({ label, value, color, strong = false }: { label: string; value: string; color?: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-6 text-xs">
      <span className="flex items-center gap-1.5 text-white/65">
        {color && <span className="size-1.5 rounded-md" style={{ backgroundColor: color }} />}
        {label}
      </span>
      <span className={cn("font-mono tabular-nums", strong ? "font-semibold text-white" : "text-white/90")}>{value}</span>
    </div>
  );
}

function ChartTooltip({ leftPct, children }: { leftPct: number; children: React.ReactNode }) {
  const left = Math.min(86, Math.max(14, leftPct));
  return (
    <div
      className="pointer-events-none absolute top-0 z-10 w-max min-w-[148px] -translate-x-1/2 rounded-md bg-ink px-3 py-2.5 text-white shadow-lift"
      style={{ left: `${left}%` }}
    >
      {children}
    </div>
  );
}

// ——— Sparkline ——————————————————————————————————————————————————————————————

interface SparklineProps {
  values: number[];
  className?: string;
  stroke?: string;
}

export function Sparkline({ values, className, stroke = "#f1d302" }: SparklineProps) {
  const data = values.length > 1 ? values : [values[0] ?? 0, values[0] ?? 0];
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || Math.max(1, Math.abs(max) * 0.2);
  const top = 10;
  const bottom = 112;
  const padX = 4;
  const points = data.map((value, index) => ({
    x: padX + (index / (data.length - 1)) * (600 - padX * 2),
    y: bottom - ((value - min) / span) * (bottom - top),
  }));
  const line = smoothPath(points, 0.15, top, bottom);

  return (
    <svg
      viewBox="0 0 600 124"
      preserveAspectRatio="none"
      className={cn("block h-full w-full overflow-visible", className)}
      aria-hidden="true"
    >
      <path
        d={line}
        fill="none"
        stroke={stroke}
        strokeWidth="2.5"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

// ——— Cash flow grouped bars ——————————————————————————————————————————————————

interface CashflowBarsProps {
  data: MonthPoint[];
  currency: string;
  height?: number;
}

export function CashflowBars({ data, currency, height = 244 }: CashflowBarsProps) {
  const [ref, width] = useMeasuredWidth<HTMLDivElement>();
  const [hover, setHover] = React.useState<number | null>(null);
  const margin = { top: 14, right: 8, bottom: 28, left: width < 420 ? 40 : 50 };
  const plotW = Math.max(10, width - margin.left - margin.right);
  const plotH = Math.max(10, height - margin.top - margin.bottom);
  const max = niceMax(Math.max(0, ...data.flatMap((point) => [point.income, point.expense])));
  const band = data.length > 0 ? plotW / data.length : plotW;
  const barW = Math.max(5, Math.min(18, band * 0.2));
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const labelEvery = data.length > 8 ? Math.ceil(data.length / 6) : 1;

  const xFor = (index: number) => margin.left + band * (index + 0.5);
  const yFor = (value: number) => margin.top + plotH * (1 - value / max);

  return (
    <div
      ref={ref}
      className="relative w-full"
      style={{ minHeight: height }}
      role="img"
      aria-label={`Income and spending by month for ${data.map((point) => point.label).join(", ")}`}
    >
      {width > 0 && (
        <>
          <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block">
            {ticks.map((tick) => {
              const y = yFor(max * tick);
              return (
                <g key={tick}>
                  <line
                    x1={margin.left}
                    x2={width - margin.right}
                    y1={y}
                    y2={y}
                    stroke={tick === 0 ? "#dedede" : "#e9e9e9"}
                    strokeDasharray={tick === 0 ? undefined : "3 5"}
                  />
                  <text x={margin.left - 8} y={y + 3.5} textAnchor="end" fontSize="10.5" fill="#666666">
                    {formatAxisMoney(max * tick, currency)}
                  </text>
                </g>
              );
            })}

            {data.map((point, index) => {
              const cx = xFor(index);
              const incomeY = yFor(point.income);
              const expenseY = yFor(point.expense);
              const incomeH = Math.max(point.income > 0 ? 2 : 0, yFor(0) - incomeY);
              const expenseH = Math.max(point.expense > 0 ? 2 : 0, yFor(0) - expenseY);
              return (
                <g key={point.key}>
                  {hover === index && (
                    <rect
                      x={margin.left + band * index + 3}
                      y={margin.top}
                      width={Math.max(0, band - 6)}
                      height={plotH}
                      rx="8"
                      fill="#f4f4f4"
                    />
                  )}
                  <rect
                    x={cx - barW - 2}
                    y={yFor(0) - incomeH}
                    width={barW}
                    height={incomeH}
                    rx={Math.min(4, barW / 2)}
                    fill="#62bbc1"
                  />
                  <rect
                    x={cx + 2}
                    y={yFor(0) - expenseH}
                    width={barW}
                    height={expenseH}
                    rx={Math.min(4, barW / 2)}
                    fill="#a13d63"
                  />
                  {index % labelEvery === 0 && (
                    <text x={cx} y={height - 8} textAnchor="middle" fontSize="11" fill="#666666">
                      {point.label}
                    </text>
                  )}
                  <rect
                    x={margin.left + band * index}
                    y={margin.top}
                    width={band}
                    height={plotH + margin.bottom}
                    fill="transparent"
                    onMouseEnter={() => setHover(index)}
                    onMouseLeave={() => setHover((current) => (current === index ? null : current))}
                  />
                </g>
              );
            })}
          </svg>
          {hover !== null && data[hover] && (
            <ChartTooltip leftPct={(xFor(hover) / Math.max(1, width)) * 100}>
              <div className="mb-1.5 font-display text-[13px] font-semibold">{data[hover].label}</div>
              <div className="space-y-1">
                <TooltipRow label="Profit" value={formatMoney(data[hover].income, currency)} color="#8fe1e6" />
                <TooltipRow label="Spend" value={formatMoney(data[hover].expense, currency)} color="#f0a6c0" />
                <div className="my-1.5 h-px bg-white/10" />
                <TooltipRow label="Net" value={formatMoney(data[hover].net, currency, { showPlus: true })} strong />
              </div>
            </ChartTooltip>
          )}
        </>
      )}
    </div>
  );
}

// ——— Spending donut ——————————————————————————————————————————————————————————

export interface DonutDatum {
  label: string;
  value: number;
  color: string;
}

interface SpendingDonutProps {
  data: DonutDatum[];
  total: number;
  currency: string;
  centerLabel?: string;
}

export function SpendingDonut({ data, total, currency, centerLabel = "Spent" }: SpendingDonutProps) {
  const [active, setActive] = React.useState<number | null>(null);
  const radius = 66;
  const circumference = 2 * Math.PI * radius;
  const gap = data.length > 1 ? 2.4 : 0;
  let cumulative = 0;
  const segments = data.map((datum, index) => {
    const fraction = total > 0 ? Math.max(0, datum.value) / total : 0;
    const length = Math.max(0, fraction * circumference - gap);
    const offset = -cumulative * circumference + gap / 2;
    cumulative += fraction;
    return { ...datum, index, length, offset };
  });
  const activeDatum = active !== null ? data[active] : null;
  const centerValue = activeDatum ? activeDatum.value : total;
  const centerText = activeDatum ? activeDatum.label : centerLabel;
  const centerMoney = formatMoney(centerValue, currency, {
    decimals: centerValue >= 1_000_000 ? undefined : 0,
    compact: centerValue >= 1_000_000,
  });
  const share = activeDatum && total > 0 ? Math.round((activeDatum.value / total) * 100) : null;

  return (
    <div className="relative mx-auto size-[176px] shrink-0" role="img" aria-label={`${centerLabel}: ${formatMoney(total, currency)}`}>
      <svg viewBox="0 0 180 180" className="size-full -rotate-90">
        <circle cx="90" cy="90" r={radius} fill="none" stroke="#ededed" strokeWidth="22" />
        {segments.map((segment) => (
          <circle
            key={segment.label}
            cx="90"
            cy="90"
            r={radius}
            fill="none"
            stroke={segment.color}
            strokeWidth={active === segment.index ? 25 : 22}
            strokeDasharray={`${segment.length} ${Math.max(0, circumference - segment.length)}`}
            strokeDashoffset={segment.offset}
            opacity={active === null || active === segment.index ? 1 : 0.3}
            className="cursor-pointer transition-[stroke-width,opacity] duration-200"
            onMouseEnter={() => setActive(segment.index)}
            onMouseLeave={() => setActive((current) => (current === segment.index ? null : current))}
          />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <span className="max-w-[96px] truncate text-[11px] font-medium text-muted-foreground">{centerText}</span>
        <span className="font-display mt-0.5 max-w-[118px] truncate text-[22px] leading-none font-semibold tracking-[-0.03em] tabular-nums">
          {centerMoney}
        </span>
        {share !== null && <span className="mt-1 text-[11px] font-medium text-muted-foreground">{share}% of spend</span>}
      </div>
    </div>
  );
}

// ——— Profit vs spend area chart ——————————————————————————————————————————————

interface FlowAreaChartProps {
  data: MonthPoint[];
  currency: string;
  height?: number;
}

export function FlowAreaChart({ data, currency, height = 256 }: FlowAreaChartProps) {
  const [ref, width] = useMeasuredWidth<HTMLDivElement>();
  const [hover, setHover] = React.useState<number | null>(null);
  const margin = { top: 16, right: 10, bottom: 28, left: width < 420 ? 42 : 52 };
  const plotW = Math.max(10, width - margin.left - margin.right);
  const plotH = Math.max(10, height - margin.top - margin.bottom);
  const max = niceMax(Math.max(0, ...data.flatMap((point) => [point.income, point.expense])));
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const count = data.length;

  const xFor = (index: number) => margin.left + (count <= 1 ? plotW / 2 : (index / (count - 1)) * plotW);
  const yFor = (value: number) => margin.top + plotH * (1 - Math.max(0, value) / max);
  const profitPoints = data.map((point, index) => ({ x: xFor(index), y: yFor(point.income) }));
  const spendPoints = data.map((point, index) => ({ x: xFor(index), y: yFor(point.expense) }));
  const profitLine = smoothPath(profitPoints, 0.14, margin.top, margin.top + plotH);
  const spendLine = smoothPath(spendPoints, 0.14, margin.top, margin.top + plotH);
  const bottomY = margin.top + plotH;
  const profitArea = `${profitLine} L ${profitPoints[count - 1]?.x ?? margin.left} ${bottomY} L ${profitPoints[0]?.x ?? margin.left} ${bottomY} Z`;
  const spendArea = `${spendLine} L ${spendPoints[count - 1]?.x ?? margin.left} ${bottomY} L ${spendPoints[0]?.x ?? margin.left} ${bottomY} Z`;
  const labelEvery = count > 8 ? Math.ceil(count / 6) : 1;

  const handleMove = (event: React.MouseEvent<SVGRectElement>) => {
    if (count === 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const relative = (event.clientX - rect.left) / Math.max(1, rect.width);
    const index = Math.round(relative * (count - 1));
    setHover(Math.min(count - 1, Math.max(0, index)));
  };

  return (
    <div
      ref={ref}
      className="relative w-full"
      style={{ minHeight: height }}
      role="img"
      aria-label="Profit and spending over time"
    >
      {width > 0 && count > 0 && (
        <>
          <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block">
            {ticks.map((tick) => {
              const y = yFor(max * tick);
              return (
                <g key={tick}>
                  <line
                    x1={margin.left}
                    x2={width - margin.right}
                    y1={y}
                    y2={y}
                    stroke={tick === 0 ? "#dedede" : "#e9e9e9"}
                    strokeDasharray={tick === 0 ? undefined : "3 5"}
                  />
                  <text x={margin.left - 8} y={y + 3.5} textAnchor="end" fontSize="10.5" fill="#666666">
                    {formatAxisMoney(max * tick, currency)}
                  </text>
                </g>
              );
            })}

            <path d={spendArea} fill="#a13d63" fillOpacity="0.07" />
            <path d={profitArea} fill="#62bbc1" fillOpacity="0.18" />
            <path d={spendLine} fill="none" stroke="#a13d63" strokeWidth="2.25" strokeLinecap="round" />
            <path d={profitLine} fill="none" stroke="#1f5f64" strokeWidth="2.25" strokeLinecap="round" />

            {data.map((point, index) =>
              index % labelEvery === 0 || index === count - 1 ? (
                <text key={point.key} x={xFor(index)} y={height - 8} textAnchor="middle" fontSize="11" fill="#666666">
                  {point.label}
                </text>
              ) : null,
            )}

            {hover !== null && data[hover] && (
              <g pointerEvents="none">
                <line
                  x1={xFor(hover)}
                  x2={xFor(hover)}
                  y1={margin.top}
                  y2={bottomY}
                  stroke="#a3a3a3"
                  strokeDasharray="3 4"
                />
                <circle cx={xFor(hover)} cy={yFor(data[hover].income)} r="4" fill="#1f5f64" stroke="#fff" strokeWidth="2" />
                <circle cx={xFor(hover)} cy={yFor(data[hover].expense)} r="4" fill="#a13d63" stroke="#fff" strokeWidth="2" />
              </g>
            )}

            <rect
              x={margin.left}
              y={margin.top}
              width={plotW}
              height={plotH}
              fill="transparent"
              onMouseMove={handleMove}
              onMouseLeave={() => setHover(null)}
            />
          </svg>
          {hover !== null && data[hover] && (
            <ChartTooltip leftPct={(xFor(hover) / Math.max(1, width)) * 100}>
              <div className="mb-1.5 font-display text-[13px] font-semibold">{data[hover].label}</div>
              <div className="space-y-1">
                <TooltipRow label="Profit" value={formatMoney(data[hover].income, currency)} color="#8fe1e6" />
                <TooltipRow label="Spend" value={formatMoney(data[hover].expense, currency)} color="#f0a6c0" />
                <div className="my-1.5 h-px bg-white/10" />
                <TooltipRow label="Net" value={formatMoney(data[hover].net, currency, { showPlus: true })} strong />
              </div>
            </ChartTooltip>
          )}
        </>
      )}
    </div>
  );
}

// ——— Forecast balance projection ————————————————————————————————————————————

interface ForecastChartProps {
  points: ForecastPoint[];
  startingBalanceCents: number;
  currency: string;
  height?: number;
}

export function ForecastChart({ points, startingBalanceCents, currency, height = 270 }: ForecastChartProps) {
  const [ref, width] = useMeasuredWidth<HTMLDivElement>();
  const [hover, setHover] = React.useState<number | null>(null);

  const series = [
    { label: "Now", balanceCents: startingBalanceCents, netCents: 0, monthKey: "now" },
    ...points.map((point) => ({
      label: point.label,
      balanceCents: point.endingBalanceCents,
      netCents: point.netCents,
      monthKey: point.monthKey,
    })),
  ];
  const count = series.length;
  const values = series.map((item) => item.balanceCents);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const domainMin = Math.min(0, minValue);
  const rawSpan = maxValue - domainMin;
  const domainMax = domainMin + niceMax(rawSpan || Math.max(1, Math.abs(maxValue) || 100));
  const margin = { top: 16, right: 12, bottom: 28, left: width < 420 ? 44 : 54 };
  const plotW = Math.max(10, width - margin.left - margin.right);
  const plotH = Math.max(10, height - margin.top - margin.bottom);
  const span = domainMax - domainMin || 1;
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  const xFor = (index: number) => margin.left + (count <= 1 ? plotW / 2 : (index / (count - 1)) * plotW);
  const yFor = (value: number) => margin.top + plotH * (1 - (value - domainMin) / span);
  const coords = series.map((item, index) => ({ x: xFor(index), y: yFor(item.balanceCents) }));
  const line = smoothPath(coords, 0.13, margin.top, margin.top + plotH);
  const area = `${line} L ${coords[count - 1]?.x ?? margin.left} ${margin.top + plotH} L ${coords[0]?.x ?? margin.left} ${margin.top + plotH} Z`;
  const labelEvery = Math.max(1, Math.ceil((count - 1) / 6));

  const handleMove = (event: React.MouseEvent<SVGRectElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const relative = (event.clientX - rect.left) / Math.max(1, rect.width);
    const index = Math.round(relative * (count - 1));
    setHover(Math.min(count - 1, Math.max(0, index)));
  };

  return (
    <div ref={ref} className="relative w-full" style={{ minHeight: height }} role="img" aria-label="Projected balance over time">
      {width > 0 && count > 1 && (
        <>
          <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block">
            {ticks.map((tick) => {
              const value = domainMin + span * tick;
              const y = yFor(value);
              return (
                <g key={tick}>
                  <line
                    x1={margin.left}
                    x2={width - margin.right}
                    y1={y}
                    y2={y}
                    stroke={tick === 0 ? "#dedede" : "#e9e9e9"}
                    strokeDasharray={tick === 0 ? undefined : "3 5"}
                  />
                  <text x={margin.left - 8} y={y + 3.5} textAnchor="end" fontSize="10.5" fill="#666666">
                    {formatAxisMoney(value, currency)}
                  </text>
                </g>
              );
            })}

            {domainMin < 0 && (
              <line
                x1={margin.left}
                x2={width - margin.right}
                y1={yFor(0)}
                y2={yFor(0)}
                stroke="#a13d63"
                strokeDasharray="4 4"
                strokeWidth="1.25"
              />
            )}

            <path d={area} fill="#62bbc1" fillOpacity="0.2" />
            <path d={line} fill="none" stroke="#a13d63" strokeWidth="2.5" strokeLinecap="round" />

            <circle cx={coords[0].x} cy={coords[0].y} r="3.5" fill="#a13d63" stroke="#fff" strokeWidth="2" />
            {points.length > 0 && (
              <circle
                cx={coords[count - 1].x}
                cy={coords[count - 1].y}
                r="4.5"
                fill="#f1d302"
                stroke="#000000"
                strokeWidth="2"
              />
            )}

            {series.map((item, index) =>
              index % labelEvery === 0 || index === count - 1 ? (
                <text
                  key={`${item.label}-${index}`}
                  x={xFor(index)}
                  y={height - 8}
                  textAnchor={index === 0 ? "start" : index === count - 1 ? "end" : "middle"}
                  fontSize="11"
                  fill="#666666"
                >
                  {item.label}
                </text>
              ) : null,
            )}

            {hover !== null && (
              <g pointerEvents="none">
                <line
                  x1={xFor(hover)}
                  x2={xFor(hover)}
                  y1={margin.top}
                  y2={margin.top + plotH}
                  stroke="#a3a3a3"
                  strokeDasharray="3 4"
                />
                <circle cx={xFor(hover)} cy={yFor(series[hover].balanceCents)} r="4.5" fill="#a13d63" stroke="#fff" strokeWidth="2" />
              </g>
            )}

            <rect
              x={margin.left}
              y={margin.top}
              width={plotW}
              height={plotH}
              fill="transparent"
              onMouseMove={handleMove}
              onMouseLeave={() => setHover(null)}
            />
          </svg>
          {hover !== null && (
            <ChartTooltip leftPct={(xFor(hover) / Math.max(1, width)) * 100}>
              <div className="mb-1.5 font-display text-[13px] font-semibold">{series[hover].label}</div>
              <div className="space-y-1">
                <TooltipRow label="Balance" value={formatMoney(series[hover].balanceCents, currency)} strong />
                {hover > 0 && (
                  <TooltipRow
                    label="Net change"
                    value={formatMoney(series[hover].netCents, currency, { showPlus: true })}
                  />
                )}
              </div>
            </ChartTooltip>
          )}
        </>
      )}
    </div>
  );
}
