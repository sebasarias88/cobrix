"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { day, money, moneyShort } from "@/lib/format";

export interface SeriesDef {
  key: string;
  label: string;
  color: string;
}

function ChartTooltip({ active, payload, label, series, labelFormat }: {
  active?: boolean;
  payload?: { dataKey: string; value: number }[];
  label?: string;
  series: SeriesDef[];
  labelFormat: (l: string) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-card">
      <p className="mb-1 font-semibold">{label ? labelFormat(label) : ""}</p>
      {series.map((s) => {
        const v = payload.find((p) => p.dataKey === s.key)?.value ?? 0;
        return (
          <p key={s.key} className="flex items-center gap-2 text-muted">
            <span className="size-2 rounded-full" style={{ background: s.color }} />
            {s.label}
            <span className="ml-auto pl-3 font-semibold text-text">{money(v)}</span>
          </p>
        );
      })}
    </div>
  );
}

export function Legend({ series }: { series: SeriesDef[] }) {
  if (series.length < 2) return null;
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {series.map((s) => (
        <span key={s.key} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: s.color }} />
          {s.label}
        </span>
      ))}
    </div>
  );
}

const axisProps = {
  tickLine: false,
  axisLine: false,
  tick: { fill: "var(--faint)", fontSize: 11 },
} as const;

export function BarsChart<T extends { label: string }>({
  data,
  series,
  height = 220,
  labelFormat = (l: string) => day(l, "d MMM"),
  tickFormat = (l: string) => day(l, "d"),
}: {
  data: T[];
  series: SeriesDef[];
  height?: number;
  labelFormat?: (l: string) => string;
  tickFormat?: (l: string) => string;
}) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: 4, bottom: 0 }} barGap={2} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke="var(--line)" strokeOpacity={0.6} />
          <XAxis dataKey="label" {...axisProps} tickFormatter={tickFormat} interval="preserveStartEnd" minTickGap={8} />
          <YAxis {...axisProps} width={64} tickFormatter={(v) => moneyShort(v)} />
          <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltip series={series} labelFormat={labelFormat} />} />
          {series.map((s) => (
            <Bar key={s.key} dataKey={s.key} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={22} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AreaTrend<T extends { label: string }>({
  data,
  series,
  height = 220,
  labelFormat = (l: string) => day(l, "EEE d MMM"),
  tickFormat = (l: string) => day(l, "d MMM"),
}: {
  data: T[];
  series: SeriesDef[];
  height?: number;
  labelFormat?: (l: string) => string;
  tickFormat?: (l: string) => string;
}) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
          <defs>
            {series.map((s) => (
              <linearGradient key={s.key} id={`g-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={0.28} />
                <stop offset="100%" stopColor={s.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid vertical={false} stroke="var(--line)" strokeOpacity={0.6} />
          <XAxis dataKey="label" {...axisProps} tickFormatter={tickFormat} interval="preserveStartEnd" minTickGap={24} />
          <YAxis {...axisProps} width={64} tickFormatter={(v) => moneyShort(v)} />
          <Tooltip cursor={{ stroke: "var(--faint)", strokeDasharray: "3 3" }} content={<ChartTooltip series={series} labelFormat={labelFormat} />} />
          {series.map((s) => (
            <Area key={s.key} type="monotone" dataKey={s.key} stroke={s.color} strokeWidth={2} fill={`url(#g-${s.key})`} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--surface)" }} />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Donut({ data, size = 160, centerLabel, centerValue }: { data: { name: string; value: number; color: string }[]; size?: number; centerLabel?: string; centerValue?: string }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={total ? data : [{ name: "-", value: 1, color: "var(--line)" }]} dataKey="value" innerRadius="70%" outerRadius="100%" stroke="var(--surface)" strokeWidth={2} paddingAngle={0} startAngle={90} endAngle={-270}>
            {(total ? data : [{ name: "-", value: 1, color: "var(--line)" }]).map((d) => (
              <Cell key={d.name} fill={d.color} />
            ))}
          </Pie>
          <Tooltip
            content={({ active, payload }) =>
              active && payload?.[0] ? (
                <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-card">
                  <span className="font-semibold">{String(payload[0].name)}</span>: {money(Number(payload[0].value))}
                </div>
              ) : null
            }
          />
        </PieChart>
      </ResponsiveContainer>
      {centerValue && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="amount text-xl font-bold">{centerValue}</span>
          {centerLabel && <span className="text-[11px] text-muted">{centerLabel}</span>}
        </div>
      )}
    </div>
  );
}
