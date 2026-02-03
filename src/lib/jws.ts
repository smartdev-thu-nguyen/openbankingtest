import crypto from "node:crypto";
import { hsbcConfig } from "./hsbc-config";

function base64urlEncode(input: string | Buffer): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function createDetachedJws(payload: string): Promise<string> {
  const key = crypto.createPrivateKey({
    key: hsbcConfig.signingPrivateKeyPem,
    format: "pem",
  });
  const header = {
    alg: "RS256",
    kid: hsbcConfig.signingKid,
    b64: false,
    crit: ["b64"],
  };
  const headerB64 = base64urlEncode(JSON.stringify(header));
  const payloadB64 = base64urlEncode(payload);
  const signingInput = `${headerB64}.${payloadB64}`;
  const sign = crypto.createSign("RSA-SHA256");
  sign.update(signingInput, "utf8");
  const sig = sign.sign(key);
  const sigB64 = sig
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `${headerB64}..${sigB64}`;
}
