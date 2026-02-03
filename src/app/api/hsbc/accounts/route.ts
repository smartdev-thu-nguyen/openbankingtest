import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createHsbcApiClient } from "@/lib/hsbc-http";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("ob_access_token")?.value;
    if (!token) {
      return NextResponse.json(
        { error: "Not authenticated" },
        { status: 401 }
      );
    }
    const client = createHsbcApiClient(token);
    const res = await client.get<{
      Data?: { Account?: Array<{ AccountId: string }> };
    }>("/accounts");
    const accounts = res.data?.Data?.Account ?? [];
    return NextResponse.json({ accounts });
  } catch (e) {
    const message =
      e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
