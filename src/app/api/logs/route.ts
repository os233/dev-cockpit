import { NextResponse } from "next/server";
import { errorResponse, NO_STORE_HEADERS, readJsonObject } from "@/lib/http";
import { createLog, listLogs, parseLogInput, parseLogQuery } from "@/lib/logs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 查询日志流。
 * 支持 ?status=success|failed|running、?q=关键词、?limit=1..1000（默认 200）
 */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { searchParams } = new URL(request.url);
    const query = parseLogQuery(searchParams);
    const logs = listLogs(query);
    return NextResponse.json(
      { logs, count: logs.length, server_time: new Date().toISOString() },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * 免鉴权本地 Webhook：供 Python / Shell 脚本写入任务执行日志。
 * Body: { job_name, status, duration_ms, output_summary }
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const body = await readJsonObject(request);
    const input = parseLogInput(body);
    const log = createLog(input);
    return NextResponse.json({ ok: true, log }, { status: 201, headers: NO_STORE_HEADERS });
  } catch (error) {
    return errorResponse(error);
  }
}
