"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  ChartColumn,
  CheckCircle2,
  Coins,
  Info,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { QuotaChart, type QuotaChartDatum } from "@/components/apis/quota-chart";
import { PageHeader } from "@/components/layout/page-header";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useNow, usePoll } from "@/hooks/use-polling";
import { apiFetch, getErrorMessage } from "@/lib/client";
import {
  budgetUsage,
  currencySymbol,
  formatCurrency,
  formatDateTime,
  formatRelativeTime,
  isLowBalance,
  providerStyle,
} from "@/lib/format";
import type { ApiAccount, Currency } from "@/types";

const MAX_MONEY = 1_000_000_000;
const PROVIDER_PRESETS = [
  "OpenAI",
  "Anthropic",
  "DeepSeek",
  "Google Gemini",
  "OpenRouter",
  "Moonshot",
  "xAI",
  "Mistral",
];

interface AccountFormState {
  provider: string;
  name: string;
  remaining_balance: string;
  monthly_budget: string;
  currency: Currency;
  alert_threshold: string;
}

const EMPTY_ACCOUNT_FORM: AccountFormState = {
  provider: "",
  name: "",
  remaining_balance: "0",
  monthly_budget: "100",
  currency: "USD",
  alert_threshold: "20",
};

/** 严格解析金额输入：非负、最多两位小数；格式不合法返回 null */
function parseMoneyInput(raw: string): number | null {
  const text = raw.trim();
  if (!/^(?:\d+\.?\d{0,2}|\.\d{1,2})$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

function accountToForm(account: ApiAccount): AccountFormState {
  return {
    provider: account.provider,
    name: account.name,
    remaining_balance: account.remaining_balance.toFixed(2),
    monthly_budget: account.monthly_budget.toFixed(2),
    currency: account.currency,
    alert_threshold: account.alert_threshold.toFixed(2),
  };
}

function validateAccountForm(form: AccountFormState): string | null {
  const provider = form.provider.trim();
  if (!provider) return "请填写供应商名称，例如 OpenAI、DeepSeek 或 Anthropic";
  if (provider.length > 60) return "供应商名称不能超过 60 个字符";

  const name = form.name.trim();
  if (!name) return "请填写账户名称，方便区分不同 Key 或环境";
  if (name.length > 80) return "账户名称不能超过 80 个字符";

  const remaining = parseMoneyInput(form.remaining_balance);
  if (remaining === null) return "剩余额度必须是不小于 0 的数字（最多两位小数）";
  if (remaining > MAX_MONEY) return "剩余额度数值过大";

  const budget = parseMoneyInput(form.monthly_budget);
  if (budget === null) return "本月预算必须是大于 0 的数字（最多两位小数）";
  if (budget <= 0) return "本月预算必须大于 0";

  const threshold = parseMoneyInput(form.alert_threshold);
  if (threshold === null) return "低余额预警线必须是不小于 0 的数字（最多两位小数）";
  if (threshold > MAX_MONEY) return "预警线数值过大";

  return null;
}

function activeAccountsSort(list: ApiAccount[]): ApiAccount[] {
  return [...list].sort((a, b) => {
    const lowDiff = Number(isLowBalance(b)) - Number(isLowBalance(a));
    return lowDiff !== 0 ? lowDiff : a.id - b.id;
  });
}

function ApisSkeleton() {
  return (
    <div aria-busy="true" aria-label="正在加载 API 台账">
      <div className="skeleton h-[64px] rounded-xl" />
      <div className="panel mt-4 p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="skeleton h-4 w-28" />
            <div className="skeleton h-3 w-72 max-w-full" />
          </div>
          <div className="hidden gap-4 sm:flex">
            <div className="skeleton h-3.5 w-16" />
            <div className="skeleton h-3.5 w-16" />
            <div className="skeleton h-3.5 w-16" />
          </div>
        </div>
        <div className="mt-8 flex h-[236px] items-end justify-around gap-8 px-6 sm:px-14">
          {[0, 1, 2].map((group) => (
            <div key={group} className="flex h-full flex-1 items-end justify-center gap-2.5">
              <div className="skeleton w-6 rounded-t-md" style={{ height: `${72 - group * 9}%` }} />
              <div className="skeleton w-6 rounded-t-md" style={{ height: `${54 - group * 8}%` }} />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="panel p-5">
            <div className="flex items-center gap-3">
              <div className="skeleton size-10 rounded-xl" />
              <div className="flex-1 space-y-2">
                <div className="skeleton h-4 w-24" />
                <div className="skeleton h-3 w-32" />
              </div>
              <div className="skeleton h-7 w-14" />
            </div>
            <div className="skeleton mt-6 h-8 w-36" />
            <div className="skeleton mt-5 h-2 w-full" />
            <div className="skeleton mt-4 h-9 w-full rounded-lg" />
            <div className="mt-4 flex items-center justify-between">
              <div className="skeleton h-3 w-28" />
              <div className="skeleton h-8 w-24 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ApisClient() {
  const { toast } = useToast();
  const now = useNow(15_000);

  const [accounts, setAccounts] = useState<ApiAccount[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ApiAccount | null>(null);
  const [form, setForm] = useState<AccountFormState>(EMPTY_ACCOUNT_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [quickTarget, setQuickTarget] = useState<ApiAccount | null>(null);
  const [quickValue, setQuickValue] = useState("");
  const [quickError, setQuickError] = useState<string | null>(null);
  const [quickSaving, setQuickSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ApiAccount | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(
    async (mode: "initial" | "refresh" | "poll") => {
      if (mode === "initial") {
        setAccounts(null);
        setError(null);
      }
      if (mode === "refresh") setRefreshing(true);
      try {
        const data = await apiFetch<{ accounts: ApiAccount[]; server_time: string }>("/api/apis");
        setAccounts(data.accounts);
        setError(null);
      } catch (err) {
        if (mode === "initial") {
          setError(getErrorMessage(err));
        } else if (mode === "refresh") {
          toast({ variant: "error", title: "刷新台账失败", description: getErrorMessage(err) });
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
    20_000,
    accounts !== null,
  );

  const sortedAccounts = useMemo(() => activeAccountsSort(accounts ?? []), [accounts]);

  const lowAccounts = useMemo(
    () =>
      [...(accounts ?? [])]
        .filter(isLowBalance)
        .sort(
          (a, b) =>
            a.remaining_balance / Math.max(a.alert_threshold, 0.01) -
            b.remaining_balance / Math.max(b.alert_threshold, 0.01),
        ),
    [accounts],
  );

  const latestUpdatedAt = useMemo(() => {
    return (accounts ?? []).reduce<string | null>((latest, account) => {
      if (!latest) return account.updated_at;
      return new Date(account.updated_at).getTime() > new Date(latest).getTime()
        ? account.updated_at
        : latest;
    }, null);
  }, [accounts]);

  const chartData = useMemo<QuotaChartDatum[]>(
    () =>
      [...(accounts ?? [])]
        .sort((a, b) => a.id - b.id)
        .map((account) => ({
          id: account.id,
          provider: account.provider,
          accountName: account.name,
          remaining: account.remaining_balance,
          budget: account.monthly_budget,
          currency: account.currency,
          low: isLowBalance(account),
        })),
    [accounts],
  );

  const replaceAccount = useCallback((updated: ApiAccount) => {
    setAccounts((prev) => {
      if (!prev) return [updated];
      const exists = prev.some((item) => item.id === updated.id);
      return exists ? prev.map((item) => (item.id === updated.id ? updated : item)) : [...prev, updated];
    });
  }, []);

  const updateForm = (patch: Partial<AccountFormState>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    if (formError) setFormError(null);
  };

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_ACCOUNT_FORM);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (account: ApiAccount) => {
    setEditing(account);
    setForm(accountToForm(account));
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
    const validation = validateAccountForm(form);
    if (validation) {
      setFormError(validation);
      return;
    }

    setSaving(true);
    setFormError(null);
    const payload = {
      provider: form.provider.trim(),
      name: form.name.trim(),
      remaining_balance: parseMoneyInput(form.remaining_balance),
      monthly_budget: parseMoneyInput(form.monthly_budget),
      currency: form.currency,
      alert_threshold: parseMoneyInput(form.alert_threshold),
    };

    try {
      if (editing) {
        const { account } = await apiFetch<{ account: ApiAccount }>(`/api/apis/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        replaceAccount(account);
        setFormOpen(false);
        toast({
          variant: "success",
          title: "账户已更新",
          description: `${account.provider} · ${account.name} 的新额度配置已生效`,
        });
      } else {
        const { account } = await apiFetch<{ account: ApiAccount }>("/api/apis", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        replaceAccount(account);
        setFormOpen(false);
        toast({
          variant: isLowBalance(account) ? "info" : "success",
          title: `已添加 ${account.provider}`,
          description: isLowBalance(account)
            ? `余额 ${formatCurrency(account.remaining_balance, account.currency)} 低于预警线，已标记为低余额`
            : `剩余额度 ${formatCurrency(account.remaining_balance, account.currency)}，额度健康`,
        });
      }
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openQuick = (account: ApiAccount) => {
    setQuickTarget(account);
    setQuickValue(account.remaining_balance.toFixed(2));
    setQuickError(null);
  };

  const closeQuick = () => {
    if (quickSaving) return;
    setQuickTarget(null);
    setQuickError(null);
  };

  const quickNumber = parseMoneyInput(quickValue);
  const quickUsage =
    quickTarget && quickNumber !== null && quickNumber <= MAX_MONEY
      ? budgetUsage({ remaining_balance: quickNumber, monthly_budget: quickTarget.monthly_budget })
      : null;
  const quickIsLow =
    quickTarget !== null &&
    quickNumber !== null &&
    quickNumber <= MAX_MONEY &&
    quickNumber < quickTarget.alert_threshold;

  const handleQuickSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!quickTarget) return;
    if (quickNumber === null) {
      setQuickError("请输入不小于 0 的金额（最多两位小数）");
      return;
    }
    if (quickNumber > MAX_MONEY) {
      setQuickError("金额数值过大");
      return;
    }

    setQuickSaving(true);
    setQuickError(null);
    try {
      const { account } = await apiFetch<{ account: ApiAccount }>(`/api/apis/${quickTarget.id}`, {
        method: "PATCH",
        body: JSON.stringify({ remaining_balance: quickNumber }),
      });
      replaceAccount(account);
      setQuickTarget(null);
      const low = isLowBalance(account);
      toast({
        variant: low ? "info" : "success",
        title: `余额已更新 · ${account.provider}`,
        description: low
          ? `剩余 ${formatCurrency(account.remaining_balance, account.currency)}，低于预警线 ${formatCurrency(account.alert_threshold, account.currency)}`
          : `剩余 ${formatCurrency(account.remaining_balance, account.currency)}，额度健康`,
      });
    } catch (err) {
      setQuickError(getErrorMessage(err));
    } finally {
      setQuickSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    const target = deleteTarget;
    setDeleting(true);
    try {
      await apiFetch<{ ok: boolean }>(`/api/apis/${target.id}`, { method: "DELETE" });
      setAccounts((prev) => (prev ? prev.filter((item) => item.id !== target.id) : prev));
      setDeleteTarget(null);
      toast({
        variant: "success",
        title: "API 账户已删除",
        description: `${target.provider} · ${target.name}`,
      });
    } catch (err) {
      toast({ variant: "error", title: "删除失败", description: getErrorMessage(err) });
    } finally {
      setDeleting(false);
    }
  };

  const lowSummary =
    lowAccounts
      .slice(0, 2)
      .map((item) => `${item.provider} ${formatCurrency(item.remaining_balance, item.currency)}`)
      .join(" · ") + (lowAccounts.length > 2 ? ` 等 ${lowAccounts.length} 个账户` : "");

  return (
    <div>
      <PageHeader
        section="apis"
        title="API 台账"
        description="记录各家 API 的剩余额度、本月预算与预警线。金额仅存本机 SQLite，低于预警线时自动标红。"
        actions={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void load("refresh")}
              disabled={refreshing || accounts === null}
            >
              <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} strokeWidth={2.2} />
              <span className="hidden sm:inline">{refreshing ? "刷新中…" : "刷新"}</span>
            </button>
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              <Plus className="size-4" strokeWidth={2.4} />
              添加账户
            </button>
          </>
        }
      />

      {accounts === null && !error ? <ApisSkeleton /> : null}

      {accounts === null && error ? (
        <div className="panel flex flex-col items-center px-6 py-14 text-center">
          <span className="mb-4 flex size-12 items-center justify-center rounded-2xl border border-bad/25 bg-bad/10 text-bad">
            <TriangleAlert className="size-5" strokeWidth={1.9} />
          </span>
          <p className="text-sm font-medium text-ink">API 台账加载失败</p>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted">{error}</p>
          <button type="button" className="btn btn-secondary mt-5" onClick={() => void load("initial")}>
            <RefreshCw className="size-3.5" />
            重新加载
          </button>
        </div>
      ) : null}

      {accounts !== null && accounts.length === 0 ? (
        <div className="panel rise">
          <EmptyState
            icon={Wallet}
            title="还没有 API 账户"
            description="添加 OpenAI、DeepSeek、Anthropic 等账户，记录剩余额度与月预算。低于预警线时，总览与台账会同时标红提醒。"
            action={
              <button type="button" className="btn btn-primary" onClick={openCreate}>
                <Plus className="size-4" />
                添加第一个 API 账户
              </button>
            }
          />
        </div>
      ) : null}

      {accounts !== null && accounts.length > 0 ? (
        <>
          {/* 预警横幅 */}
          <div
            className={`rise flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3.5 ${
              lowAccounts.length > 0
                ? "border-bad/20 bg-bad/[0.055]"
                : "border-ok/15 bg-ok/[0.035]"
            }`}
            style={{ animationDelay: "50ms" }}
          >
            <div className="flex min-w-0 items-start gap-3">
              <span
                className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[9px] border ${
                  lowAccounts.length > 0
                    ? "border-bad/25 bg-bad/10 text-bad"
                    : "border-ok/20 bg-ok/10 text-ok"
                }`}
              >
                {lowAccounts.length > 0 ? (
                  <TriangleAlert className="size-4" strokeWidth={2} />
                ) : (
                  <CheckCircle2 className="size-4" strokeWidth={2} />
                )}
              </span>
              <div className="min-w-0">
                <p
                  className={`text-[13px] font-medium ${
                    lowAccounts.length > 0 ? "text-[#ffb0b0]" : "text-[#8be6bd]"
                  }`}
                >
                  {lowAccounts.length > 0
                    ? `${lowAccounts.length} 个账户低于预警线`
                    : "所有 API 账户余额充足"}
                </p>
                <p
                  className={`mt-0.5 text-[11.5px] leading-relaxed ${
                    lowAccounts.length > 0 ? "text-[#c9a0a0]" : "text-muted"
                  }`}
                >
                  {lowAccounts.length > 0
                    ? `${lowSummary} 已低于${lowAccounts.length > 1 ? "各自" : ""}预警线，建议尽快充值或调整预算。`
                    : `共 ${accounts.length} 个账户，均高于各自预警线，本月预算消耗处于可控范围。`}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-3 pl-11 sm:pl-0">
              <span
                className={`rounded-full border px-2.5 py-1 font-mono text-[10px] tracking-[0.06em] uppercase ${
                  lowAccounts.length > 0
                    ? "border-bad/25 bg-bad/10 text-bad"
                    : "border-ok/20 bg-ok/[0.07] text-ok"
                }`}
              >
                {lowAccounts.length} alert / {accounts.length} total
              </span>
              <span
                className="hidden font-mono text-[10px] text-faint md:inline"
                title={formatDateTime(latestUpdatedAt)}
              >
                最近更新 · {formatRelativeTime(latestUpdatedAt, now)}
              </span>
            </div>
          </div>

          {/* 柱状图 */}
          <section
            className="panel rise mt-4 overflow-hidden"
            style={{ animationDelay: "100ms" }}
          >
            <div className="flex flex-col gap-3 border-b border-white/[0.06] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="flex size-8 items-center justify-center rounded-[9px] border border-white/[0.08] bg-white/[0.035] text-[#b9c1cd]">
                  <ChartColumn className="size-4" strokeWidth={1.9} />
                </span>
                <div>
                  <h2 className="section-title">额度快照</h2>
                  <p className="section-sub mt-0.5">
                    剩余额度 vs 本月预算，按各账户币种原值展示，不做汇率换算
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pl-11 text-[11px] text-muted sm:pl-0">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-[3px] bg-[#333b48]" aria-hidden="true" />
                  本月预算
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-[3px] bg-[#7c8cff]" aria-hidden="true" />
                  剩余额度
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-[3px] bg-bad" aria-hidden="true" />
                  低余额
                </span>
              </div>
            </div>
            <div className="px-2 pt-4 pb-2 sm:px-5">
              <QuotaChart data={chartData} />
            </div>
          </section>

          {/* 账户明细 */}
          <div className="mt-7 mb-3.5 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">账户明细</h2>
              <p className="mt-0.5 text-xs text-muted">
                点击「更新余额」快速校准剩余额度，低于预警线立即标红。
              </p>
            </div>
            <span className="font-mono text-[10px] tracking-[0.08em] text-faint uppercase">
              {accounts.length} accounts · {lowAccounts.length} alert
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
            {sortedAccounts.map((account, index) => {
              const low = isLowBalance(account);
              const usage = budgetUsage(account);
              const style = providerStyle(account.provider);
              return (
                <article
                  key={account.id}
                  className={`panel panel-interactive rise relative overflow-hidden p-5 ${
                    low ? "border-bad/25" : ""
                  }`}
                  style={{ animationDelay: `${140 + Math.min(index, 8) * 55}ms` }}
                >
                  <span
                    className={`pointer-events-none absolute inset-x-8 top-0 h-px ${
                      low
                        ? "bg-gradient-to-r from-transparent via-bad/80 to-transparent"
                        : "bg-gradient-to-r from-transparent via-white/15 to-transparent"
                    }`}
                    aria-hidden="true"
                  />
                  {low ? (
                    <span
                      className="pointer-events-none absolute -top-20 -right-16 size-44 rounded-full bg-bad/10 blur-3xl"
                      aria-hidden="true"
                    />
                  ) : null}

                  <div className="relative flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.07] font-mono text-[11px] font-semibold tracking-[0.02em]"
                        style={{ backgroundColor: style.tint, color: style.text }}
                        aria-hidden="true"
                      >
                        {style.mark}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="truncate text-[14px] font-semibold tracking-[-0.012em] text-ink">
                            {account.provider}
                          </h3>
                          {low ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-bad/28 bg-bad/10 px-1.5 py-px text-[10px] leading-4 font-medium text-bad">
                              <TriangleAlert className="size-2.5" />
                              低余额
                            </span>
                          ) : (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-ok/20 bg-ok/[0.07] px-1.5 py-px text-[10px] leading-4 text-ok">
                              <CheckCircle2 className="size-2.5" />
                              健康
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-[11.5px] text-muted">{account.name}</p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        onClick={() => openEdit(account)}
                        aria-label={`编辑 ${account.provider} ${account.name}`}
                        title="编辑账户"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm icon-btn-danger"
                        onClick={() => setDeleteTarget(account)}
                        aria-label={`删除 ${account.provider} ${account.name}`}
                        title="删除账户"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="relative mt-5 flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-mono text-[9.5px] tracking-[0.14em] text-faint uppercase">
                        Remaining balance
                      </div>
                      <div
                        className={`mt-1.5 font-mono text-[30px] leading-none font-medium tracking-[-0.035em] tabular-nums ${
                          low ? "text-bad" : "text-ink"
                        }`}
                      >
                        {formatCurrency(account.remaining_balance, account.currency)}
                      </div>
                    </div>
                    <div className="shrink-0 pb-0.5 text-right">
                      <div className="font-mono text-[9.5px] tracking-[0.14em] text-faint uppercase">
                        Alert below
                      </div>
                      <div
                        className={`mt-1.5 font-mono text-[12px] tabular-nums ${
                          low ? "text-bad" : "text-muted"
                        }`}
                      >
                        {formatCurrency(account.alert_threshold, account.currency)}
                      </div>
                    </div>
                  </div>

                  <div className="relative mt-5">
                    <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-[11px]">
                      <span className="text-muted">本月预算消耗</span>
                      <span className="font-mono text-[#d5dbe4] tabular-nums">
                        {usage.percent.toFixed(1)}%
                        <span className="text-faint">
                          {" "}
                          · {formatCurrency(usage.spent, account.currency)} /{" "}
                          {formatCurrency(account.monthly_budget, account.currency)}
                        </span>
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className={`h-full rounded-full transition-[width] duration-500 ${
                          low
                            ? "bg-gradient-to-r from-[#ff8585] to-[#ff5b5b]"
                            : "bg-gradient-to-r from-[#6576f4] to-[#9aa6ff]"
                        }`}
                        style={{
                          width: `${usage.percent > 0 ? Math.max(usage.percent, 2) : 0}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div
                    className={`relative mt-4 flex items-center gap-2 rounded-lg border px-3 py-2.5 text-[11px] leading-[1.55] ${
                      low
                        ? "border-bad/20 bg-bad/[0.065] text-[#ffa2a2]"
                        : "border-white/[0.06] bg-white/[0.02] text-muted"
                    }`}
                  >
                    {low ? (
                      <>
                        <TriangleAlert className="size-3.5 shrink-0 text-bad" />
                        <span>
                          低于预警线，还差{" "}
                          <span className="font-mono text-[#ffbcbc]">
                            {formatCurrency(account.alert_threshold - account.remaining_balance, account.currency)}
                          </span>{" "}
                          回到安全线
                        </span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="size-3.5 shrink-0 text-ok" />
                        <span>
                          高于预警线{" "}
                          <span className="font-mono text-muted">
                            {formatCurrency(account.alert_threshold, account.currency)}
                          </span>
                          ，额度健康
                        </span>
                      </>
                    )}
                  </div>

                  <div className="relative mt-4 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3.5">
                    <span
                      className="font-mono text-[10px] text-faint"
                      title={formatDateTime(account.updated_at)}
                    >
                      更新于 {formatRelativeTime(account.updated_at, now)}
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm shrink-0"
                      onClick={() => openQuick(account)}
                    >
                      <Coins className="size-3.5" />
                      更新余额
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      ) : null}

      {/* 新增 / 编辑账户 */}
      <Modal
        open={formOpen}
        onClose={closeForm}
        dismissible={!saving}
        size="lg"
        icon={<Wallet className="size-4" />}
        title={editing ? "编辑 API 账户" : "添加 API 账户"}
        description={
          editing
            ? "修改供应商、预算、币种或预警线。保存后余额与预警状态会立即重新计算。"
            : "记录一个 API 账户的额度信息。余额低于预警线时，总览与台账会同时标红提醒。"
        }
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={closeForm} disabled={saving}>
              取消
            </button>
            <button type="submit" form="account-form" className="btn btn-primary" disabled={saving}>
              {saving ? (
                <>
                  <LoaderCircle className="size-3.5 animate-spin" />
                  保存中…
                </>
              ) : editing ? (
                "保存修改"
              ) : (
                "添加账户"
              )}
            </button>
          </>
        }
      >
        <form id="account-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="account-provider" className="label">
                供应商
              </label>
              <input
                id="account-provider"
                data-autofocus
                className="input"
                type="text"
                list="provider-presets"
                value={form.provider}
                onChange={(event) => updateForm({ provider: event.target.value })}
                placeholder="OpenAI / DeepSeek / Anthropic…"
                maxLength={60}
                autoComplete="off"
                disabled={saving}
              />
              <datalist id="provider-presets">
                {PROVIDER_PRESETS.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </div>
            <div>
              <label htmlFor="account-name" className="label">
                账户名称
              </label>
              <input
                id="account-name"
                className="input"
                type="text"
                value={form.name}
                onChange={(event) => updateForm({ name: event.target.value })}
                placeholder="例如：生产环境 Key"
                maxLength={80}
                autoComplete="off"
                disabled={saving}
              />
            </div>
          </div>

          <div>
            <span className="label">币种</span>
            <div
              className="grid max-w-[280px] grid-cols-2 gap-2"
              role="radiogroup"
              aria-label="币种"
            >
              {(["USD", "CNY"] as const).map((currency) => {
                const active = form.currency === currency;
                return (
                  <button
                    key={currency}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => updateForm({ currency })}
                    disabled={saving}
                    className={`flex h-10 items-center justify-center gap-2 rounded-[10px] border font-mono text-xs transition-colors ${
                      active
                        ? "border-accent/55 bg-accent/[0.12] text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                        : "border-white/[0.1] bg-black/20 text-muted hover:border-white/20 hover:text-ink"
                    }`}
                  >
                    <span className="text-[14px]">{currency === "USD" ? "$" : "¥"}</span>
                    {currency}
                    <span className="text-[10px] text-faint">
                      {currency === "USD" ? "美元" : "人民币"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="account-remaining" className="label">
                剩余额度（{form.currency}）
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs text-muted">
                  {currencySymbol(form.currency)}
                </span>
                <input
                  id="account-remaining"
                  className="input input-mono pl-8"
                  type="text"
                  inputMode="decimal"
                  value={form.remaining_balance}
                  onChange={(event) => updateForm({ remaining_balance: event.target.value })}
                  placeholder="0.00"
                  autoComplete="off"
                  disabled={saving}
                />
              </div>
            </div>
            <div>
              <label htmlFor="account-budget" className="label">
                本月预算（{form.currency}）
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs text-muted">
                  {currencySymbol(form.currency)}
                </span>
                <input
                  id="account-budget"
                  className="input input-mono pl-8"
                  type="text"
                  inputMode="decimal"
                  value={form.monthly_budget}
                  onChange={(event) => updateForm({ monthly_budget: event.target.value })}
                  placeholder="100.00"
                  autoComplete="off"
                  disabled={saving}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="account-threshold" className="label">
                低余额预警线（{form.currency}）
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs text-muted">
                  {currencySymbol(form.currency)}
                </span>
                <input
                  id="account-threshold"
                  className="input input-mono pl-8"
                  type="text"
                  inputMode="decimal"
                  value={form.alert_threshold}
                  onChange={(event) => updateForm({ alert_threshold: event.target.value })}
                  placeholder="20.00"
                  autoComplete="off"
                  disabled={saving}
                />
              </div>
            </div>
            <div className="flex items-end">
              <div className="flex w-full items-start gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3 text-[11.5px] leading-[1.65] text-muted">
                <Info className="mt-0.5 size-3.5 shrink-0 text-accent" />
                <span>
                  当剩余额度严格小于预警线时触发低余额预警：卡片标红、总览计数 +1。预算消耗 = 本月预算 −
                  剩余额度。
                </span>
              </div>
            </div>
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

      {/* 快速更新余额 */}
      <Modal
        open={quickTarget !== null}
        onClose={closeQuick}
        dismissible={!quickSaving}
        size="sm"
        icon={<Coins className="size-4" />}
        title="快速更新余额"
        description="只校准剩余额度，预算、币种与预警线保持不变。保存后立即写入 SQLite。"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={closeQuick} disabled={quickSaving}>
              取消
            </button>
            <button
              type="submit"
              form="quick-balance-form"
              className="btn btn-primary"
              disabled={quickSaving}
            >
              {quickSaving ? (
                <>
                  <LoaderCircle className="size-3.5 animate-spin" />
                  保存中…
                </>
              ) : (
                "保存余额"
              )}
            </button>
          </>
        }
      >
        {quickTarget ? (
          <form id="quick-balance-form" onSubmit={handleQuickSubmit} className="space-y-4" noValidate>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.07] font-mono text-[10px] font-semibold"
                  style={{
                    backgroundColor: providerStyle(quickTarget.provider).tint,
                    color: providerStyle(quickTarget.provider).text,
                  }}
                  aria-hidden="true"
                >
                  {providerStyle(quickTarget.provider).mark}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-medium text-ink">
                    {quickTarget.provider}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-muted">{quickTarget.name}</div>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="font-mono text-[9px] tracking-[0.12em] text-faint uppercase">
                  Current
                </div>
                <div className="mt-1 font-mono text-[13px] text-[#d5dbe4] tabular-nums">
                  {formatCurrency(quickTarget.remaining_balance, quickTarget.currency)}
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="quick-balance" className="label">
                最新剩余额度（{quickTarget.currency}）
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-[15px] text-muted">
                  {currencySymbol(quickTarget.currency)}
                </span>
                <input
                  id="quick-balance"
                  data-autofocus
                  className="input input-mono h-11 pl-9 text-[15px]"
                  type="text"
                  inputMode="decimal"
                  value={quickValue}
                  onChange={(event) => {
                    setQuickValue(event.target.value);
                    if (quickError) setQuickError(null);
                  }}
                  onFocus={(event) => event.currentTarget.select()}
                  placeholder="0.00"
                  autoComplete="off"
                  disabled={quickSaving}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-faint">
                例如充值后填新的余额，或按账单校准；最多保留两位小数。
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-black/20 px-3.5 py-3.5">
              <div className="flex items-center justify-between gap-3 text-[11px]">
                <span className="text-muted">更新后预算占用</span>
                <span className="font-mono text-[#d5dbe4] tabular-nums">
                  {quickUsage ? `${quickUsage.percent.toFixed(1)}%` : "—"}
                </span>
              </div>
              <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className={`h-full rounded-full transition-[width] duration-300 ${
                    quickUsage === null
                      ? "bg-white/10"
                      : quickIsLow
                        ? "bg-bad"
                        : "bg-accent"
                  }`}
                  style={{ width: `${quickUsage ? Math.max(quickUsage.percent, 2) : 0}%` }}
                />
              </div>
              <div
                className={`mt-3 flex items-start gap-1.5 text-[11px] leading-[1.55] ${
                  quickUsage === null
                    ? "text-faint"
                    : quickIsLow
                      ? "text-[#ff9f9f]"
                      : "text-[#84e2ba]"
                }`}
              >
                {quickUsage === null ? (
                  <Info className="mt-0.5 size-3.5 shrink-0" />
                ) : quickIsLow ? (
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                ) : (
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" />
                )}
                <span>
                  {quickValue.trim() === ""
                    ? "输入新的剩余额度以预览预算占用与预警状态。"
                    : quickUsage === null
                      ? "请输入不小于 0 且最多两位小数的金额。"
                      : quickIsLow
                        ? `低于预警线 ${formatCurrency(quickTarget.alert_threshold, quickTarget.currency)}，保存后将触发低余额预警。`
                        : `高于预警线 ${formatCurrency(quickTarget.alert_threshold, quickTarget.currency)}，保存后不会被标记预警。`}
                </span>
              </div>
            </div>

            {quickError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-bad/25 bg-bad/[0.08] px-3.5 py-2.5 text-xs leading-relaxed text-[#ff9d9d]"
              >
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                <span>{quickError}</span>
              </div>
            ) : null}
          </form>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="删除这个 API 账户？"
        description={
          <>
            将从额度台账中移除{" "}
            <span className="font-mono text-ink">
              {deleteTarget ? `${deleteTarget.provider} · ${deleteTarget.name}` : "该账户"}
            </span>
            ，相关余额与预算记录将无法恢复。此操作不可撤销。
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
