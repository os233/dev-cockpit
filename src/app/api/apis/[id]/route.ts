import { NextResponse } from "next/server";
import {
  createAccount,
  deleteAccount,
  getAccount,
  parseAccountPatch,
  updateAccount,
} from "@/lib/accounts";
import { errorResponse, NO_STORE_HEADERS, parseId, readJsonObject } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

/** 更新账户（支持只传 remaining_balance 做快速余额更新） */
export async function PATCH(request: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const { id: rawId } = await context.params;
    const id = parseId(rawId, "账户 ID");
    const body = await readJsonObject(request);
    const patch = parseAccountPatch(body);

    if (!getAccount(id)) {
      return NextResponse.json({ error: "API 账户不存在" }, { status: 404 });
    }

    const account = updateAccount(id, patch);
    if (!account) {
      return NextResponse.json({ error: "API 账户不存在" }, { status: 404 });
    }
    return NextResponse.json({ account }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    return errorResponse(error);
  }
}

/** 删除账户 */
export async function DELETE(_request: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const { id: rawId } = await context.params;
    const id = parseId(rawId, "账户 ID");
    const removed = deleteAccount(id);
    if (!removed) {
      return NextResponse.json({ error: "API 账户不存在" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, id }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    return errorResponse(error);
  }
}
