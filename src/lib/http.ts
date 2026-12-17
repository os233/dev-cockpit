import { NextResponse } from "next/server";

export const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" } as const;

export class ApiError extends Error {
  readonly status: number;
  readonly details?: Record<string, string>;

  constructor(status: number, message: string, details?: Record<string, string>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json(
      { error: error.message, ...(error.details ? { details: error.details } : {}) },
      { status: error.status },
    );
  }

  console.error("[api] 未处理的异常:", error);
  return NextResponse.json({ error: "服务器内部错误，请稍后重试" }, { status: 500 });
}

/** 读取并确保请求体是一个 JSON 对象 */
export async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ApiError(400, "请求体必须是合法的 JSON");
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new ApiError(400, "请求体必须是一个 JSON 对象");
  }
  return raw as Record<string, unknown>;
}

/** 解析路由中的数字 ID */
export function parseId(raw: string, label = "ID"): number {
  if (!/^\d+$/.test(raw)) {
    throw new ApiError(400, `无效的 ${label}`);
  }
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new ApiError(400, `无效的 ${label}`);
  }
  return id;
}

/** 通用的字段校验助手 */
export function requireString(
  body: Record<string, unknown>,
  key: string,
  label: string,
  opts: { min?: number; max?: number } = {},
): string {
  const { min = 1, max = 200 } = opts;
  const value = body[key];
  if (typeof value !== "string") {
    throw new ApiError(400, `${label}（${key}）必须是字符串`);
  }
  const trimmed = value.trim();
  if (trimmed.length < min) {
    throw new ApiError(400, `${label}（${key}）不能为空`);
  }
  if (trimmed.length > max) {
    throw new ApiError(400, `${label}（${key}）长度不能超过 ${max} 个字符`);
  }
  return trimmed;
}

export function requireNumber(
  body: Record<string, unknown>,
  key: string,
  label: string,
  opts: { min?: number; max?: number; exclusiveMin?: number } = {},
): number {
  const { min, max, exclusiveMin } = opts;
  const value = body[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new ApiError(400, `${label}（${key}）必须是有效数字`);
  }
  if (exclusiveMin !== undefined && value <= exclusiveMin) {
    throw new ApiError(400, `${label}（${key}）必须大于 ${exclusiveMin}`);
  }
  if (min !== undefined && value < min) {
    throw new ApiError(400, `${label}（${key}）不能小于 ${min}`);
  }
  if (max !== undefined && value > max) {
    throw new ApiError(400, `${label}（${key}）不能大于 ${max}`);
  }
  return value;
}
