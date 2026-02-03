import axios from "axios";
import { hsbcConfig, getHttpsAgent, HSBC_USER_AGENT } from "./hsbc-config";

export interface OpenIDDiscovery {
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri?: string;
  issuer?: string;
}

let cached: OpenIDDiscovery | null = null;

export async function getDiscovery(): Promise<OpenIDDiscovery> {
  if (cached) return cached;
  const res = await axios.get<OpenIDDiscovery>(hsbcConfig.discoveryUrl, {
    httpsAgent: getHttpsAgent(),
    headers: { "User-Agent": HSBC_USER_AGENT },
  });
  cached = res.data;
  return cached;
}
