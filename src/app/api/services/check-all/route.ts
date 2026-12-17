import { NextResponse } from "next/server";
import { errorResponse, NO_STORE_HEADERS } from "@/lib/http";
import { checkAllServices } from "@/lib/probe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 立即检测全部服务 */
export async function POST(): Promise<NextResponse> {
  try {
    const result = await checkAllServices();
    return NextResponse.json(result, { headers: NO_STORE_HEADERS });
  } catch (error) {
    return errorResponse(error);
  }
}
