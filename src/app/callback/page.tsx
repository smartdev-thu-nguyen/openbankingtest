import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { exchangeCodeForToken } from "@/lib/oauth";

export default async function CallbackPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; state?: string; error?: string }>;
}) {
  const params = await searchParams;
  const error = params.error;
  if (error) {
    redirect(`/?error=${encodeURIComponent(error)}`);
  }
  const code = params.code;
  if (!code) {
    redirect("/?error=missing_code");
  }
  try {
    const tokenResponse = await exchangeCodeForToken(code);
    const cookieStore = await cookies();
    cookieStore.set("ob_access_token", tokenResponse.access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 3600,
      path: "/",
    });
  } catch (_e) {
    redirect("/?error=token_exchange_failed");
  }
  redirect("/");
}
