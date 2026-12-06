import { redis } from "./redis";

export type Bot = "announcement" | "help" | "review" | "shipped";
export const BOTS: Bot[] = ["announcement", "help", "review", "shipped"];

export const BOT_LABEL: Record<Bot, string> = {
  announcement: "Announcements",
  help: "Help",
  review: "Review",
  shipped: "Shipped",
};

const TOKEN: Record<Bot, string | undefined> = {
  announcement: process.env.SLACK_BOT_TOKEN_ANNOUNCEMENT,
  help: process.env.SLACK_BOT_TOKEN_HELP,
  review: process.env.SLACK_BOT_TOKEN_REVIEW,
  shipped: process.env.SLACK_BOT_TOKEN_SHIPPED,
};

const CHANNEL: Record<Bot, string | undefined> = {
  announcement: process.env.SLACK_CHANNEL_ID_ANNOUNCEMENT,
  help: process.env.SLACK_CHANNEL_ID_HELP,
  review: process.env.SLACK_CHANNEL_ID_REVIEW,
  shipped: process.env.SLACK_CHANNEL_ID_SHIPPED,
};

/** True when slash commands and buttons can be verified (SLACK_SIGNING_SECRET is set). */
export const interactivityConfigured = () => !!process.env.SLACK_SIGNING_SECRET;

export function botStatus() {
  return BOTS.map((bot) => ({ bot, token: !!TOKEN[bot], channel: !!CHANNEL[bot] }));
}

export const botConfigured = (bot: Bot) => !!TOKEN[bot];
export const channelId = (bot: Bot) => CHANNEL[bot];

export const escapeSlack = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A Slack mrkdwn link. Both parts are escaped, and the URL must be http(s). */
export function slackLink(url: string, label: string): string {
  if (!/^https?:\/\//i.test(url)) return escapeSlack(label);
  return `<${url.replace(/[<>|\s]/g, encodeURIComponent)}|${escapeSlack(label).replace(/\|/g, "/")}>`;
}

export type SlackBlock = Record<string, unknown>;
export type SlackResp = { ok: boolean; error?: string; ts?: string; channel?: string; [k: string]: unknown };

/* ------------------------------ delivery log ------------------------------ */

const LOG_KEY = "takeoff:slack:log";

export type SlackLogEntry = {
  at: string;
  bot: Bot;
  method: string;
  ok: boolean;
  error?: string;
  target?: string;
  attempts: number;
};

async function logDelivery(entry: SlackLogEntry) {
  try {
    await redis("LPUSH", LOG_KEY, JSON.stringify(entry));
    await redis("LTRIM", LOG_KEY, 0, 99);
  } catch {
    // the log is best effort
  }
}

export async function listSlackLog(limit = 30): Promise<SlackLogEntry[]> {
  try {
    const rows = (await redis<string[] | null>("LRANGE", LOG_KEY, 0, limit - 1)) ?? [];
    const out: SlackLogEntry[] = [];
    for (const r of rows) {
      try {
        out.push(JSON.parse(r) as SlackLogEntry);
      } catch {
        // skip a bad row
      }
    }
    return out;
  } catch {
    return [];
  }
}

/* ------------------------------ core call ------------------------------ */

const TIMEOUT_MS = 8_000;
const MAX_ATTEMPTS = 3;
const MAX_WAIT_MS = 4_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Methods that are safe to repeat (a retried chat.postMessage could double post after a timeout). */
const IDEMPOTENT = new Set(["auth.test", "users.lookupByEmail", "chat.update", "conversations.open", "reactions.add"]);

async function call(
  bot: Bot,
  method: string,
  body: Record<string, unknown>,
  target?: string
): Promise<SlackResp> {
  const token = TOKEN[bot];
  if (!token) return { ok: false, error: "missing_token" };

  let last: SlackResp = { ok: false, error: "network_error" };
  let attempts = 0;

  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    attempts = i + 1;
    let waitMs = 0;
    try {
      const res = await fetch(`https://slack.com/api/${method}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json; charset=utf-8",
        },
        body: JSON.stringify(body),
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });

      if (res.status === 429) {
        const retryAfter = Number(res.headers.get("retry-after"));
        waitMs = Math.min(MAX_WAIT_MS, (Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 1) * 1000);
        last = { ok: false, error: "rate_limited" };
      } else if (res.status >= 500) {
        waitMs = 400 * 2 ** i;
        last = { ok: false, error: `http_${res.status}` };
      } else {
        last = (await res.json()) as SlackResp;
        if (last.ok || last.error !== "ratelimited") break;
        waitMs = 1000;
      }
    } catch (e) {
      const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
      last = { ok: false, error: timedOut ? "timeout" : "network_error" };
      // A timed-out post may still have gone through, so only repeat calls that are safe to repeat.
      if (!IDEMPOTENT.has(method)) break;
      waitMs = 400 * 2 ** i;
    }
    if (i < MAX_ATTEMPTS - 1 && waitMs > 0) await sleep(waitMs);
    else break;
  }

  if (method !== "auth.test" || !last.ok) {
    await logDelivery({ at: new Date().toISOString(), bot, method, ok: !!last.ok, error: last.error, target, attempts });
  }
  return last;
}

/* ------------------------------ messages ------------------------------ */

export type PostOptions = {
  /** Block Kit blocks. `text` is still sent as the notification fallback. */
  blocks?: SlackBlock[];
  /** Reply inside a thread. */
  threadTs?: string;
  /** Skip escaping when the caller already built safe mrkdwn. */
  raw?: boolean;
};

export async function postToChannel(bot: Bot, text: string, ping = false, opts: PostOptions = {}) {
  const channel = CHANNEL[bot];
  if (!channel) return { ok: false, error: "missing_channel" } as SlackResp;
  const safe = opts.raw ? text : escapeSlack(text);
  return call(
    bot,
    "chat.postMessage",
    {
      channel,
      text: (ping ? "<!channel> " : "") + safe,
      unfurl_links: false,
      unfurl_media: false,
      ...(opts.blocks ? { blocks: opts.blocks } : {}),
      ...(opts.threadTs ? { thread_ts: opts.threadTs } : {}),
    },
    channel
  );
}

export async function dm(bot: Bot, slackId: string, text: string, opts: PostOptions = {}) {
  return call(
    bot,
    "chat.postMessage",
    {
      channel: slackId,
      text: opts.raw ? text : escapeSlack(text),
      unfurl_links: false,
      ...(opts.blocks ? { blocks: opts.blocks } : {}),
    },
    slackId
  );
}

/** Edit a message the bot posted earlier, for example to show a decision and drop its buttons. */
export async function updateMessage(
  bot: Bot,
  channel: string,
  ts: string,
  text: string,
  blocks?: SlackBlock[]
) {
  return call(bot, "chat.update", { channel, ts, text, ...(blocks ? { blocks } : {}) }, channel);
}

export async function testBot(bot: Bot) {
  return call(bot, "auth.test", {});
}

export async function lookupSlackIdByEmail(email: string) {
  const token = TOKEN.review ?? TOKEN.help ?? TOKEN.announcement;
  if (!token) return null;
  try {
    const res = await fetch("https://slack.com/api/users.lookupByEmail", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ email }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const j = (await res.json()) as { ok: boolean; user?: { id: string; real_name?: string } };
    return j.ok && j.user ? { id: j.user.id, name: j.user.real_name } : null;
  } catch {
    return null;
  }
}

/* ------------------------------ block helpers ------------------------------ */

export const header = (text: string): SlackBlock => ({
  type: "header",
  text: { type: "plain_text", text: text.slice(0, 150), emoji: true },
});

/** `mrkdwn` must already be safe (use escapeSlack and slackLink when building it). */
export const section = (mrkdwn: string, fields?: string[]): SlackBlock => ({
  type: "section",
  text: { type: "mrkdwn", text: mrkdwn.slice(0, 3000) },
  ...(fields ? { fields: fields.slice(0, 10).map((f) => ({ type: "mrkdwn", text: f.slice(0, 2000) })) } : {}),
});

export const context = (...mrkdwn: string[]): SlackBlock => ({
  type: "context",
  elements: mrkdwn.slice(0, 10).map((t) => ({ type: "mrkdwn", text: t.slice(0, 2000) })),
});

export const divider = (): SlackBlock => ({ type: "divider" });

export const linkButton = (label: string, url: string, style?: "primary" | "danger"): SlackBlock => ({
  type: "button",
  text: { type: "plain_text", text: label.slice(0, 75) },
  url,
  ...(style ? { style } : {}),
});

export const actionButton = (label: string, actionId: string, value: string, style?: "primary" | "danger"): SlackBlock => ({
  type: "button",
  text: { type: "plain_text", text: label.slice(0, 75) },
  action_id: actionId,
  value: value.slice(0, 1900),
  ...(style ? { style } : {}),
});

export const actions = (...elements: SlackBlock[]): SlackBlock => ({ type: "actions", elements: elements.slice(0, 5) });
