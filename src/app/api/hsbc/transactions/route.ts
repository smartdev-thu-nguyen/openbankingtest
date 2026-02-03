import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createHsbcApiClient } from "@/lib/hsbc-http";

export async function GET(req: NextRequest) {
  try {
    const accountId = req.nextUrl.searchParams.get("accountId");
    if (!accountId) {
      return NextResponse.json(
        { error: "Missing accountId" },
        { status: 400 }
      );
    }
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
      Data?: {
        Transaction?: Array<{
          BookingDateTime?: string;
          Amount?: string;
          Currency?: string;
          CurrencyExchange?: { InstructedAmount?: { Amount: string; Currency: string } };
          CreditDebitIndicator?: string;
          TransactionInformation?: string;
        }>;
      };
    }>(`/accounts/${encodeURIComponent(accountId)}/transactions`);
    const transactions = res.data?.Data?.Transaction ?? [];
    return NextResponse.json({ transactions });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
