import "server-only";
import crypto from "node:crypto";
import http2 from "node:http2";

/**
 * Minimal APNs (Apple Push Notification service) sender using token-based auth.
 *
 * Required env (from your Apple Developer account → Keys → an APNs .p8 key):
 *   APNS_KEY        — full contents of the AuthKey_XXXX.p8 (BEGIN PRIVATE KEY…)
 *   APNS_KEY_ID     — the 10-char Key ID
 *   APNS_TEAM_ID    — your 10-char Team ID
 *   APNS_BUNDLE_ID  — the app bundle id (com.mysticaluniverse.app)
 *   APNS_ENV        — "sandbox" (debug builds) or "production"
 *
 * No external dependency: ES256 JWT is signed with node:crypto
 * (`dsaEncoding: "ieee-p1363"` yields the raw r‖s signature JOSE wants), and
 * delivery uses node:http2 (APNs requires HTTP/2).
 */

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

export function apnsConfigured(): boolean {
  return Boolean(process.env.APNS_KEY && process.env.APNS_KEY_ID && process.env.APNS_TEAM_ID && process.env.APNS_BUNDLE_ID);
}

function providerToken(): string {
  const header = base64url(JSON.stringify({ alg: "ES256", kid: process.env.APNS_KEY_ID }));
  const payload = base64url(JSON.stringify({ iss: process.env.APNS_TEAM_ID, iat: Math.floor(Date.now() / 1000) }));
  const signingInput = `${header}.${payload}`;
  const key = (process.env.APNS_KEY ?? "").replace(/\\n/g, "\n");
  const signature = crypto.sign("sha256", Buffer.from(signingInput), { key, dsaEncoding: "ieee-p1363" });
  return `${signingInput}.${base64url(signature)}`;
}

export type PushPayload = { title: string; body: string; badge?: number };

function apnsHost(): string {
  return process.env.APNS_ENV === "production"
    ? "https://api.push.apple.com"
    : "https://api.sandbox.push.apple.com";
}

/** Shared APNs HTTP/2 delivery. Returns tokens APNs rejected as gone. */
async function deliver(
  tokens: string[],
  opts: { topic: string; pushType: "alert" | "voip"; priority: number; body: string },
): Promise<string[]> {
  const jwt = providerToken();
  const client = http2.connect(apnsHost());
  const dead: string[] = [];
  try {
    await Promise.all(
      tokens.map((token) =>
        new Promise<void>((resolve) => {
          const req = client.request({
            ":method": "POST",
            ":path": `/3/device/${token}`,
            authorization: `bearer ${jwt}`,
            "apns-topic": opts.topic,
            "apns-push-type": opts.pushType,
            "apns-priority": String(opts.priority),
          });
          let status = 0;
          let resp = "";
          req.setEncoding("utf8");
          req.on("response", (h) => { status = Number(h[":status"]) || 0; });
          req.on("data", (d) => { resp += d; });
          req.on("end", () => {
            if (status === 410 || resp.includes("BadDeviceToken") || resp.includes("Unregistered")) dead.push(token);
            resolve();
          });
          req.on("error", () => resolve());
          req.end(opts.body);
        }),
      ),
    );
  } finally {
    client.close();
  }
  return dead;
}

/** Send an alert push to many device tokens. */
export async function sendPush(tokens: string[], payload: PushPayload): Promise<string[]> {
  if (!apnsConfigured() || tokens.length === 0) return [];
  const body = JSON.stringify({
    aps: { alert: { title: payload.title, body: payload.body }, sound: "default", badge: payload.badge },
  });
  return deliver(tokens, { topic: process.env.APNS_BUNDLE_ID!, pushType: "alert", priority: 10, body });
}

/**
 * Send a VoIP push (for CallKit incoming calls). Topic is <bundle>.voip and the
 * payload is arbitrary call data the app reads in its PushKit handler. Works
 * with the same token-based APNs key — no separate VoIP certificate needed.
 */
export async function sendVoipPush(tokens: string[], data: Record<string, unknown>): Promise<string[]> {
  if (!apnsConfigured() || tokens.length === 0) return [];
  return deliver(tokens, {
    topic: `${process.env.APNS_BUNDLE_ID}.voip`,
    pushType: "voip",
    priority: 10,
    body: JSON.stringify(data),
  });
}
