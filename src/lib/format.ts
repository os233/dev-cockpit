import type { ApiAccount, Currency } from "@/types";

/** 判断账户是否触发低余额预警：严格小于预警线 */
export function isLowBalance(account: Pick<ApiAccount, "remaining_balance" | "alert_threshold">): boolean {
  return account.remaining_balance < account.alert_threshold;
}

export function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

export function currencySymbol(currency: Currency): string {
  return currency === "USD" ? "$" : "¥";
}

export function formatCurrency(value: number, currency: Currency): string {
  const sign = value < 0 ? "-" : "";
  const amount = Math.abs(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}${currencySymbol(currency)}${amount}`;
}

/** 图表坐标轴用的紧凑金额（不带千分位，保留必要小数） */
export function formatCompactCurrency(value: number, currency: Currency): string {
  const rounded = Math.round(value * 100) / 100;
  const text = Number.isInteger(rounded) ? String(rounded) : String(Number(rounded.toFixed(1)));
  return `${currencySymbol(currency)}${text}`;
}

export function budgetUsage(account: Pick<ApiAccount, "remaining_balance" | "monthly_budget">): {
  spent: number;
  ratio: number;
  percent: number;
} {
  const spent = Math.max(0, account.monthly_budget - account.remaining_balance);
  const ratio = account.monthly_budget > 0 ? clamp(spent / account.monthly_budget) : 0;
  return { spent, ratio, percent: Math.round(ratio * 1000) / 10 };
}

export function formatDuration(ms: number | null): string {
  if (ms === null) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(2)} s`;
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
  return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
}

export function formatLatency(ms: number | null): string {
  if (ms === null) return "—";
  return `${Math.round(ms).toLocaleString("en-US")} ms`;
}

export function formatRelativeTime(iso: string | null, now: number): string {
  if (!iso) return "尚未检测";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "时间未知";
  const diff = Math.max(0, now - then);
  const seconds = Math.floor(diff / 1000);
  if (seconds < 10) return "刚刚";
  if (seconds < 60) return `${seconds} 秒前`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} 天前`;
  return formatDate(iso);
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatClock(iso: string | null): string {
  if (!iso) return "--:--:--";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--:--:--";
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return `${formatDate(iso)} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export interface ProviderStyle {
  /** 品牌字母缩写 */
  mark: string;
  /** 图标底色（低透明度） */
  tint: string;
  /** 图标文字色 */
  text: string;
  /** 图表主色 */
  chart: string;
}

const PROVIDER_STYLES: Record<string, ProviderStyle> = {
  openai: { mark: "OA", tint: "rgba(61, 220, 151, 0.12)", text: "#5fe3ae", chart: "#3ddc97" },
  anthropic: { mark: "AN", tint: "rgba(245, 158, 92, 0.13)", text: "#f2a66f", chart: "#e8965c" },
  deepseek: { mark: "DS", tint: "rgba(94, 146, 255, 0.14)", text: "#86aaff", chart: "#5e92ff" },
  google: { mark: "GG", tint: "rgba(103, 199, 255, 0.13)", text: "#7acbff", chart: "#67c7ff" },
  gemini: { mark: "GM", tint: "rgba(103, 199, 255, 0.13)", text: "#7acbff", chart: "#67c7ff" },
  openrouter: { mark: "OR", tint: "rgba(167, 139, 250, 0.15)", text: "#b9a4fb", chart: "#a78bfa" },
  moonshot: { mark: "MS", tint: "rgba(244, 114, 182, 0.13)", text: "#f590c2", chart: "#f472b6" },
  xai: { mark: "XA", tint: "rgba(226, 232, 240, 0.12)", text: "#d7dde6", chart: "#cbd5e1" },
  mistral: { mark: "MI", tint: "rgba(250, 204, 21, 0.12)", text: "#f3cf56", chart: "#facc15" },
};

export function providerStyle(provider: string): ProviderStyle {
  const key = provider.trim().toLowerCase();
  const hit = Object.keys(PROVIDER_STYLES).find((name) => key.includes(name));
  if (hit) return PROVIDER_STYLES[hit];
  return { mark: "API", tint: "rgba(124, 140, 255, 0.14)", text: "#9aa6ff", chart: "#7c8cff" };
}

export function truncate(text: string, max = 48): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}
