"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Gauge,
  LoaderCircle,
  Plus,
  Radar,
  RefreshCw,
  ScrollText,
  Server,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import {
  JOB_STATUS_META,
  JobStatusIcon,
  LiveBadge,
  StatusLed,
  SERVICE_STATUS_META,
} from "@/components/ui/status";
import { useToast } from "@/components/ui/toast";
import { useNow, usePoll } from "@/hooks/use-polling";
import {
  budgetUsage,
  formatClock,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatDuration,
  formatLatency,
  formatRelativeTime,
  isLowBalance,
  providerStyle,
} from "@/lib/format";
import { apiFetch, getErrorMessage } from "@/lib/client";
import type {
  CheckAllResult,
  CheckResult,
  OverviewData,
  Service,
} from "@/types";

type IconTone = "ok" | "bad" | "warn" | "accent";

const TILE_TONE: Record<IconTone, string> = {
  ok: "border-ok/20 bg-ok/10 text-ok",
  bad: "border-bad/24 bg-bad/10 text-bad",
  warn: "border-warn/22 bg-warn/10 text-warn",
  accent: "border-accent/25 bg-accent/10 text-accent",
};

interface StatCardProps {
  label: string;
  code: string;
  icon: typeof Activity;
  tone: IconTone;
  value: ReactNode;
  visual?: ReactNode;
  footer: ReactNode;
  footerRight?: ReactNode;
  delay: number;
}

function StatCard({ label, code, icon: Icon, tone, value, visual, footer, footerRight, delay }: StatCardProps) {
  return (
    <article
      className="panel rise flex flex-col p-5"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[12.5px] font-medium tracking-[0.01em] text-[#b3bac5]">{label}</p>
          <p className="mt-1 font-mono text-[9.5px] tracking-[0.16em] text-faint uppercase">{code}</p>
        </div>
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-[10px] border ${TILE_TONE[tone]}`}>
          <Icon className="size-[17px]" strokeWidth={2} />
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-baseline gap-x-1.5 font-mono tabular-nums">{value}</div>

      <div className="mt-3.5 flex h-5 items-center">{visual}</div>

      <div className="mt-3 flex items-center justify-between gap-2 text-[11.5px] leading-none">
        <div className="min-w-0 truncate text-muted">{footer}</div>
        {footerRight ? <div className="shrink-0">{footerRight}</div> : null}
      </div>
    </article>
  );
}

function OverviewSkeleton() {
  return (
    <div aria-busy="true" aria-label="正在加载总览数据">
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4 xl:gap-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="panel p-5">
            <div className="flex items-start justify-between">
              <div className="space-y-2">
                <div className="skeleton h-3.5 w-24" />
                <div className="skeleton h-2.5 w-16" />
              </div>
              <div className="skeleton size-9 rounded-[10px]" />
            </div>
            <div className="skeleton mt-5 h-8 w-28" />
            <div className="skeleton mt-4 h-1.5 w-full" />
            <div className="skeleton mt-4 h-3 w-36" />
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="panel p-5 xl:col-span-7">
          <div className="skeleton h-4 w-28" />
          <div className="mt-6 space-y-4">
            {[0, 1, 2].map((item) => (
              <div key={item} className="flex items-center gap-3">
                <div className="skeleton size-3 rounded-full" />
                <div className="flex-1 space-y-2">
                  <div className="skeleton h-3.5 w-40" />
                  <div className="skeleton h-2.5 w-64 max-w-full" />
                </div>
                <div className="skeleton h-7 w-16" />
              </div>
            ))}
          </div>
        </div>
        <div className="panel p-5 xl:col-span-5">
          <div className="skeleton h-4 w-28" />
          <div className="mt-6 space-y-5">
            {[0, 1, 2].map((item) => (
              <div key={item} className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="skeleton size-7 rounded-lg" />
                  <div className="flex-1 space-y-2">
                    <div className="skeleton h-3 w-24" />
                    <div className="skeleton h-2.5 w-32" />
                  </div>
                  <div className="skeleton h-4 w-16" />
                </div>
                <div className="skeleton ml-10 h-1.5" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="panel mt-4 p-5">
        <div className="skeleton h-4 w-28" />
        <div className="mt-6 space-y-4">
          {[0, 1, 2].map((item) => (
            <div key={item} className="flex items-center gap-3">
              <div className="skeleton size-8 rounded-lg" />
              <div className="skeleton h-3.5 w-44" />
              <div className="skeleton ml-auto h-3 w-24" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function firstLine(text: string): string {
  const line = text
    .split(/\r?\n/)
    .map((item) => item.trim())
    .find(Boolean);
  if (!line) return "—";
  return line.length > 90 ? `${line.slice(0, 89)}…` : line;
}

function serviceLatencyClass(service: Service): string {
  if (service.status !== "up" || service.latency_ms === null) {
    return service.status === "down" ? "text-bad" : "text-faint";
  }
  return service.latency_ms >= 1000 ? "text-warn" : "text-ink";
}

export function OverviewClient() {
  const { toast } = useToast();
  const now = useNow(15_000);
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkingAll, setCheckingAll] = useState(false);
  const [checkingIds, setCheckingIds] = useState<Set<number>>(new Set());

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const next = await apiFetch<OverviewData>("/api/overview");
      setData(next);
      setError(null);
    } catch (err) {
      if (!silent) setError(getErrorMessage(err));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  usePoll(
    useCallback(async () => {
      try {
        const next = await apiFetch<OverviewData>("/api/overview");
        setData(next);
        setError(null);
      } catch {
        // 后台轮询失败不打断当前界面，下一轮自动重试
      }
    }, []),
    15_000,
  );

  const handleCheckAll = async () => {
    if (checkingAll) return;
    setCheckingAll(true);
    try {
      const result = await apiFetch<CheckAllResult>("/api/services/check-all", { method: "POST" });
      const { up, down, total } = result.summary;
      toast({
        variant: down > 0 ? "info" : "success",
        title: down > 0 ? `检测完成：${down} 个服务离线` : "全部服务运行正常",
        description: `共检测 ${total} 个服务 · ${up} 个在线 · ${down} 个离线`,
      });
      await load(true);
    } catch (err) {
      toast({ variant: "error", title: "批量检测失败", description: getErrorMessage(err) });
    } finally {
      setCheckingAll(false);
    }
  };

  const handleCheckOne = async (service: Service) => {
    if (checkingIds.has(service.id)) return;
    setCheckingIds((prev) => new Set(prev).add(service.id));
    try {
      const result = await apiFetch<CheckResult>(`/api/services/${service.id}/check`, {
        method: "POST",
      });
      const updated = result.service;
      toast({
        variant: updated.status === "up" ? "success" : "error",
        title: `${service.name} · ${SERVICE_STATUS_META[updated.status].label}`,
        description:
          updated.status === "up"
            ? `真实响应延迟 ${formatLatency(updated.latency_ms)}`
            : "探测未通过（非 2xx/3xx、网络错误或 5 秒超时）",
      });
      await load(true);
    } catch (err) {
      toast({ variant: "error", title: `测速失败：${service.name}`, description: getErrorMessage(err) });
    } finally {
      setCheckingIds((prev) => {
        const next = new Set(prev);
        next.delete(service.id);
        return next;
      });
    }
  };

  const lowAccount = data?.accounts.lowest ?? null;
  const jobs = data?.jobs_24h;
  const failureRate = jobs && jobs.total > 0 ? Math.round((jobs.failed / jobs.total) * 100) : 0;

  return (
    <div>
      <PageHeader
        section="overview"
        title="运行总览"
        description="本地服务、自动化任务与 API 成本的实时脉搏。所有探活与日志都落在本机 SQLite，不经过任何外部服务。"
        actions={
          <>
            <span className="hidden sm:inline-flex">
              <LiveBadge label="Auto refresh · 15s" />
            </span>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleCheckAll}
              disabled={checkingAll || loading}
            >
              <RefreshCw className={`size-3.5 ${checkingAll ? "animate-spin" : ""}`} strokeWidth={2.2} />
              {checkingAll ? "正在探测全部服务…" : "立即全部检测"}
            </button>
          </>
        }
      />

      {loading && !data ? <OverviewSkeleton /> : null}

      {!loading && !data && error ? (
        <div className="panel flex flex-col items-center px-6 py-14 text-center">
          <span className="mb-4 flex size-12 items-center justify-center rounded-2xl border border-bad/25 bg-bad/10 text-bad">
            <TriangleAlert className="size-5" strokeWidth={1.9} />
          </span>
          <p className="text-sm font-medium text-ink">总览数据加载失败</p>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted">{error}</p>
          <button type="button" className="btn btn-secondary mt-5" onClick={() => void load()}>
            <RefreshCw className="size-3.5" />
            重新加载
          </button>
        </div>
      ) : null}

      {data && jobs ? (
        <>
          {/* ── 4 张核心指标卡 ─────────────────────────────── */}
          <section
            className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4 xl:gap-4"
            aria-label="核心指标"
          >
            <StatCard
              label="在线服务"
              code="Services · live"
              icon={Radar}
              tone={data.services.down > 0 ? "bad" : "ok"}
              delay={0}
              value={
                <>
                  <span className={data.services.down > 0 ? "text-bad" : "text-ok"}>
                    {data.services.up}
                  </span>
                  <span className="text-[21px] font-medium text-muted">/ {data.services.total}</span>
                </>
              }
              visual={
                data.service_list.length > 0 ? (
                  <div className="flex w-full items-center gap-1.5">
                    {data.service_list.slice(0, 12).map((service) => (
                      <span
                        key={service.id}
                        title={`${service.name} · ${SERVICE_STATUS_META[service.status].label}`}
                        className={`h-1.5 flex-1 rounded-full ${
                          service.status === "up"
                            ? "bg-ok/80"
                            : service.status === "down"
                              ? "bg-bad"
                              : "bg-warn/70"
                        }`}
                      />
                    ))}
                    {data.services.total > 12 ? (
                      <span className="font-mono text-[10px] text-faint">+{data.services.total - 12}</span>
                    ) : null}
                  </div>
                ) : (
                  <span className="font-mono text-[10px] tracking-wide text-faint uppercase">
                    No services yet
                  </span>
                )
              }
              footer={
                data.services.total === 0
                  ? "尚未添加被监控服务"
                  : data.services.down > 0
                    ? `${data.services.down} 个服务离线，需立即处理`
                    : data.services.unknown > 0
                      ? `${data.services.unknown} 个服务等待首次检测`
                      : "全部服务在线，运行平稳"
              }
              footerRight={
                <Link
                  href="/services"
                  className="inline-flex items-center gap-0.5 text-[11px] text-muted transition-colors hover:text-ink"
                >
                  详情
                  <ArrowRight className="size-3" />
                </Link>
              }
            />

            <StatCard
              label="近 24h 失败任务"
              code="Job failures · 24h"
              icon={ScrollText}
              tone={jobs.failed > 0 ? "bad" : "ok"}
              delay={70}
              value={
                <>
                  <span className={jobs.failed > 0 ? "text-bad" : "text-ink"}>{jobs.failed}</span>
                  <span className="text-[14px] font-normal text-muted">/ {jobs.total} 次执行</span>
                </>
              }
              visual={
                jobs.total > 0 ? (
                  <div
                    className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.055]"
                    title={`成功 ${jobs.success} · 失败 ${jobs.failed} · 运行中 ${jobs.running}`}
                  >
                    {jobs.success > 0 ? (
                      <span className="bg-ok/80" style={{ width: `${(jobs.success / jobs.total) * 100}%` }} />
                    ) : null}
                    {jobs.running > 0 ? (
                      <span className="stripes bg-warn/50" style={{ width: `${(jobs.running / jobs.total) * 100}%` }} />
                    ) : null}
                    {jobs.failed > 0 ? (
                      <span className="bg-bad" style={{ width: `${(jobs.failed / jobs.total) * 100}%` }} />
                    ) : null}
                  </div>
                ) : (
                  <span className="font-mono text-[10px] tracking-wide text-faint uppercase">
                    No runs in 24h
                  </span>
                )
              }
              footer={
                jobs.failed > 0
                  ? `失败率 ${failureRate}% · 需要关注`
                  : "近 24 小时没有失败记录"
              }
              footerRight={
                <Link
                  href="/logs"
                  className="inline-flex items-center gap-0.5 text-[11px] text-muted transition-colors hover:text-ink"
                >
                  日志
                  <ArrowRight className="size-3" />
                </Link>
              }
            />

            <StatCard
              label="低余额预警 API"
              code="Quota alerts"
              icon={Wallet}
              tone={data.accounts.low > 0 ? "bad" : "ok"}
              delay={140}
              value={
                <>
                  <span className={data.accounts.low > 0 ? "text-bad" : "text-ink"}>
                    {data.accounts.low}
                  </span>
                  <span className="text-[14px] font-normal text-muted">/ {data.accounts.total} 个账户</span>
                </>
              }
              visual={
                data.account_list.length > 0 ? (
                  <div className="flex w-full items-center gap-1.5">
                    {data.account_list.slice(0, 12).map((account) => {
                      const low = isLowBalance(account);
                      return (
                        <span
                          key={account.id}
                          title={`${account.provider} · 剩余 ${formatCurrency(account.remaining_balance, account.currency)}`}
                          className={`h-1.5 flex-1 rounded-full ${low ? "bg-bad" : "bg-ok/70"}`}
                        />
                      );
                    })}
                    <span className="ml-1 shrink-0 font-mono text-[10px] text-faint">
                      {lowAccount
                        ? `预警线以下`
                        : data.accounts.total > 0
                          ? "全部健康"
                          : "暂无账户"}
                    </span>
                  </div>
                ) : (
                  <span className="font-mono text-[10px] tracking-wide text-faint uppercase">
                    No accounts yet
                  </span>
                )
              }
              footer={
                lowAccount
                  ? `${lowAccount.provider} 剩余 ${formatCurrency(lowAccount.remaining_balance, lowAccount.currency)}`
                  : "全部 API 余额高于预警线"
              }
              footerRight={
                <Link
                  href="/apis"
                  className="inline-flex items-center gap-0.5 text-[11px] text-muted transition-colors hover:text-ink"
                >
                  台账
                  <ArrowRight className="size-3" />
                </Link>
              }
            />

            <StatCard
              label="最近一次探活"
              code="Last probe"
              icon={Clock}
              tone="accent"
              delay={210}
              value={
                <span
                  className="text-[28px] font-medium tracking-[-0.03em] text-ink"
                  title={formatDateTime(data.services.last_checked_at)}
                >
                  {formatClock(data.services.last_checked_at)}
                </span>
              }
              visual={
                <div className="flex items-center gap-1.5 font-mono text-[9.5px] tracking-[0.05em] text-muted uppercase">
                  <span className="rounded-md border border-white/[0.08] bg-white/[0.03] px-1.5 py-1">
                    node-cron
                  </span>
                  <span className="rounded-md border border-white/[0.08] bg-white/[0.03] px-1.5 py-1">
                    60s cycle
                  </span>
                  <span className="ml-auto inline-flex items-center gap-1 text-faint">
                    <Activity className="size-3 text-accent" />
                    live
                  </span>
                </div>
              }
              footer={
                data.services.last_checked_at
                  ? `${formatDate(data.services.last_checked_at)} · ${formatRelativeTime(data.services.last_checked_at, now)}`
                  : "尚无探活记录，点击右上角开始检测"
              }
              footerRight={
                <button
                  type="button"
                  className="inline-flex items-center gap-0.5 text-[11px] text-muted transition-colors hover:text-ink disabled:opacity-40"
                  onClick={handleCheckAll}
                  disabled={checkingAll}
                >
                  重测
                  <RefreshCw className={`size-3 ${checkingAll ? "animate-spin" : ""}`} />
                </button>
              }
            />
          </section>

          {/* ── 服务健康 + API 额度哨兵 ─────────────────────── */}
          <section className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="panel rise flex flex-col overflow-hidden xl:col-span-7" style={{ animationDelay: "260ms" }}>
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
                <div className="flex items-center gap-3">
                  <span className="flex size-8 items-center justify-center rounded-[9px] border border-white/[0.08] bg-white/[0.035] text-[#b9c1cd]">
                    <Server className="size-4" strokeWidth={1.9} />
                  </span>
                  <div>
                    <h2 className="section-title">服务健康</h2>
                    <p className="section-sub mt-0.5">在线状态与最近一次真实响应延迟</p>
                  </div>
                </div>
                <Link
                  href="/services"
                  className="inline-flex shrink-0 items-center gap-1 text-xs text-muted transition-colors hover:text-ink"
                >
                  管理全部
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </div>

              {data.service_list.length === 0 ? (
                <EmptyState
                  compact
                  icon={Radar}
                  title="还没有被监控的服务"
                  description="添加一个本地或远程 HTTP 地址，Dev Cockpit 会立即开始周期探活。"
                  action={
                    <Link href="/services" className="btn btn-secondary btn-sm">
                      <Radar className="size-3.5" />
                      添加服务
                    </Link>
                  }
                />
              ) : (
                <>
                  <div className="max-h-[420px] overflow-y-auto">
                    {data.service_list.map((service, index) => {
                      const meta = SERVICE_STATUS_META[service.status];
                      const checking = checkingIds.has(service.id);
                      return (
                        <div
                          key={service.id}
                          className={`flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-white/[0.025] sm:px-5 sm:py-4 ${
                            index > 0 ? "border-t border-white/[0.055]" : ""
                          } ${service.status === "down" ? "bg-bad/[0.028]" : ""}`}
                        >
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.06] bg-black/25">
                            <StatusLed status={service.status} />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-[13px] font-medium text-ink">{service.name}</span>
                              <span className="hidden shrink-0 rounded-[5px] border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[9px] tracking-[0.06em] text-faint sm:inline">
                                {service.method}
                              </span>
                              <span
                                className={`shrink-0 rounded-full border px-1.5 py-px text-[10px] leading-4 ${meta.badge}`}
                              >
                                {meta.label}
                              </span>
                            </div>
                            <a
                              href={service.url}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-1 flex max-w-full items-center gap-1 font-mono text-[11px] text-faint transition-colors hover:text-muted"
                              title={service.url}
                            >
                              <span className="truncate">{service.url}</span>
                              <ExternalLink className="size-2.5 shrink-0 opacity-60" />
                            </a>
                          </div>

                          <div className="shrink-0 text-right">
                            <div className={`font-mono text-[12px] font-medium tabular-nums sm:text-[13px] ${serviceLatencyClass(service)}`}>
                              {formatLatency(service.latency_ms)}
                            </div>
                            <div
                              className="mt-1 hidden font-mono text-[10px] text-faint sm:block"
                              title={formatDateTime(service.last_checked_at)}
                            >
                              {service.last_checked_at
                                ? formatRelativeTime(service.last_checked_at, now)
                                : "尚未检测"}
                            </div>
                          </div>

                          <button
                            type="button"
                            className="btn btn-secondary btn-xs shrink-0"
                            onClick={() => void handleCheckOne(service)}
                            disabled={checking}
                            aria-label={`测速 ${service.name}`}
                          >
                            {checking ? (
                              <LoaderCircle className="size-3 animate-spin" />
                            ) : (
                              <Gauge className="size-3" />
                            )}
                            <span className="hidden md:inline">{checking ? "测速中" : "测速"}</span>
                          </button>
                        </div>
                      );
                    })}

                    <Link
                      href="/services"
                      className="flex items-center justify-between gap-3 border-t border-white/[0.055] px-4 py-3 text-xs text-muted transition-colors hover:bg-white/[0.025] hover:text-ink sm:px-5"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Plus className="size-3.5" />
                        监控新的端点
                      </span>
                      <span className="font-mono text-[10px] tracking-[0.04em] text-faint">
                        GET / HEAD
                      </span>
                    </Link>
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-3 border-t border-white/[0.055] bg-black/15 px-4 py-2.5 font-mono text-[10px] tracking-[0.03em] text-faint sm:px-5">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="led led-ok led-xs" aria-hidden="true" />
                      node-cron · 每 60 秒自动巡检
                    </span>
                    <span>5s timeout · 2xx/3xx = UP</span>
                  </div>
                </>
              )}
            </div>

            <div className="panel rise overflow-hidden xl:col-span-5" style={{ animationDelay: "320ms" }}>
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
                <div className="flex items-center gap-3">
                  <span className="flex size-8 items-center justify-center rounded-[9px] border border-white/[0.08] bg-white/[0.035] text-[#b9c1cd]">
                    <Wallet className="size-4" strokeWidth={1.9} />
                  </span>
                  <div>
                    <h2 className="section-title">API 额度哨兵</h2>
                    <p className="section-sub mt-0.5">本月预算消耗与低余额账户</p>
                  </div>
                </div>
                <Link
                  href="/apis"
                  className="inline-flex shrink-0 items-center gap-1 text-xs text-muted transition-colors hover:text-ink"
                >
                  打开台账
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </div>

              {data.account_list.length === 0 ? (
                <EmptyState
                  compact
                  icon={Wallet}
                  title="还没有 API 账户"
                  description="记录各家 API 的剩余额度与月预算，低于预警线时自动标红。"
                  action={
                    <Link href="/apis" className="btn btn-secondary btn-sm">
                      <Wallet className="size-3.5" />
                      添加账户
                    </Link>
                  }
                />
              ) : (
                <>
                  <div>
                    {data.account_list.slice(0, 4).map((account, index) => {
                      const low = isLowBalance(account);
                      const usage = budgetUsage(account);
                      const style = providerStyle(account.provider);
                      return (
                        <div
                          key={account.id}
                          className={`px-5 py-3.5 ${index > 0 ? "border-t border-white/[0.055]" : ""}`}
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.07] font-mono text-[10px] font-semibold"
                              style={{ backgroundColor: style.tint, color: style.text }}
                              aria-hidden="true"
                            >
                              {style.mark}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-[13px] font-medium text-ink">
                                  {account.provider}
                                </span>
                                {low ? (
                                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-bad/28 bg-bad/10 px-1.5 py-px text-[10px] leading-4 text-bad">
                                    <TriangleAlert className="size-2.5" />
                                    低余额
                                  </span>
                                ) : null}
                              </div>
                              <p className="mt-0.5 truncate text-[11px] text-faint">{account.name}</p>
                            </div>
                            <div className="shrink-0 text-right">
                              <div
                                className={`font-mono text-[13.5px] font-medium tabular-nums ${low ? "text-bad" : "text-ink"}`}
                              >
                                {formatCurrency(account.remaining_balance, account.currency)}
                              </div>
                              <div className="mt-0.5 font-mono text-[10px] text-faint">
                                预警线 {formatCurrency(account.alert_threshold, account.currency)}
                              </div>
                            </div>
                          </div>
                          <div className="mt-2.5 flex items-center gap-2.5 pl-11">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                              <div
                                className={`h-full rounded-full ${low ? "bg-bad" : "bg-accent"}`}
                                style={{ width: `${Math.max(usage.percent, 1.5)}%` }}
                              />
                            </div>
                            <span className="w-[86px] shrink-0 text-right font-mono text-[10px] text-faint tabular-nums">
                              已用 {usage.percent.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div
                    className={`flex items-center gap-2 border-t px-5 py-3 text-[11.5px] ${
                      data.accounts.low > 0
                        ? "border-bad/15 bg-bad/[0.055] text-[#ff9b9b]"
                        : "border-white/[0.06] bg-ok/[0.035] text-[#7fe2b6]"
                    }`}
                  >
                    {data.accounts.low > 0 ? (
                      <>
                        <TriangleAlert className="size-3.5 shrink-0" />
                        <span className="truncate">
                          {data.accounts.low} 个账户低于预警线
                          {lowAccount
                            ? ` · ${lowAccount.provider} 仅剩 ${formatCurrency(lowAccount.remaining_balance, lowAccount.currency)}`
                            : ""}
                        </span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="size-3.5 shrink-0" />
                        <span>所有账户余额高于预警线，预算健康</span>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          </section>

          {/* ── 最近任务日志 ─────────────────────────────── */}
          <section className="panel rise mt-4 overflow-hidden" style={{ animationDelay: "380ms" }}>
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="flex size-8 items-center justify-center rounded-[9px] border border-white/[0.08] bg-white/[0.035] text-[#b9c1cd]">
                  <ScrollText className="size-4" strokeWidth={1.9} />
                </span>
                <div>
                  <h2 className="section-title">最近任务日志</h2>
                  <p className="section-sub mt-0.5">
                    脚本每次执行后通过 <span className="font-mono text-[11px] text-muted">POST /api/logs</span>{" "}
                    写入
                  </p>
                </div>
              </div>
              <Link
                href="/logs"
                className="inline-flex shrink-0 items-center gap-1 text-xs text-muted transition-colors hover:text-ink"
              >
                查看全部
                <ArrowUpRight className="size-3.5" />
              </Link>
            </div>

            {data.recent_logs.length === 0 ? (
              <EmptyState
                compact
                icon={ScrollText}
                title="还没有任务日志"
                description="把接入示例里的 curl 命令贴到脚本末尾，执行结果就会出现在这里。"
                action={
                  <Link href="/logs" className="btn btn-secondary btn-sm">
                    <ScrollText className="size-3.5" />
                    查看接入示例
                  </Link>
                }
              />
            ) : (
              <div>
                {data.recent_logs.map((log, index) => {
                  const meta = JOB_STATUS_META[log.status];
                  return (
                    <Link
                      key={log.id}
                      href="/logs"
                      className={`group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-white/[0.028] sm:grid sm:grid-cols-[minmax(0,1.05fr)_minmax(0,1.5fr)_90px_118px] sm:gap-4 sm:px-5 ${
                        index > 0 ? "border-t border-white/[0.055]" : ""
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span
                          className={`flex size-8 shrink-0 items-center justify-center rounded-lg border ${meta.iconBox}`}
                        >
                          <JobStatusIcon status={log.status} className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-mono text-[12.5px] font-medium text-ink transition-colors group-hover:text-white">
                            {log.job_name}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-faint sm:hidden">
                            <span>{meta.label}</span>
                            <span className="text-white/15">·</span>
                            <span>{formatDuration(log.duration_ms)}</span>
                          </div>
                        </div>
                      </div>

                      <p className="hidden min-w-0 truncate font-mono text-[11.5px] text-muted sm:block">
                        {firstLine(log.output_summary)}
                      </p>

                      <div className="hidden text-right sm:block">
                        <span className="font-mono text-[11.5px] text-[#c3c9d3] tabular-nums">
                          {formatDuration(log.duration_ms)}
                        </span>
                      </div>

                      <div className="shrink-0 text-right">
                        <div
                          className="font-mono text-[11px] text-muted"
                          title={formatDateTime(log.created_at)}
                        >
                          {formatRelativeTime(log.created_at, now)}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-faint">
                          {formatClock(log.created_at)}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
