import { NextResponse } from "next/server";
import { errorResponse, NO_STORE_HEADERS, readJsonObject } from "@/lib/http";
import { createService, listServices, parseServiceCreate } from "@/lib/services";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 获取全部被监控服务 */
export async function GET(): Promise<NextResponse> {
  try {
    return NextResponse.json({ services: listServices() }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    return errorResponse(error);
  }
}

/** 新增服务（初始状态 unknown，由前端或手动接口触发首次探测） */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const body = await readJsonObject(request);
    const input = parseServiceCreate(body);
    const service = createService(input);
    return NextResponse.json({ service }, { status: 201, headers: NO_STORE_HEADERS });
  } catch (error) {
    return errorResponse(error);
  }
}
