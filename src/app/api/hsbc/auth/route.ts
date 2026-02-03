import { NextResponse } from "next/server";
import {
  getClientCredentialsToken,
  createAccountAccessConsent,
  buildAuthorizationUrl,
} from "@/lib/oauth";

export async function GET() {
  try {
    const state = crypto.randomUUID();
    const clientToken = await getClientCredentialsToken();
    const consentId = await createAccountAccessConsent(clientToken);
    console.log("consentId", consentId);
    const url = await buildAuthorizationUrl(state, consentId);
    return NextResponse.json({ url, state });
  } catch (e) {
    const err = e as Error & { statusCode?: number; responseBody?: string };
    const message = err instanceof Error ? err.message : "Auth URL build failed";
    const status = err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
    const body: { error: string; details?: string } = { error: message };
    if (err.responseBody) body.details = err.responseBody;
    return NextResponse.json(body, { status });
  }
}
