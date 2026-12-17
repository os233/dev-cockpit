import { NextResponse } from "next/server";
import {
  errorResponse,
  NO_STORE_HEADERS,
  parseId,
  readJsonObject,
} from "@/lib/http";
import {
  deleteService,
  getService,
  parseServicePatch,
  updateService,
} from "@/lib/services";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

/** 编辑服务（name / url / method 任意子集） */
export async function PATCH(request: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const { id: rawId } = await context.params;
    const id = parseId(rawId, "服务 ID");
    const body = await readJsonObject(request);
    const patch = parseServicePatch(body);

    if (!getService(id)) {
      return NextResponse.json({ error: "服务不存在" }, { status: 404 });
    }

    const service = updateService(id, patch);
    if (!service) {
      return NextResponse.json({ error: "服务不存在" }, { status: 404 });
    }
    return NextResponse.json({ service }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    return errorResponse(error);
  }
}

/** 删除服务 */
export async function DELETE(_request: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const { id: rawId } = await context.params;
    const id = parseId(rawId, "服务 ID");
    const removed = deleteService(id);
    if (!removed) {
      return NextResponse.json({ error: "服务不存在" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, id }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    return errorResponse(error);
  }
}
