"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Copy,
  RefreshCw,
  Search,
  ScrollText,
  Terminal,
  TriangleAlert,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { WebhookModal } from "@/components/logs/webhook-modal";
import { EmptyState } from "@/components/ui/empty-state";
import {
  JOB_STATUS_META,
  JobStatusIcon,
  LiveBadge,
} from "@/components/ui/status";
import { useToast } from "@/components/ui/toast";
import { useNow, usePoll } from "@/hooks/use-polling";
import { apiFetch, copyToClipboard, getErrorMessage } from "@/lib/client";
import {
  formatClock,
  formatDateTime,
  formatDuration,
  formatRelativeTime,
} from "@/lib/format";
import type { JobLog, JobStatus } from "@/types";

type FilterValue = "all" | JobStatus;

const FILTERS: Array<{ value: FilterValue; label: string; dotClass: string }> = [
  { value: "all", label: "全部", dotClass: "bg-accent" },
  { value: "success", label: "成功", dotClass: "bg-ok" },
  { value: "failed", label: "失败", dotClass: "bg-bad" },
  { value: "running", label: "运行中", dotClass: "bg-warn" },
];

interface LogsResponse {
  logs: JobLog[];
  count: number;
  server_time: string;
}

function previewLine(text: string): string {
  const line = text
    .split(/\r?\n/)
    .map((item) => item.trim())
    .find(Boolean);
  return line || "（无输出内容）";
}

function LogsSkeleton() {
  return (
    <div className="panel overflow-hidden" aria-busy="true">
      <div className="flex flex-col gap-3 border-b border-white/[0.06] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex gap-2">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="skeleton h-8 w-20 rounded-lg" />
          ))}
        </div>
        <div className="skeleton h-9 w-full rounded-lg lg:w-[290px]" />
      </div>
      {[0, 1, 2, 3, 4].map((item) => (
        <div
          key={item}
          className={`flex items-center gap-4 px-5 py-4 ${item > 0 ? "border-t border-white/[0.055]" : ""}`}
        >
          <div className="skeleton size-9 shrink-0 rounded-[10px]" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-3.5 w-44" />
            <div className="skeleton h-3 w-72 max-w-full" />
          </div>
          <div className="skeleton hidden h-3.5 w-14 sm:block" />
          <div className="skeleton hidden h-3.5 w-20 md:block" />
        </div>
      ))}
    </div>
  );
}

export function LogsClient() {
  const { toast } = useToast();
  const now = useNow(15_000);

  const [logs, setLogs] = useState<JobLog[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<FilterValue>("all");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [webhookOpen, setWebhookOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const maxIdRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const load = useCallback(
    async (mode: "initial" | "refresh" | "poll") => {
      if (mode === "initial") {
        setLogs(null);
        setError(null);
        setSyncedAt(null);
        maxIdRef.current = null;
        setExpanded(new Set());
      }
      if (mode === "refresh") setRefreshing(true);

      try {
        const data = await apiFetch<LogsResponse>("/api/logs?limit=500");
        const maxId = data.logs.reduce((max, item) => Math.max(max, item.id), 0);
        const previousMax = maxIdRef.current;

        if (previousMax !== null && maxId > previousMax) {
          const fresh = data.logs.filter((item) => item.id > previousMax);
          if (fresh.length > 0) {
            const newest = fresh[0];
            toast({
              variant: "info",
              title: `收到 ${fresh.length} 条新日志`,
              description: `${newest.job_name} · ${JOB_STATUS_META[newest.status].label} · ${formatClock(newest.created_at)}`,
            });
          }
        }

        maxIdRef.current = maxId;
        setLogs(data.logs);
        setSyncedAt(data.server_time);
        setError(null);
      } catch (err) {
        if (mode === "initial") {
          setError(getErrorMessage(err));
        } else if (mode === "refresh") {
          toast({ variant: "error", title: "刷新日志失败", description: getErrorMessage(err) });
        }
      } finally {
        if (mode === "refresh") setRefreshing(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    void load("initial");
  }, [load]);

  usePoll(
    useCallback(() => load("poll"), [load]),
    5_000,
    logs !== null,
  );

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const counts = useMemo(() => {
    const list = logs ?? [];
    return {
      all: list.length,
      success: list.filter((item) => item.status === "success").length,
      failed: list.filter((item) => item.status === "failed").length,
      running: list.filter((item) => item.status === "running").length,
    };
  }, [logs]);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return (logs ?? []).filter((log) => {
      if (statusFilter !== "all" && log.status !== statusFilter) return false;
      if (!keyword) return true;
      return (
        log.job_name.toLowerCase().includes(keyword) ||
        log.output_summary.toLowerCase().includes(keyword)
      );
    });
  }, [logs, query, statusFilter]);

  const hasActiveFilter = statusFilter !== "all" || query.trim().length > 0;

  const clearFilters = () => {
    setStatusFilter("all");
    setQuery("");
  };

  const toggleExpanded = (id: number) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopyOutput = async (log: JobLog) => {
    const ok = await copyToClipboard(log.output_summary);
    if (!ok) {
      toast({
        variant: "error",
        title: "复制失败",
        description: "浏览器拒绝了剪贴板访问，请手动选中输出内容复制。",
      });
      return;
    }
    setCopiedId(log.id);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedId(null), 1800);
  };

  const filterLabel =
    statusFilter === "all" ? "" : JOB_STATUS_META[statusFilter as JobStatus].label;

  return (
    <div>
      <PageHeader
        section="logs"
        title="任务日志"
        description="脚本与定时任务的执行流水。把接入示例贴到脚本末尾，每次运行都会通过本机 Webhook 写入。"
        actions={
          <>
            <span className="hidden lg:inline-flex">
              <LiveBadge label="Stream · 5s poll" />
            </span>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void load("refresh")}
              disabled={refreshing || logs === null}
            >
              <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} strokeWidth={2.2} />
              <span className="hidden sm:inline">{refreshing ? "刷新中…" : "刷新"}</span>
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setWebhookOpen(true)}>
              <Terminal className="size-4" strokeWidth={2.2} />
              接入示例
            </button>
          </>
        }
      />

      <div
        className="rise mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-white/[0.06] bg-white/[0.018] px-4 py-3"
        style={{ animationDelay: "60ms" }}
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="inline-flex items-center gap-2 font-mono text-[10px] tracking-[0.12em] text-ok uppercase">
            <span className="led led-ok led-xs" aria-hidden="true" />
            Webhook listening
          </span>
          <span className="hidden h-3.5 w-px bg-white/10 sm:block" aria-hidden="true" />
          <span className="font-mono text-[11px] text-muted">
            <span className="font-medium text-accent">POST</span> /api/logs
            <span className="text-faint"> · 免鉴权 · 仅本机回环</span>
          </span>
        </div>
        <span className="font-mono text-[10px] tracking-[0.08em] text-faint uppercase">
          {logs ? `Stream · ${counts.all} entries` : "Connecting…"}
        </span>
      </div>

      {logs === null && !error ? <LogsSkeleton /> : null}

      {logs === null && error ? (
        <div className="panel flex flex-col items-center px-6 py-14 text-center">
          <span className="mb-4 flex size-12 items-center justify-center rounded-2xl border border-bad/25 bg-bad/10 text-bad">
            <TriangleAlert className="size-5" strokeWidth={1.9} />
          </span>
          <p className="text-sm font-medium text-ink">日志流加载失败</p>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted">{error}</p>
          <button type="button" className="btn btn-secondary mt-5" onClick={() => void load("initial")}>
            <RefreshCw className="size-3.5" />
            重新加载
          </button>
        </div>
      ) : null}

      {logs !== null ? (
        <section className="panel rise overflow-hidden" style={{ animationDelay: "100ms" }}>
          <div className="flex flex-col gap-3 border-b border-white/[0.06] px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
            <div
              className="flex flex-wrap items-center gap-1"
              role="group"
              aria-label="按状态筛选日志"
            >
              {FILTERS.map((filter) => {
                const active = statusFilter === filter.value;
                const count = counts[filter.value];
                return (
                  <button
                    key={filter.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStatusFilter(filter.value)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-xs transition-colors sm:px-2.5 ${
                      active
                        ? "border-white/[0.12] bg-white/[0.075] font-medium text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
                        : "border-transparent text-muted hover:bg-white/[0.04] hover:text-ink"
                    }`}
                  >
                    <span className={`size-1.5 rounded-full ${filter.dotClass}`} aria-hidden="true" />
                    {filter.label}
                    <span
                      className={`ml-0.5 rounded-md px-1 py-0.5 font-mono text-[10px] leading-4 tabular-nums sm:px-1.5 ${
                        active ? "bg-white/[0.09] text-ink" : "bg-white/[0.045] text-faint"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-[300px]">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-faint"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索任务名或输出内容…"
                aria-label="搜索任务名称或输出内容"
                className="input h-9 pr-9 pl-9 text-xs"
                spellCheck={false}
                autoComplete="off"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="清除搜索关键词"
                  className="absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-faint transition-colors hover:bg-white/[0.06] hover:text-ink"
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </div>
          </div>

          {logs.length === 0 ? (
            <EmptyState
              icon={ScrollText}
              title="还没有任务日志"
              description="把「接入示例」里的代码贴到脚本末尾，下一次执行时状态、耗时和输出就会实时出现在这条日志流里。"
              action={
                <button type="button" className="btn btn-primary" onClick={() => setWebhookOpen(true)}>
                  <Terminal className="size-4" />
                  查看接入示例
                </button>
              }
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Search}
              title="没有匹配的日志"
              description={`没有找到${filterLabel ? `状态为「${filterLabel}」` : ""}${filterLabel && query.trim() ? "且" : ""}${
                query.trim() ? `包含「${query.trim()}」` : ""
              }的日志记录。换个关键词，或清除筛选条件再试试。`}
              action={
                <button type="button" className="btn btn-secondary" onClick={clearFilters}>
                  <X className="size-3.5" />
                  清除筛选条件
                </button>
              }
            />
          ) : (
            <div>
              {filtered.map((log, index) => {
                const meta = JOB_STATUS_META[log.status];
                const open = expanded.has(log.id);
                return (
                  <article
                    key={log.id}
                    className={`relative ${
                      index > 0 ? "border-t border-white/[0.055]" : ""
                    } ${open ? "bg-white/[0.022]" : ""}`}
                  >
                    {open ? (
                      <span
                        className={`absolute top-0 left-0 h-full w-[2px] ${meta.rowAccent}`}
                        aria-hidden="true"
                      />
                    ) : null}

                    <button
                      type="button"
                      onClick={() => toggleExpanded(log.id)}
                      aria-expanded={open}
                      aria-controls={`log-output-${log.id}`}
                      className="group flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.025] sm:items-center sm:gap-4 sm:px-5"
                    >
                      <span
                        className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-[10px] border sm:mt-0 ${meta.iconBox}`}
                      >
                        <JobStatusIcon status={log.status} className="size-[17px]" />
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="min-w-0 truncate font-mono text-[12.5px] font-medium text-ink transition-colors group-hover:text-white sm:text-[13px]">
                            {log.job_name}
                          </span>
                          <span
                            className={`inline-flex shrink-0 items-center rounded-full border px-1.5 py-px text-[10px] leading-4 font-medium ${meta.badge}`}
                          >
                            {meta.label}
                          </span>
                          <span className="font-mono text-[10.5px] text-faint sm:hidden">
                            · {formatDuration(log.duration_ms)}
                          </span>
                          <span className="font-mono text-[10.5px] text-faint md:hidden">
                            · {formatRelativeTime(log.created_at, now)}
                          </span>
                        </span>
                        <span className="mt-1.5 block truncate font-mono text-[11.5px] leading-[1.55] text-muted">
                          {previewLine(log.output_summary)}
                        </span>
                      </span>

                      <span className="hidden w-[68px] shrink-0 text-right font-mono text-[11.5px] text-[#c3c9d3] tabular-nums sm:block">
                        {formatDuration(log.duration_ms)}
                      </span>

                      <span
                        className="hidden w-[116px] shrink-0 text-right md:block"
                        title={formatDateTime(log.created_at)}
                      >
                        <span className="block font-mono text-[11px] text-muted">
                          {formatRelativeTime(log.created_at, now)}
                        </span>
                        <span className="mt-0.5 block font-mono text-[10px] text-faint">
                          {formatClock(log.created_at)}
                        </span>
                      </span>

                      <span className="flex size-7 shrink-0 items-center justify-center self-center rounded-lg text-faint transition-colors group-hover:bg-white/[0.05] group-hover:text-ink">
                        <ChevronDown
                          className={`size-4 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
                          aria-hidden="true"
                        />
                      </span>
                    </button>

                    {open ? (
                      <div
                        id={`log-output-${log.id}`}
                        className="overlay-in px-4 pb-4 sm:pr-5 sm:pl-[72px]"
                      >
                        <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#07090c]">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.055] bg-white/[0.018] px-3.5 py-2">
                            <span className="flex items-center gap-1.5 font-mono text-[9.5px] tracking-[0.14em] text-faint uppercase">
                              <Terminal className="size-3" aria-hidden="true" />
                              Output
                              <span className="text-white/15">/</span>
                              完整输出
                            </span>
                            <div className="flex items-center gap-3">
                              <span className="hidden font-mono text-[10px] text-faint sm:inline">
                                {formatDateTime(log.created_at)}
                              </span>
                              <button
                                type="button"
                                className="btn btn-secondary btn-xs"
                                onClick={() => void handleCopyOutput(log)}
                              >
                                {copiedId === log.id ? (
                                  <>
                                    <Check className="size-3 text-ok" />
                                    已复制
                                  </>
                                ) : (
                                  <>
                                    <Copy className="size-3" />
                                    复制输出
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                          <pre className="max-h-[340px] overflow-auto p-4 font-mono text-[11.5px] leading-[1.75] break-words whitespace-pre-wrap text-[#d2d8e2]">
                            {log.output_summary || "（该任务没有提供 output_summary）"}
                          </pre>
                        </div>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-white/[0.06] bg-black/15 px-4 py-3 text-[11px] text-faint sm:px-5">
            <span>
              显示 <span className="font-mono text-muted tabular-nums">{filtered.length}</span> /{" "}
              <span className="font-mono text-muted tabular-nums">{counts.all}</span> 条 · 仅展示最近 500 条
              {hasActiveFilter ? "（已应用筛选）" : ""}
            </span>
            <div className="flex items-center gap-3">
              {expanded.size > 0 ? (
                <button
                  type="button"
                  onClick={() => setExpanded(new Set())}
                  className="text-muted underline decoration-white/20 underline-offset-2 transition-colors hover:text-ink"
                >
                  收起全部 ({expanded.size})
                </button>
              ) : null}
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.06em]">
                <span className="led led-ok led-xs" aria-hidden="true" />
                自动同步 · 最后 {formatClock(syncedAt)}
              </span>
            </div>
          </div>
        </section>
      ) : null}

      <WebhookModal open={webhookOpen} onClose={() => setWebhookOpen(false)} />
    </div>
  );
}
