import * as jose from "jose";
import qs from "qs";
import axios from "axios";
import { getDiscovery } from "./oidc";
import { hsbcConfig, HSBC_USER_AGENT } from "./hsbc-config";
import { getHttpsAgent } from "./hsbc-config";

const AIS_SCOPE = "openid accounts";
const CLIENT_CREDENTIALS_SCOPE = "accounts";
const RESPONSE_TYPE = "code id_token";
const REQUEST_AUD = "https://secure.sandbox.ob.hsbcnet.com";

export async function getClientCredentialsToken(): Promise<string> {
  const discovery = await getDiscovery();
  const now = Math.floor(Date.now() / 1000);
  const clientJwt = await createClientAssertion(discovery.token_endpoint, now);
  const body = qs.stringify({
    grant_type: "client_credentials",
    scope: CLIENT_CREDENTIALS_SCOPE,
    client_id: hsbcConfig.clientId,
    client_assertion_type:
      "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
    client_assertion: clientJwt,
  });
  const https = await import("node:https");
  const agent = (await import("./hsbc-config")).getHttpsAgent();
  return new Promise((resolve, reject) => {
    const u = new URL(discovery.token_endpoint);
    const req = https.request(
      {
        hostname: u.hostname,
        port: u.port || 443,
        path: u.pathname + u.search,
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Content-Length": Buffer.byteLength(body),
          "User-Agent": HSBC_USER_AGENT,
        },
        agent,
      },
      (res) => {
        let data = "";
        res.on("data", (ch) => (data += ch));
        res.on("end", () => {
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
            try {
              const json = JSON.parse(data) as { access_token?: string };
              if (json.access_token) resolve(json.access_token);
              else reject(new Error("No access_token: " + data));
            } catch {
              reject(new Error("Token parse error: " + data));
            }
          } else {
            const err = new Error("Token request failed: " + data) as Error & { statusCode?: number; responseBody?: string };
            err.statusCode = res.statusCode ?? 0;
            err.responseBody = data;
            reject(err);
          }
        });
      }
    );
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

const CONSENT_URL_SECURE =
  "https://secure.sandbox.ob.hsbcnet.com/obie/open-banking/v4.0/aisp/account-access-consents";

export async function createAccountAccessConsent(
  clientCredentialsToken: string
): Promise<string> {
  const now = new Date();
  const body = {
    Data: {
      Permissions: [
        "ReadAccountsBasic",
        "ReadAccountsDetail",
        "ReadBalances",
        "ReadBeneficiariesBasic",
        "ReadBeneficiariesDetail",
        "ReadDirectDebits",
        "ReadPAN",
        "ReadParty",
        "ReadProducts",
        "ReadScheduledPaymentsBasic",
        "ReadScheduledPaymentsDetail",
        "ReadStandingOrdersBasic",
        "ReadStandingOrdersDetail",
        "ReadTransactionsBasic",
        "ReadTransactionsCredits",
        "ReadTransactionsDebits",
        "ReadTransactionsDetail"
      ],
      ExpirationDateTime: "2030-12-31T23:59:59+00:00",
      TransactionFromDateTime: "2010-01-01T00:00:00+00:00",
      TransactionToDateTime: "2030-12-31T23:59:59+00:00",
    },
    Risk: {},
  };
  try {
    const res = await axios.post<{
      Data?: { ConsentId?: string };
    }>(CONSENT_URL_SECURE, body, {
      httpsAgent: getHttpsAgent(),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${clientCredentialsToken}`,
        "x-fapi-auth-date": now.toUTCString(),
        "x-fapi-customer-ip-address": "127.0.0.1",
        "x-fapi-interaction-id": crypto.randomUUID(),
        "x-customer-user-agent": HSBC_USER_AGENT,
      },
    });
    const consentId = res.data?.Data?.ConsentId;
    if (!consentId) {
      throw new Error("No ConsentId in create consent response");
    }
    return consentId;
  } catch (err: unknown) {
    const ax = err as { response?: { status?: number; data?: unknown } };
    if (ax.response) {
      const e = new Error("Consent request failed: " + JSON.stringify(ax.response.data)) as Error & { statusCode?: number; responseBody?: string };
      e.statusCode = ax.response.status;
      e.responseBody = typeof ax.response.data === "string" ? ax.response.data : JSON.stringify(ax.response.data);
      throw e;
    }
    throw err;
  }
}

export async function buildAuthorizationUrl(
  state: string,
  consentId: string
): Promise<string> {
  const discovery = await getDiscovery();

  const nonce = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1000);

  const requestPayload = {
    iss: hsbcConfig.clientId,
    aud: "https://secure.sandbox.ob.hsbcnet.com", // MUST match exactly
    response_type: "code id_token",
    client_id: hsbcConfig.clientId,
    redirect_uri: hsbcConfig.redirectUri,
    scope: "openid accounts",
    state,
    nonce,

    // Recommended by OBIE / FAPI
    jti: crypto.randomUUID(),
    exp: now + 300, // HSBC prefers short lifetime
    nbf: now - 5,

    // Strong Customer Authentication
    acr: {
      values: ["urn:openbanking:psd2:sca"],
    },

    // Bind consent intent
    claims: {
      userinfo: {
        openbanking_intent_id: {
          value: consentId,
          essential: true,
        },
      },
      id_token: {
        openbanking_intent_id: {
          value: consentId,
          essential: true,
        },
      },
    },
  };

  // Import signing key (Signing certificate private key)
  const signingKey = await jose.importPKCS8(
    hsbcConfig.signingPrivateKeyPem,
    "PS256"
  );

  const requestJwt = await new jose.SignJWT(requestPayload)
    .setProtectedHeader({
      alg: "PS256",
      kid: hsbcConfig.signingKid,
      typ: "JWT",
    })
    .sign(signingKey);

  // HSBC prefers standard URLSearchParams encoding
  const params = new URLSearchParams({
    client_id: hsbcConfig.clientId,
    request: requestJwt,
  });

  return `${discovery.authorization_endpoint}?${params.toString()}`;
}

export async function exchangeCodeForToken(code: string): Promise<{
  access_token: string;
  token_type: string;
  expires_in?: number;
}> {
  const discovery = await getDiscovery();
  const now = Math.floor(Date.now() / 1000);
  const clientJwt = await createClientAssertion(discovery.token_endpoint, now);
  const body = qs.stringify({
    grant_type: "authorization_code",
    code,
    redirect_uri: hsbcConfig.redirectUri,
    client_id: hsbcConfig.clientId,
    client_assertion_type:
      "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
    client_assertion: clientJwt,
  });
  const https = await import("node:https");
  const agent = (await import("./hsbc-config")).getHttpsAgent();
  return new Promise((resolve, reject) => {
    const u = new URL(discovery.token_endpoint);
    const req = https.request(
      {
        hostname: u.hostname,
        port: u.port || 443,
        path: u.pathname + u.search,
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Content-Length": Buffer.byteLength(body),
          "User-Agent": HSBC_USER_AGENT,
        },
        agent,
      },
      (res) => {
        let data = "";
        res.on("data", (ch) => (data += ch));
        res.on("end", () => {
          try {
            const json = JSON.parse(data) as {
              access_token: string;
              token_type: string;
              expires_in?: number;
            };
            if (json.access_token) resolve(json);
            else reject(new Error("No access_token in response: " + data));
          } catch (parseError) {
            reject(new Error("Token response parse error: " + data));
          }
        });
      }
    );
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

async function createClientAssertion(
  tokenEndpoint: string,
  now: number
): Promise<string> {
  const key = await jose.importPKCS8(
    hsbcConfig.signingPrivateKeyPem,
    "PS256"
  );
  return new jose.SignJWT({})
    .setProtectedHeader({ alg: "PS256", kid: hsbcConfig.signingKid })
    .setIssuer(hsbcConfig.clientId)
    .setSubject(hsbcConfig.clientId)
    .setAudience(tokenEndpoint)
    .setJti(crypto.randomUUID())
    .setIssuedAt(now)
    .setExpirationTime(now + 300)
    .sign(key);
}
