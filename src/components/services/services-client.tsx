"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  Clock,
  ExternalLink,
  Gauge,
  Globe,
  Info,
  LoaderCircle,
  Pencil,
  Plus,
  Radar,
  RefreshCw,
  Server,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { LiveBadge, StatusLed, SERVICE_STATUS_META } from "@/components/ui/status";
import { useToast } from "@/components/ui/toast";
import { PageHeader } from "@/components/layout/page-header";
import { useNow, usePoll } from "@/hooks/use-polling";
import { apiFetch, getErrorMessage } from "@/lib/client";
import {
  formatDate,
  formatDateTime,
  formatLatency,
  formatRelativeTime,
} from "@/lib/format";
import type {
  CheckAllResult,
  CheckResult,
  ProbeMethod,
  Service,
  ServiceStatus,
} from "@/types";

const STATUS_PRIORITY: Record<ServiceStatus, number> = { down: 0, unknown: 1, up: 2 };

function sortServices(list: Service[]): Service[] {
  return [...list].sort(
    (a, b) => STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status] || a.id - b.id,
  );
}

function latencyTone(service: Service): string {
  if (service.latency_ms === null) return "text-faint";
  if (service.status === "down") return "text-bad";
  if (service.status !== "up") return "text-faint";
  if (service.latency_ms < 400) return "text-ok";
  if (service.latency_ms <= 1200) return "text-warn";
  return "text-bad";
}

function statusTile(status: ServiceStatus): string {
  if (status === "up") return "border-ok/20 bg-ok/[0.07]";
  if (status === "down") return "border-bad/25 bg-bad/[0.08]";
  return "border-warn/20 bg-warn/[0.07]";
}

interface FormState {
  name: string;
  url: string;
  method: ProbeMethod;
}

const EMPTY_FORM: FormState = { name: "", url: "", method: "GET" };

function validateForm(form: FormState): string | null {
  if (!form.name.trim()) return "请填写服务名称";
  if (form.name.trim().length > 80) return "服务名称不能超过 80 个字符";
  const rawUrl = form.url.trim();
  if (!rawUrl) return "请填写服务 URL";
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "仅支持 http:// 或 https:// 地址";
    }
  } catch {
    return "URL 格式无效，请填写完整地址，例如 http://localhost:8080/health";
  }
  return null;
}

function ServicesSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3" aria-busy="true">
      {[0, 1, 2].map((item) => (
        <div key={item} className="panel p-5">
          <div className="flex items-center gap-3">
            <div className="skeleton size-10 rounded-xl" />
            <div className="flex-1 space-y-2">
              <div className="skeleton h-4 w-32" />
              <div className="skeleton h-3 w-20" />
            </div>
            <div className="skeleton h-7 w-16" />
          </div>
          <div className="skeleton mt-5 h-10 w-full rounded-lg" />
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="skeleton h-[74px] rounded-xl" />
            <div className="skeleton h-[74px] rounded-xl" />
          </div>
          <div className="mt-4 flex items-center justify-between">
            <div className="skeleton h-3 w-28" />
            <div className="skeleton h-8 w-24 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ServicesClient() {
  const { toast } = useToast();
  const now = useNow(15_000);

  const [services, setServices] = useState<Service[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkingAll, setCheckingAll] = useState(false);
  const [checkingIds, setCheckingIds] = useState<Set<number>>(new Set());

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Service | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setServices(null);
      setError(null);
    }
    try {
      const data = await apiFetch<{ services: Service[] }>("/api/services");
      setServices(sortServices(data.services));
      setError(null);
    } catch (err) {
      if (!silent) setError(getErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  usePoll(
    useCallback(async () => {
      try {
        const data = await apiFetch<{ services: Service[] }>("/api/services");
        setServices(sortServices(data.services));
        setError(null);
      } catch {
        // 轮询失败保持现状
      }
    }, []),
    20_000,
  );

  const stats = useMemo(() => {
    const list = services ?? [];
    return {
      total: list.length,
      up: list.filter((item) => item.status === "up").length,
      down: list.filter((item) => item.status === "down").length,
      unknown: list.filter((item) => item.status === "unknown").length,
      lastCheckedAt: list.reduce<string | null>((latest, item) => {
        if (!item.last_checked_at) return latest;
        if (!latest) return item.last_checked_at;
        return new Date(item.last_checked_at).getTime() > new Date(latest).getTime()
          ? item.last_checked_at
          : latest;
      }, null),
    };
  }, [services]);

  const replaceService = useCallback((updated: Service) => {
    setServices((prev) => {
      if (!prev) return prev;
      const exists = prev.some((item) => item.id === updated.id);
      const next = exists
        ? prev.map((item) => (item.id === updated.id ? updated : item))
        : [...prev, updated];
      return sortServices(next);
    });
  }, []);

  const markChecking = useCallback((id: number, active: boolean) => {
    setCheckingIds((prev) => {
      const next = new Set(prev);
      if (active) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const checkAndApply = useCallback(
    async (service: Service, mode: "manual" | "initial" | "after-edit" = "manual") => {
      markChecking(service.id, true);
      try {
        const result = await apiFetch<CheckResult>(`/api/services/${service.id}/check`, {
          method: "POST",
        });
        const updated = result.service;
        replaceService(updated);
        const up = updated.status === "up";
        const prefix =
          mode === "initial" ? "首次检测" : mode === "after-edit" ? "重新检测" : "测速完成";
        toast({
          variant: up ? "success" : "error",
          title: `${service.name} · ${SERVICE_STATUS_META[updated.status].label}`,
          description: up
            ? `${prefix}通过，响应延迟 ${formatLatency(updated.latency_ms)}`
            : `${prefix}未通过：非 2xx/3xx、网络错误或 5 秒超时`,
        });
      } catch (err) {
        toast({
          variant: "error",
          title: `测速失败：${service.name}`,
          description: getErrorMessage(err),
        });
      } finally {
        markChecking(service.id, false);
      }
    },
    [markChecking, replaceService, toast],
  );

  const handleCheckAll = async () => {
    if (checkingAll) return;
    setCheckingAll(true);
    try {
      const result = await apiFetch<CheckAllResult>("/api/services/check-all", {
        method: "POST",
      });
      setServices((prev) => {
        if (!prev) return result.results;
        const map = new Map(result.results.map((item) => [item.id, item]));
        return sortServices(prev.map((item) => map.get(item.id) ?? item));
      });
      const { up, down, unknown, total } = result.summary;
      toast({
        variant: down > 0 ? "info" : "success",
        title: down > 0 ? `检测完成：${down} 个服务离线` : "全部服务运行正常",
        description: `共 ${total} 个 · ${up} 在线 · ${down} 离线 · ${unknown} 待检测`,
      });
    } catch (err) {
      toast({ variant: "error", title: "批量检测失败", description: getErrorMessage(err) });
    } finally {
      setCheckingAll(false);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (service: Service) => {
    setEditing(service);
    setForm({ name: service.name, url: service.url, method: service.method });
    setFormError(null);
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
    setFormError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validation = validateForm(form);
    if (validation) {
      setFormError(validation);
      return;
    }

    setSaving(true);
    setFormError(null);
    const payload = {
      name: form.name.trim(),
      url: form.url.trim(),
      method: form.method,
    };

    try {
      if (editing) {
        const { service } = await apiFetch<{ service: Service }>(
          `/api/services/${editing.id}`,
          { method: "PATCH", body: JSON.stringify(payload) },
        );
        replaceService(service);
        setFormOpen(false);
        toast({
          variant: "success",
          title: "服务配置已保存",
          description: "正在按新配置重新检测…",
        });
        void checkAndApply(service, "after-edit");
      } else {
        const { service } = await apiFetch<{ service: Service }>("/api/services", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setServices((prev) => sortServices([...(prev ?? []), service]));
        setFormOpen(false);
        toast({
          variant: "success",
          title: `已添加「${service.name}」`,
          description: "正在执行首次真实检测…",
        });
        void checkAndApply(service, "initial");
      }
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    const target = deleteTarget;
    setDeleting(true);
    try {
      await apiFetch<{ ok: boolean }>(`/api/services/${target.id}`, { method: "DELETE" });
      setServices((prev) => (prev ? prev.filter((item) => item.id !== target.id) : prev));
      setDeleteTarget(null);
      toast({
        variant: "success",
        title: "监控服务已删除",
        description: `${target.name} 不再参与定时探测`,
      });
    } catch (err) {
      toast({ variant: "error", title: "删除失败", description: getErrorMessage(err) });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <PageHeader
        section="services"
        title="服务探活"
        description="真实发起 HTTP 请求，掌握本地与远程端点的可用性与延迟；2xx / 3xx 判为在线，5 秒超时自动离线。"
        actions={
          <>
            <span className="hidden xl:inline-flex">
              <LiveBadge label="Auto probe · 60s" />
            </span>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void handleCheckAll()}
              disabled={checkingAll || services === null}
            >
              <RefreshCw className={`size-3.5 ${checkingAll ? "animate-spin" : ""}`} strokeWidth={2.2} />
              {checkingAll ? "正在检测全部…" : "立即全部检测"}
            </button>
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              <Plus className="size-4" strokeWidth={2.4} />
              添加服务
            </button>
          </>
        }
      />

      {services === null && !error ? (
        <>
          <div className="mb-4 h-[46px] rounded-xl border border-white/[0.06] bg-white/[0.018]" />
          <ServicesSkeleton />
        </>
      ) : null}

      {services === null && error ? (
        <div className="panel flex flex-col items-center px-6 py-14 text-center">
          <span className="mb-4 flex size-12 items-center justify-center rounded-2xl border border-bad/25 bg-bad/10 text-bad">
            <TriangleAlert className="size-5" strokeWidth={1.9} />
          </span>
          <p className="text-sm font-medium text-ink">服务列表加载失败</p>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted">{error}</p>
          <button type="button" className="btn btn-secondary mt-5" onClick={() => void load()}>
            <RefreshCw className="size-3.5" />
            重新加载
          </button>
        </div>
      ) : null}

      {services !== null ? (
        <>
          <div
            className="rise mb-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5 rounded-xl border border-white/[0.06] bg-white/[0.018] px-4 py-3"
            style={{ animationDelay: "60ms" }}
          >
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
              <span className="inline-flex items-center gap-2 text-muted">
                <span className="led led-ok led-xs" aria-hidden="true" />
                在线
                <b className="font-mono font-medium text-ok tabular-nums">{stats.up}</b>
              </span>
              <span className="inline-flex items-center gap-2 text-muted">
                <span className="led led-bad led-xs" aria-hidden="true" />
                离线
                <b className="font-mono font-medium text-bad tabular-nums">{stats.down}</b>
              </span>
              <span className="inline-flex items-center gap-2 text-muted">
                <span className="led led-warn led-xs" aria-hidden="true" />
                待检测
                <b className="font-mono font-medium text-warn tabular-nums">{stats.unknown}</b>
              </span>
              <span className="hidden h-3.5 w-px bg-white/10 sm:block" aria-hidden="true" />
              <span className="inline-flex items-center gap-1.5 text-faint">
                <Clock className="size-3.5" />
                最近探活
                <span className="font-mono text-muted">
                  {stats.lastCheckedAt ? formatRelativeTime(stats.lastCheckedAt, now) : "尚无记录"}
                </span>
              </span>
            </div>
            <span className="font-mono text-[10px] tracking-[0.08em] text-faint uppercase">
              Rule · HTTP 2xx/3xx = UP · timeout 5s
            </span>
          </div>

          {services.length === 0 ? (
            <div className="panel rise">
              <EmptyState
                icon={Radar}
                title="还没有被监控的服务"
                description="添加第一个 HTTP 端点，Dev Cockpit 会立即真实探测一次，之后每 60 秒自动巡检。"
                action={
                  <button type="button" className="btn btn-primary" onClick={openCreate}>
                    <Plus className="size-4" />
                    添加第一个服务
                  </button>
                }
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              {services.map((service, index) => {
                const meta = SERVICE_STATUS_META[service.status];
                const checking = checkingIds.has(service.id);
                return (
                  <article
                    key={service.id}
                    className={`panel panel-interactive rise group relative overflow-hidden p-5 ${
                      service.status === "down" ? "border-bad/20" : ""
                    }`}
                    style={{ animationDelay: `${80 + Math.min(index, 8) * 55}ms` }}
                  >
                    <span
                      className={`pointer-events-none absolute inset-x-8 top-0 h-px ${
                        service.status === "down"
                          ? "bg-gradient-to-r from-transparent via-bad/80 to-transparent"
                          : service.status === "up"
                            ? "bg-gradient-to-r from-transparent via-ok/45 to-transparent"
                            : "bg-gradient-to-r from-transparent via-warn/55 to-transparent"
                      }`}
                      aria-hidden="true"
                    />

                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex size-10 shrink-0 items-center justify-center rounded-xl border ${statusTile(service.status)}`}
                        >
                          <StatusLed status={service.status} />
                        </span>
                        <div className="min-w-0">
                          <h3 className="truncate text-[14px] font-semibold tracking-[-0.012em] text-ink">
                            {service.name}
                          </h3>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[9.5px] leading-4 font-medium tracking-[0.08em] uppercase ${meta.badge}`}
                            >
                              <span>{meta.en}</span>
                              <span className="opacity-60">·</span>
                              <span className="tracking-normal">{meta.label}</span>
                            </span>
                            <span className="rounded-[5px] border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[9.5px] leading-4 text-muted">
                              {service.method}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-0.5 opacity-80 transition-opacity group-hover:opacity-100">
                        <button
                          type="button"
                          className="icon-btn icon-btn-sm"
                          onClick={() => openEdit(service)}
                          aria-label={`编辑 ${service.name}`}
                          title="编辑服务"
                        >
                          <Pencil className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn-sm icon-btn-danger"
                          onClick={() => setDeleteTarget(service)}
                          aria-label={`删除 ${service.name}`}
                          title="删除服务"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>

                    <a
                      href={service.url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-4 flex items-center gap-2.5 rounded-lg border border-white/[0.055] bg-black/25 px-3 py-2.5 font-mono text-[11.5px] text-[#aab2bf] transition-colors hover:border-white/[0.14] hover:bg-black/40 hover:text-ink"
                      title={`在新标签页打开 ${service.url}`}
                    >
                      <Globe className="size-3.5 shrink-0 text-faint" />
                      <span className="min-w-0 flex-1 truncate">{service.url}</span>
                      <ExternalLink className="size-3 shrink-0 text-faint" />
                    </a>

                    <div className="mt-3.5 grid grid-cols-2 gap-3">
                      <div className="panel-inset px-3 py-2.5">
                        <div className="font-mono text-[9.5px] tracking-[0.14em] text-faint uppercase">
                          Latency
                        </div>
                        {checking ? (
                          <div className="mt-2 flex items-center gap-2 text-sm text-muted">
                            <LoaderCircle className="size-3.5 animate-spin text-accent" />
                            <span className="text-xs">检测中…</span>
                          </div>
                        ) : (
                          <div
                            className={`mt-1.5 font-mono text-[21px] leading-none font-medium tracking-[-0.025em] tabular-nums ${latencyTone(service)}`}
                          >
                            {formatLatency(service.latency_ms)}
                          </div>
                        )}
                        <div className="mt-1.5 font-mono text-[10px] text-faint">
                          {checking
                            ? "真实请求进行中"
                            : service.status === "down"
                              ? service.latency_ms !== null
                                ? "已响应，但状态码异常"
                                : "无响应 · 超时或网络错误"
                              : service.status === "unknown"
                                ? "等待首次探测"
                                : service.latency_ms !== null && service.latency_ms < 400
                                  ? "响应迅捷"
                                  : service.latency_ms !== null && service.latency_ms <= 1200
                                    ? "响应正常"
                                    : "响应偏慢"}
                        </div>
                      </div>

                      <div className="panel-inset px-3 py-2.5">
                        <div className="font-mono text-[9.5px] tracking-[0.14em] text-faint uppercase">
                          Last checked
                        </div>
                        <div
                          className="mt-1.5 text-[13px] leading-[21px] font-medium text-[#d7dce3]"
                          title={formatDateTime(service.last_checked_at)}
                        >
                          {formatRelativeTime(service.last_checked_at, now)}
                        </div>
                        <div className="mt-1.5 font-mono text-[10px] text-faint">
                          {service.last_checked_at ? formatDateTime(service.last_checked_at) : "—"}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3.5">
                      <div className="flex min-w-0 items-center gap-1.5 font-mono text-[10px] text-faint">
                        <span>#{String(service.id).padStart(2, "0")}</span>
                        <span className="text-white/15">/</span>
                        <span className="truncate">添加于 {formatDate(service.created_at)}</span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm shrink-0"
                        onClick={() => void checkAndApply(service)}
                        disabled={checking}
                      >
                        {checking ? (
                          <LoaderCircle className="size-3.5 animate-spin" />
                        ) : (
                          <Gauge className="size-3.5" />
                        )}
                        {checking ? "测速中…" : service.status === "down" ? "重新测速" : "立即测速"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[10px] text-faint">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-ok" /> &lt; 400 ms 迅捷
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-warn" /> 400–1200 ms 正常
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-bad" /> &gt; 1200 ms 偏慢
            </span>
            <span className="ml-auto hidden sm:inline">每 60 秒由 node-cron 自动探测，页面每 20 秒同步</span>
          </div>
        </>
      ) : null}

      {/* 新增 / 编辑服务 */}
      <Modal
        open={formOpen}
        onClose={closeForm}
        dismissible={!saving}
        size="md"
        icon={editing ? <Pencil className="size-4" /> : <Server className="size-4" />}
        title={editing ? "编辑监控服务" : "添加监控服务"}
        description={
          editing
            ? "更新名称、URL 或请求方法，保存后会立即按新配置重新探测一次。"
            : "填写一个 HTTP 端点，保存后会立刻真实探测一次，并纳入每 60 秒的自动巡检。"
        }
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={closeForm} disabled={saving}>
              取消
            </button>
            <button type="submit" form="service-form" className="btn btn-primary" disabled={saving}>
              {saving ? (
                <>
                  <LoaderCircle className="size-3.5 animate-spin" />
                  保存中…
                </>
              ) : editing ? (
                "保存并重新检测"
              ) : (
                "添加并立即检测"
              )}
            </button>
          </>
        }
      >
        <form id="service-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="service-name" className="label">
              服务名称
            </label>
            <input
              id="service-name"
              data-autofocus
              className="input"
              type="text"
              value={form.name}
              onChange={(event) => {
                setForm((prev) => ({ ...prev, name: event.target.value }));
                if (formError) setFormError(null);
              }}
              placeholder="例如：Local API Gateway"
              maxLength={80}
              autoComplete="off"
              disabled={saving}
            />
          </div>

          <div>
            <label htmlFor="service-url" className="label">
              服务 URL
            </label>
            <input
              id="service-url"
              className="input input-mono"
              type="url"
              value={form.url}
              onChange={(event) => {
                setForm((prev) => ({ ...prev, url: event.target.value }));
                if (formError) setFormError(null);
              }}
              placeholder="http://localhost:8080/health"
              maxLength={2048}
              autoComplete="off"
              spellCheck={false}
              disabled={saving}
            />
            <p className="mt-1.5 text-[11px] leading-relaxed text-faint">
              支持本机或远程的 http / https 地址，探活请求由服务端真实发出。
            </p>
          </div>

          <div>
            <span className="label">请求方法</span>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="请求方法">
              {(["GET", "HEAD"] as const).map((method) => {
                const active = form.method === method;
                return (
                  <button
                    key={method}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setForm((prev) => ({ ...prev, method }))}
                    disabled={saving}
                    className={`flex h-10 items-center justify-center gap-2 rounded-[10px] border font-mono text-xs transition-colors ${
                      active
                        ? "border-accent/55 bg-accent/[0.12] text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                        : "border-white/[0.1] bg-black/20 text-muted hover:border-white/20 hover:text-ink"
                    }`}
                  >
                    <span
                      className={`size-4 rounded-full border-[5px] ${
                        active ? "border-accent bg-[#0d0f13]" : "border-white/15 bg-transparent"
                      }`}
                      aria-hidden="true"
                    />
                    {method}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3 text-[11.5px] leading-[1.65] text-muted">
            <Info className="mt-0.5 size-3.5 shrink-0 text-accent" />
            <span>
              <span className="font-medium text-[#c9d0da]">探测规则：</span>
              HTTP 2xx / 3xx 视为在线；4xx / 5xx、网络错误与 5 秒超时视为离线。任何 HTTP
              响应都会记录响应耗时，网络错误时延迟为空。
            </span>
          </div>

          {formError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-bad/25 bg-bad/[0.08] px-3.5 py-2.5 text-xs leading-relaxed text-[#ff9d9d]"
            >
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
              <span>{formError}</span>
            </div>
          ) : null}
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="删除这个监控服务？"
        description={
          <>
            将停止对{" "}
            <span className="font-mono text-ink">{deleteTarget?.name ?? "该服务"}</span>{" "}
            的定时探测，并永久移除它的状态记录。此操作不可撤销。
          </>
        }
        confirmLabel="确认删除"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
