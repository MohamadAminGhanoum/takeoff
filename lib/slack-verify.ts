import { createHmac, timingSafeEqual } from "crypto";

const MAX_AGE_S = 60 * 5;

/**
 * Checks a request really came from Slack (signing secret, HMAC-SHA256, five minute window).
 * Pass the raw body text, not a parsed one.
 */
export function verifySlackRequest(rawBody: string, headers: Headers): boolean {
  const secret = process.env.SLACK_SIGNING_SECRET;
  const ts = headers.get("x-slack-request-timestamp");
  const sig = headers.get("x-slack-signature");
  if (!secret || !ts || !sig) return false;

  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(ts));
  if (!Number.isFinite(age) || age > MAX_AGE_S) return false;

  const expected = Buffer.from(`v0=${createHmac("sha256", secret).update(`v0:${ts}:${rawBody}`).digest("hex")}`);
  const given = Buffer.from(sig);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
