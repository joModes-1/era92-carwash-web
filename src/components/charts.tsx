'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from './ui';

const VIOLET = '#AC00FF';
const NAVY = '#283B8F';
const ORANGE = '#FF721D';
const GRID = '#F1E9FA';
const AXIS = '#5D6580';

export const SERIES_COLORS = ['#8B3FE8', '#283B8F', '#FF721D', '#0B9E62', '#3B5BDB', '#E03150', '#A87BF5'];

function TooltipBox({ active, payload, label, format }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl bg-ink-900 px-3 py-2 text-[12px] text-white shadow-pop">
      <div className="mb-1 font-semibold opacity-80">{label}</div>
      {payload.map((p: any) => (
        <div key={p.dataKey} className="tnum flex items-center gap-2">
          <span className="size-2 rounded-full" style={{ background: p.color || p.fill }} />
          {p.name}: <b>{format ? format(p.value, p.dataKey) : p.value}</b>
        </div>
      ))}
    </div>
  );
}

/** Area chart over days (trend). */
export function TrendArea({
  data,
  x,
  series,
  height = 260,
  format,
  yFormat,
}: {
  data: any[];
  x: string;
  series: Array<{ key: string; name: string; color?: string }>;
  height?: number;
  format?: (v: number, key: string) => string;
  yFormat?: (v: number) => string;
}) {
  if (!data?.length) return <EmptyState title="No data yet" />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          {series.map((s, i) => (
            <linearGradient key={s.key} id={`g-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color || (i ? NAVY : VIOLET)} stopOpacity={0.28} />
              <stop offset="100%" stopColor={s.color || (i ? NAVY : VIOLET)} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey={x} tick={{ fill: AXIS, fontSize: 12 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: AXIS, fontSize: 12 }} axisLine={false} tickLine={false} width={64} tickFormatter={yFormat} />
        <Tooltip content={<TooltipBox format={format} />} />
        {series.map((s, i) => (
          <Area
            key={s.key}
            type="monotone"
            dataKey={s.key}
            name={s.name}
            stroke={s.color || (i ? NAVY : VIOLET)}
            strokeWidth={2.5}
            fill={`url(#g-${s.key})`}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** Vertical bars (by hour, by branch). */
export function Bars({
  data,
  x,
  y,
  name,
  height = 240,
  format,
  yFormat,
  color = VIOLET,
}: {
  data: any[];
  x: string;
  y: string;
  name: string;
  height?: number;
  format?: (v: number) => string;
  yFormat?: (v: number) => string;
  color?: string;
}) {
  if (!data?.length) return <EmptyState title="No data yet" />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey={x} tick={{ fill: AXIS, fontSize: 12 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: AXIS, fontSize: 12 }} axisLine={false} tickLine={false} width={56} tickFormatter={yFormat} />
        <Tooltip content={<TooltipBox format={format ? (v: number) => format(v) : undefined} />} cursor={{ fill: '#F6E9FF' }} />
        <Bar dataKey={y} name={name} fill={color} radius={[6, 6, 0, 0]} maxBarSize={36} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Donut with a legend (payment mix, car-type mix). */
export function Donut({
  data,
  height = 220,
  format,
}: {
  data: Array<{ name: string; value: number }>;
  height?: number;
  format?: (v: number) => string;
}) {
  const rows = data.filter((d) => d.value > 0);
  if (!rows.length) return <EmptyState title="No data yet" />;
  const total = rows.reduce((s, d) => s + d.value, 0);
  return (
    <div className="flex items-center gap-6">
      <div style={{ width: height, height }} className="shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={rows} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="100%" paddingAngle={2} stroke="none">
              {rows.map((_, i) => (
                <Cell key={i} fill={SERIES_COLORS[i % SERIES_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip content={<TooltipBox format={format ? (v: number) => format(v) : undefined} />} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        {rows.map((d, i) => (
          <div key={d.name} className="text-[13px]">
            <div className="flex items-center gap-2">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: SERIES_COLORS[i % SERIES_COLORS.length] }} />
              <span className="truncate text-ink-700">{d.name}</span>
              <span className="tnum ml-auto text-ink-500">{Math.round((d.value / total) * 100)}%</span>
            </div>
            <div className="tnum pl-[18px] font-semibold whitespace-nowrap text-ink-900">{format ? format(d.value) : d.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export { ORANGE, NAVY, VIOLET };
