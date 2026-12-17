import { getDb } from "./db";
import { ApiError, requireString } from "./http";
import type { ProbeMethod, Service, ServiceStatus } from "@/types";

export interface ServiceInput {
  name: string;
  url: string;
  method: ProbeMethod;
}

const SELECT_COLUMNS = `
  id, name, url, method, status, latency_ms, last_checked_at, created_at
`;

export function listServices(): Service[] {
  return getDb()
    .prepare(`SELECT ${SELECT_COLUMNS} FROM services ORDER BY id ASC`)
    .all() as Service[];
}

export function getService(id: number): Service | undefined {
  return getDb()
    .prepare(`SELECT ${SELECT_COLUMNS} FROM services WHERE id = ?`)
    .get(id) as Service | undefined;
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new ApiError(400, "URL 不能为空");
  }
  if (trimmed.length > 2048) {
    throw new ApiError(400, "URL 长度不能超过 2048 个字符");
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ApiError(400, "URL 格式无效，请填写完整的 http:// 或 https:// 地址");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ApiError(400, "仅支持 http:// 或 https:// 协议");
  }
  return parsed.toString();
}

function parseMethod(value: unknown): ProbeMethod {
  if (value === "GET" || value === "HEAD") {
    return value;
  }
  throw new ApiError(400, "请求方法仅支持 GET 或 HEAD");
}

export function parseServiceCreate(body: Record<string, unknown>): ServiceInput {
  return {
    name: requireString(body, "name", "服务名称", { min: 1, max: 80 }),
    url: normalizeUrl(requireString(body, "url", "URL", { min: 1, max: 2048 })),
    method: body.method === undefined ? "GET" : parseMethod(body.method),
  };
}

export function parseServicePatch(body: Record<string, unknown>): Partial<ServiceInput> {
  const patch: Partial<ServiceInput> = {};
  if ("name" in body) {
    patch.name = requireString(body, "name", "服务名称", { min: 1, max: 80 });
  }
  if ("url" in body) {
    patch.url = normalizeUrl(requireString(body, "url", "URL", { min: 1, max: 2048 }));
  }
  if ("method" in body) {
    patch.method = parseMethod(body.method);
  }
  if (Object.keys(patch).length === 0) {
    throw new ApiError(400, "至少需要提供 name、url 或 method 中的一个字段");
  }
  return patch;
}

export function createService(input: ServiceInput): Service {
  const createdAt = new Date().toISOString();
  const result = getDb()
    .prepare(
      `INSERT INTO services (name, url, method, status, latency_ms, last_checked_at, created_at)
       VALUES (@name, @url, @method, 'unknown', NULL, NULL, @created_at)`,
    )
    .run({ ...input, created_at: createdAt });

  return getService(Number(result.lastInsertRowid)) as Service;
}

export function updateService(id: number, patch: Partial<ServiceInput>): Service | undefined {
  const existing = getService(id);
  if (!existing) return undefined;

  const next = {
    name: patch.name ?? existing.name,
    url: patch.url ?? existing.url,
    method: patch.method ?? existing.method,
    id,
  };

  getDb()
    .prepare(`UPDATE services SET name = @name, url = @url, method = @method WHERE id = @id`)
    .run(next);

  return getService(id);
}

export function deleteService(id: number): boolean {
  const result = getDb().prepare(`DELETE FROM services WHERE id = ?`).run(id);
  return result.changes > 0;
}

/** 供探活模块写回检测结果 */
export function saveProbeResult(
  id: number,
  result: { status: ServiceStatus; latency_ms: number | null; checked_at: string },
): Service | undefined {
  const info = getDb()
    .prepare(
      `UPDATE services
          SET status = @status, latency_ms = @latency_ms, last_checked_at = @checked_at
        WHERE id = @id`,
    )
    .run({ ...result, id });

  if (info.changes === 0) return undefined;
  return getService(id);
}
