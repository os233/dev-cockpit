import type Database from "better-sqlite3";

/**
 * 首次创建数据库时写入的演示数据。
 * 时间全部相对初始化时刻生成，保证「近 24 小时」等统计在首次打开时就有意义。
 */
export function seedDatabase(db: Database.Database): void {
  const now = Date.now();
  const isoAgo = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
  const port = process.env.PORT ?? "3000";

  const insertService = db.prepare(`
    INSERT INTO services (name, url, method, status, latency_ms, last_checked_at, created_at)
    VALUES (@name, @url, @method, @status, @latency_ms, @last_checked_at, @created_at)
  `);

  const insertLog = db.prepare(`
    INSERT INTO job_logs (job_name, status, duration_ms, output_summary, created_at)
    VALUES (@job_name, @status, @duration_ms, @output_summary, @created_at)
  `);

  const insertAccount = db.prepare(`
    INSERT INTO api_accounts
      (provider, name, remaining_balance, monthly_budget, currency, alert_threshold, updated_at)
    VALUES
      (@provider, @name, @remaining_balance, @monthly_budget, @currency, @alert_threshold, @updated_at)
  `);

  const seed = db.transaction(() => {
    // ── 2 个测试服务：一个本机真实健康检查接口，一个公网测试地址 ──
    insertService.run({
      name: "Local Ops API",
      url: `http://127.0.0.1:${port}/api/health`,
      method: "GET",
      status: "up",
      latency_ms: 7,
      last_checked_at: isoAgo(3),
      created_at: isoAgo(14 * 24 * 60),
    });
    insertService.run({
      name: "Example.com Edge",
      url: "https://example.com",
      method: "HEAD",
      status: "up",
      latency_ms: 164,
      last_checked_at: isoAgo(3),
      created_at: isoAgo(9 * 24 * 60),
    });

    // ── 3 条贴近真实场景的脚本日志（其中 1 条失败，位于 24 小时内）──
    insertLog.run({
      job_name: "nightly-db-backup",
      status: "success",
      duration_ms: 1840,
      output_summary: [
        'Starting backup for database "ops_prod"',
        "pg_dump completed: 42.8 MB (12 tables)",
        "Uploaded to s3://local-archive/backups/2026-12-17.sql.gz",
        "Retention policy applied: kept last 7 snapshots",
        "Backup finished successfully.",
      ].join("\n"),
      created_at: isoAgo(192),
    });
    insertLog.run({
      job_name: "sync-github-stars",
      status: "success",
      duration_ms: 932,
      output_summary: [
        "Fetching 42 starred repositories...",
        "Synced 42/42 repositories · 3 updated · 0 conflicts",
        "Wrote cache to .cache/stars.json",
      ].join("\n"),
      created_at: isoAgo(47),
    });
    insertLog.run({
      job_name: "cleanup-tmp-cache",
      status: "failed",
      duration_ms: 312,
      output_summary: [
        "Removing stale files older than 14 days from /tmp/dev-cache",
        "Deleted 128 files (2.4 GB)",
        "PermissionError: [Errno 13] Permission denied: '/tmp/dev-cache/worker-3.lock'",
        "Process exited with code 1",
      ].join("\n"),
      created_at: isoAgo(18),
    });

    // ── 3 个常见 API 账户：OpenAI 处于低余额预警状态 ──
    insertAccount.run({
      provider: "OpenAI",
      name: "示例 · OpenAI",
      remaining_balance: 18.42,
      monthly_budget: 100,
      currency: "USD",
      alert_threshold: 20,
      updated_at: isoAgo(126),
    });
    insertAccount.run({
      provider: "Anthropic",
      name: "示例 · Claude Code",
      remaining_balance: 64.8,
      monthly_budget: 120,
      currency: "USD",
      alert_threshold: 25,
      updated_at: isoAgo(312),
    });
    insertAccount.run({
      provider: "DeepSeek",
      name: "示例 · DeepSeek",
      remaining_balance: 86.5,
      monthly_budget: 200,
      currency: "CNY",
      alert_threshold: 30,
      updated_at: isoAgo(64),
    });
  });

  seed();
}
