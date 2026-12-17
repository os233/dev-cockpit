import { NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 本地健康检查接口，同时作为种子服务 "Local Ops API" 的探测目标 */
export function GET(): NextResponse {
  return NextResponse.json(
    {
      status: "ok",
      service: "dev-cockpit",
      version: "1.0.0",
      uptime_s: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
    { headers: NO_STORE_HEADERS },
  );
}
