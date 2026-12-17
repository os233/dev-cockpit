import { NextResponse } from "next/server";
import { createAccount, listAccounts, parseAccountCreate } from "@/lib/accounts";
import { errorResponse, NO_STORE_HEADERS, readJsonObject } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 获取全部 API 额度账户 */
export async function GET(): Promise<NextResponse> {
  try {
    return NextResponse.json(
      { accounts: listAccounts(), server_time: new Date().toISOString() },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    return errorResponse(error);
  }
}

/** 新增 API 账户 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const body = await readJsonObject(request);
    const input = parseAccountCreate(body);
    const account = createAccount(input);
    return NextResponse.json({ account }, { status: 201, headers: NO_STORE_HEADERS });
  } catch (error) {
    return errorResponse(error);
  }
}
