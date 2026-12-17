import { NextResponse } from "next/server";
import { errorResponse, NO_STORE_HEADERS } from "@/lib/http";
import { getOverview } from "@/lib/overview";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 总览聚合数据：服务状态、近 24h 任务、API 预警与最近记录 */
export async function GET(): Promise<NextResponse> {
  try {
    return NextResponse.json(getOverview(), { headers: NO_STORE_HEADERS });
  } catch (error) {
    return errorResponse(error);
  }
}
