import { listAccounts } from "./accounts";
import { getDb } from "./db";
import { isLowBalance } from "./format";
import { listServices } from "./services";
import type { ApiAccount, JobLog, JobStatus, OverviewData, Service, ServiceStatus } from "@/types";

const RECENT_LOG_LIMIT = 5;
const STATUS_PRIORITY: Record<ServiceStatus, number> = { down: 0, unknown: 1, up: 2 };

export function getOverview(): OverviewData {
  const db = getDb();
  const now = new Date();
  const since24h = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();

  const services = listServices();
  const accounts = listAccounts();

  const grouped = db
    .prepare(
      `SELECT status, COUNT(*) AS count
         FROM job_logs
        WHERE created_at >= ?
        GROUP BY status`,
    )
    .all(since24h) as Array<{ status: JobStatus; count: number }>;

  const jobs24h = { total: 0, success: 0, failed: 0, running: 0 };
  for (const row of grouped) {
    const count = Number(row.count);
    jobs24h.total += count;
    if (row.status === "success") jobs24h.success = count;
    if (row.status === "failed") jobs24h.failed = count;
    if (row.status === "running") jobs24h.running = count;
  }

  const recentLogs = db
    .prepare(
      `SELECT id, job_name, status, duration_ms, output_summary, created_at
         FROM job_logs
        ORDER BY created_at DESC, id DESC
        LIMIT ?`,
    )
    .all(RECENT_LOG_LIMIT) as JobLog[];

  const sortedServices: Service[] = [...services].sort(
    (a, b) => STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status] || a.id - b.id,
  );

  const lowAccounts = accounts
    .filter(isLowBalance)
    .sort(
      (a, b) =>
        a.remaining_balance / Math.max(a.alert_threshold, 0.01) -
        b.remaining_balance / Math.max(b.alert_threshold, 0.01),
    );

  const sortedAccounts: ApiAccount[] = [...accounts].sort((a, b) => {
    const lowDiff = Number(isLowBalance(b)) - Number(isLowBalance(a));
    return lowDiff !== 0 ? lowDiff : a.id - b.id;
  });

  const lastCheckedAt = services.reduce<string | null>((latest, service) => {
    if (!service.last_checked_at) return latest;
    if (!latest) return service.last_checked_at;
    return new Date(service.last_checked_at).getTime() > new Date(latest).getTime()
      ? service.last_checked_at
      : latest;
  }, null);

  return {
    generated_at: now.toISOString(),
    services: {
      total: services.length,
      up: services.filter((item) => item.status === "up").length,
      down: services.filter((item) => item.status === "down").length,
      unknown: services.filter((item) => item.status === "unknown").length,
      last_checked_at: lastCheckedAt,
    },
    jobs_24h: jobs24h,
    accounts: {
      total: accounts.length,
      low: lowAccounts.length,
      lowest: lowAccounts[0] ?? null,
    },
    service_list: sortedServices,
    recent_logs: recentLogs,
    account_list: sortedAccounts,
  };
}
