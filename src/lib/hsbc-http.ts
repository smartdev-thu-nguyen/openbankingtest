import axios, { type AxiosInstance } from "axios";
import { getHttpsAgent, HSBC_USER_AGENT, hsbcConfig } from "./hsbc-config";
import { createDetachedJws } from "./jws";

export interface HsbcApiClientOptions {
  /** Skip x-jws-signature (e.g. Create Consent does not expect it) */
  skipJws?: boolean;
}

const AISP_BASE =
  "https://sandbox.ob.hsbcnet.com/mock/obie/open-banking/v4.0/aisp";

export function createHsbcApiClient(
  accessToken: string,
  options: HsbcApiClientOptions = {}
): AxiosInstance {
  const { skipJws = true } = options;
  const agent = getHttpsAgent();
  const client = axios.create({
    httpsAgent: agent,
    baseURL: AISP_BASE,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "x-customer-user-agent": HSBC_USER_AGENT,
    },
  });

  client.interceptors.request.use(async (config) => {
    const now = new Date();
    config.headers["x-fapi-auth-date"] = now.toUTCString();
    config.headers["x-fapi-customer-ip-address"] = "127.0.0.1";
    config.headers["x-fapi-interaction-id"] = crypto.randomUUID();
    if (hsbcConfig.fapiFinancialId) {
      config.headers["x-fapi-financial-id"] = hsbcConfig.fapiFinancialId;
    }
    if (!skipJws) {
      const body =
        config.data !== undefined && config.data !== ""
          ? typeof config.data === "string"
            ? config.data
            : JSON.stringify(config.data)
          : "";
      const signature = await createDetachedJws(body);
      config.headers["x-jws-signature"] = signature;
    }
    return config;
  });

  return client;
}
