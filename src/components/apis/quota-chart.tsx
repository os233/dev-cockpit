"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { budgetUsage, formatCurrency } from "@/lib/format";
import type { Currency } from "@/types";

export interface QuotaChartDatum {
  id: number;
  provider: string;
  accountName: string;
  remaining: number;
  budget: number;
  currency: Currency;
  low: boolean;
}

interface QuotaTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: QuotaChartDatum }>;
}

function QuotaTooltip({ active, payload }: QuotaTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const datum = payload[0]?.payload;
  if (!datum) return null;

  const usage = budgetUsage({
    remaining_balance: datum.remaining,
    monthly_budget: datum.budget,
  });

  return (
    <div className="min-w-[200px] rounded-xl border border-white/12 bg-[#101318]/96 p-3 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-ink">{datum.provider}</span>
        {datum.low ? (
          <span className="rounded-full border border-bad/28 bg-bad/10 px-1.5 py-px text-[9.5px] leading-4 text-bad">
            低余额
          </span>
        ) : null}
      </div>
      <p className="mt-0.5 text-[10.5px] text-faint">{datum.accountName}</p>
      <div className="mt-2.5 space-y-1.5 border-t border-white/[0.07] pt-2.5 text-[11.5px]">
        <div className="flex items-center justify-between gap-6">
          <span className="text-muted">剩余额度</span>
          <span className={`font-mono tabular-nums ${datum.low ? "text-bad" : "text-ink"}`}>
            {formatCurrency(datum.remaining, datum.currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-6">
          <span className="text-muted">本月预算</span>
          <span className="font-mono text-muted tabular-nums">
            {formatCurrency(datum.budget, datum.currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-6">
          <span className="text-muted">预算已用</span>
          <span className="font-mono text-muted tabular-nums">{usage.percent.toFixed(1)}%</span>
        </div>
      </div>
    </div>
  );
}

function formatAxisTick(value: number): string {
  if (!Number.isFinite(value)) return "";
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${Number((value / 1_000_000).toFixed(1))}M`;
  if (abs >= 1_000) return `${Number((value / 1_000).toFixed(1))}k`;
  return String(Math.round(value * 100) / 100);
}

export function QuotaChart({ data }: { data: QuotaChartDatum[] }) {
  if (data.length === 0) {
    return (
      <div className="flex h-[272px] items-center justify-center text-xs text-faint">
        添加 API 账户后，这里会显示预算与余额对比
      </div>
    );
  }

  return (
    <div className="h-[272px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 12, right: 10, left: -12, bottom: 2 }}
          barGap={6}
          barCategoryGap="28%"
        >
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
          <XAxis
            dataKey="provider"
            tickLine={false}
            axisLine={false}
            tickMargin={12}
            tick={{ fill: "#a2aab7", fontSize: 11, fontFamily: "var(--font-geist-mono), monospace" }}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={50}
            tickMargin={6}
            tick={{ fill: "#5d6572", fontSize: 10, fontFamily: "var(--font-geist-mono), monospace" }}
            tickFormatter={(value: number) => formatAxisTick(value)}
          />
          <Tooltip
            content={<QuotaTooltip />}
            cursor={{ fill: "rgba(255,255,255,0.03)", stroke: "none", strokeWidth: 0 }}
            wrapperStyle={{ outline: "none", zIndex: 30 }}
          />
          <Bar
            dataKey="budget"
            name="本月预算"
            fill="#333b48"
            radius={[6, 6, 2, 2]}
            barSize={24}
            animationDuration={700}
          />
          <Bar
            dataKey="remaining"
            name="剩余额度"
            radius={[6, 6, 2, 2]}
            barSize={24}
            animationDuration={700}
          >
            {data.map((entry) => (
              <Cell key={entry.id} fill={entry.low ? "#ff6b6b" : "#7c8cff"} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
