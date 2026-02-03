import https from "node:https";
import path from "node:path";
import fs from "node:fs";

const SANDBOX_DISCOVERY =
  "https://sandbox.ob.hsbcnet.com/.well-known/openid-configuration";
const SANDBOX_API_BASE = "https://sandbox.ob.hsbcnet.com";

export const HSBC_USER_AGENT =
  "OpenBanking-Client/1.0 (AISP; Next.js)";

function getRequiredEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env: ${name}`);
  return v.trim();
}

function loadPem(envKey: string): string {
  const raw = getRequiredEnv(envKey);
  const isPem = raw.includes("-----BEGIN");
  if (isPem) return raw.replace(/\\n/g, "\n");
  const filePath = path.isAbsolute(raw)
    ? raw
    : path.resolve(process.cwd(), raw);
  const content = fs.readFileSync(filePath, "utf8");
  return content.replace(/\r\n/g, "\n").trim();
}

export const hsbcConfig = {
  clientId: getRequiredEnv("HSBC_CLIENT_ID"),
  redirectUri: getRequiredEnv("HSBC_REDIRECT_URI"),
  signingPrivateKeyPem: loadPem("HSBC_SIGNING_PRIVATE_KEY"),
  signingKid: getRequiredEnv("HSBC_SIGNING_KID"),
  transportCertPem: loadPem("HSBC_TRANSPORT_CERT"),
  transportPrivateKeyPem: loadPem("HSBC_TRANSPORT_PRIVATE_KEY"),
  fapiFinancialId: process.env.HSBC_FAPI_FINANCIAL_ID?.trim() ?? "",
  discoveryUrl: SANDBOX_DISCOVERY,
  apiBase: SANDBOX_API_BASE,
};

export function getHttpsAgent(): https.Agent {
  return new https.Agent({
    cert: hsbcConfig.transportCertPem,
    key: hsbcConfig.transportPrivateKeyPem,
    rejectUnauthorized: true,
  });
}
