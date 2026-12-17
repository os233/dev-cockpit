import { NextResponse } from "next/server";
import { errorResponse, NO_STORE_HEADERS, parseId } from "@/lib/http";
import { checkService } from "@/lib/probe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

/** 单条服务测速：真实发起请求并写回 status / latency_ms / last_checked_at */
export async function POST(_request: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const { id: rawId } = await context.params;
    const id = parseId(rawId, "服务 ID");
    const result = await checkService(id);
    if (!result) {
      return NextResponse.json({ error: "服务不存在" }, { status: 404 });
    }
    return NextResponse.json(result, { headers: NO_STORE_HEADERS });
  } catch (error) {
    return errorResponse(error);
  }
}
