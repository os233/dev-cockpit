import { getDb } from "./db";
import { ApiError, requireString } from "./http";
import type { JobLog, JobStatus } from "@/types";

const JOB_STATUSES: readonly JobStatus[] = ["success", "failed", "running"];

export function isJobStatus(value: unknown): value is JobStatus {
  return typeof value === "string" && (JOB_STATUSES as readonly string[]).includes(value);
}

export interface LogInput {
  job_name: string;
  status: JobStatus;
  duration_ms: number | null;
  output_summary: string;
}

export interface LogQuery {
  status?: JobStatus;
  q?: string;
  limit?: number;
}

export function parseLogQuery(searchParams: URLSearchParams): LogQuery {
  const statusParam = searchParams.get("status");
  let status: JobStatus | undefined;
  if (statusParam && statusParam !== "all") {
    if (!isJobStatus(statusParam)) {
      throw new ApiError(400, "status 仅支持 success、failed 或 running");
    }
    status = statusParam;
  }

  const q = searchParams.get("q")?.trim() || undefined;

  const limitParam = searchParams.get("limit");
  let limit = 200;
  if (limitParam !== null) {
    if (!/^\d+$/.test(limitParam)) {
      throw new ApiError(400, "limit 必须是正整数");
    }
    limit = Math.min(1000, Math.max(1, Number(limitParam)));
  }

  return { status, q, limit };
}

export function listLogs(query: LogQuery = {}): JobLog[] {
  const where: string[] = [];
  const params: Array<string | number> = [];

  if (query.status) {
    where.push("status = ?");
    params.push(query.status);
  }

  if (query.q) {
    where.push(
      "(instr(lower(job_name), lower(?)) > 0 OR instr(lower(output_summary), lower(?)) > 0)",
    );
    params.push(query.q, query.q);
  }

  const limit = Math.min(1000, Math.max(1, query.limit ?? 200));
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  return getDb()
    .prepare(
      `SELECT id, job_name, status, duration_ms, output_summary, created_at
         FROM job_logs
         ${whereSql}
        ORDER BY created_at DESC, id DESC
        LIMIT ?`,
    )
    .all(...params, limit) as JobLog[];
}

export function parseLogInput(body: Record<string, unknown>): LogInput {
  const job_name = requireString(body, "job_name", "任务名称", { min: 1, max: 120 });

  if (!isJobStatus(body.status)) {
    throw new ApiError(400, "status 仅支持 success、failed 或 running");
  }

  let duration_ms: number | null = null;
  if (body.duration_ms !== undefined && body.duration_ms !== null) {
    const value = body.duration_ms;
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new ApiError(400, "duration_ms 必须是数字（毫秒）");
    }
    if (value < 0 || value > 86_400_000) {
      throw new ApiError(400, "duration_ms 必须在 0 到 86400000 之间");
    }
    duration_ms = Math.round(value);
  }

  let output_summary = "";
  if (body.output_summary !== undefined && body.output_summary !== null) {
    if (typeof body.output_summary !== "string") {
      throw new ApiError(400, "output_summary 必须是字符串");
    }
    if (body.output_summary.length > 20_000) {
      throw new ApiError(400, "output_summary 不能超过 20000 个字符");
    }
    output_summary = body.output_summary;
  }

  return { job_name, status: body.status, duration_ms, output_summary };
}

export function createLog(input: LogInput): JobLog {
  const createdAt = new Date().toISOString();
  const result = getDb()
    .prepare(
      `INSERT INTO job_logs (job_name, status, duration_ms, output_summary, created_at)
       VALUES (@job_name, @status, @duration_ms, @output_summary, @created_at)`,
    )
    .run({ ...input, created_at: createdAt });

  return getDb()
    .prepare(
      `SELECT id, job_name, status, duration_ms, output_summary, created_at
         FROM job_logs WHERE id = ?`,
    )
    .get(Number(result.lastInsertRowid)) as JobLog;
}
