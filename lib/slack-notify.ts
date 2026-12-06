/**
 * Everything Takeoff says in Slack, in one place. Every function here is best effort:
 * a Slack outage never breaks a submission or a review, it only shows up in the delivery log.
 */
import { redis } from "./redis";
import {
  actionButton,
  actions,
  context,
  dm,
  escapeSlack,
  header,
  interactivityConfigured,
  linkButton,
  postToChannel,
  section,
  slackLink,
  updateMessage,
  type SlackBlock,
} from "./slack";
import { helpProfileUrl } from "./unifiedhelp";
import { fmtAge } from "./org/format";
import { latestHours, latestSubmitted, projectStatus } from "./org/stats";
import type { Project, ReviewDecision } from "./sidekick/types";

const THREADS = "takeoff:slack:threads";
const SLACK_ID = /^[UW][A-Z0-9]{6,}$/;

export const siteUrl = () =>
  (process.env.NEXT_PUBLIC_SITE_URL || process.env.AUTH_URL || "https://takeoff.vercel.app").replace(/\/+$/, "");

const reviewUrl = (id: string) => `${siteUrl()}/dashboard/reviewer/${encodeURIComponent(id)}`;
const person = (slackId?: string, fallback = "someone") => (slackId && SLACK_ID.test(slackId) ? `<@${slackId}>` : escapeSlack(fallback));
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/* ------------------------------ thread bookkeeping ------------------------------ */

type Thread = { channel: string; ts: string };

async function saveThread(projectId: string, t: Thread) {
  try {
    await redis("HSET", THREADS, projectId, JSON.stringify(t));
  } catch {
    // not fatal
  }
}

async function getThread(projectId: string): Promise<Thread | null> {
  try {
    const raw = await redis<string | null>("HGET", THREADS, projectId);
    return raw ? (JSON.parse(raw) as Thread) : null;
  } catch {
    return null;
  }
}

/* ------------------------------ submissions ------------------------------ */

function submissionBlocks(p: Project, opts: { reship?: boolean; status?: string; claimedBy?: string; withButtons: boolean }): SlackBlock[] {
  const blocks: SlackBlock[] = [
    header(opts.reship ? "Project shipped again" : "New submission"),
    section(`*${slackLink(reviewUrl(p.id), p.title || "(untitled)")}*\n${escapeSlack(clip(p.description || "", 220))}`, [
      `*Author*\n${person(p.authorSlackId ?? p.authorId, p.authorId)}`,
      `*Hours*\n${latestHours(p)}h`,
      `*Repo*\n${p.codeUrl ? slackLink(p.codeUrl, clip(p.codeUrl.replace(/^https:\/\/(www\.)?/, ""), 40)) : "none"}`,
      `*Status*\n${escapeSlack(opts.status ?? "Waiting for review")}`,
    ]),
  ];

  const help = p.authorSlackId || SLACK_ID.test(p.authorId) ? helpProfileUrl(p.authorSlackId ?? p.authorId) : null;
  const bits = [`ID ${escapeSlack(p.id)}`];
  if (opts.claimedBy) bits.push(`Claimed by ${person(opts.claimedBy)}`);
  if (help) bits.push(slackLink(help, "Help history"));
  blocks.push(context(...bits));

  if (opts.withButtons) {
    const buttons: SlackBlock[] = [linkButton("Open review", reviewUrl(p.id), "primary")];
    if (interactivityConfigured() && p.source === "native") buttons.push(actionButton("Claim", "claim_review", p.id));
    blocks.push(actions(...buttons));
  }
  return blocks;
}

export async function notifySubmission(p: Project, reship = false): Promise<void> {
  try {
    const res = await postToChannel("review", `${reship ? "Project shipped again" : "New submission"}: ${p.title}`, false, {
      blocks: submissionBlocks(p, { reship, withButtons: true }),
    });
    if (res.ok && res.ts && res.channel) await saveThread(p.id, { channel: res.channel, ts: res.ts });
  } catch (e) {
    console.error("notifySubmission", e);
  }
}

/** Rebuild the original message after someone claims the project. Used by the interactivity route. */
export function claimedBlocks(p: Project, claimedBy: string): SlackBlock[] {
  return submissionBlocks(p, { status: "Being reviewed", claimedBy, withButtons: true });
}

export async function notifyProgress(p: Project, approvals: number, rejections: number, required: number, byName: string): Promise<void> {
  try {
    const t = await getThread(p.id);
    if (!t) return;
    await postToChannel(
      "review",
      `${byName} voted. Approvals ${approvals} of ${required}, rejections ${rejections} of ${required}.`,
      false,
      { threadTs: t.ts }
    );
  } catch (e) {
    console.error("notifyProgress", e);
  }
}

export async function notifyDecision(p: Project, decision: ReviewDecision, byName: string, feedback: string): Promise<void> {
  try {
    const verdict = decision === "approved" ? "Approved" : "Rejected";
    const t = await getThread(p.id);

    if (t) {
      await updateMessage(
        "review",
        t.channel,
        t.ts,
        `${verdict}: ${p.title}`,
        submissionBlocks(p, { status: `${verdict} by ${byName}`, withButtons: false })
      );
      if (feedback) {
        await postToChannel("review", `${verdict} by ${byName}. ${feedback}`, false, { threadTs: t.ts });
      }
    } else {
      await postToChannel("review", `${p.title} was ${decision} by ${byName}.`);
    }

    const slackId = p.authorSlackId ?? (SLACK_ID.test(p.authorId) ? p.authorId : undefined);
    if (slackId) {
      const lines =
        decision === "approved"
          ? [`*Your project ${slackLink(`${siteUrl()}/dashboard/${encodeURIComponent(p.id)}`, p.title)} was approved.* Nice work.`]
          : [
              `*Your project ${slackLink(`${siteUrl()}/dashboard/${encodeURIComponent(p.id)}`, p.title)} needs changes.*`,
              feedback ? `Reviewer feedback:\n>${escapeSlack(clip(feedback, 800)).replace(/\n/g, "\n>")}` : "",
              "You can fix it and ship it again from your dashboard.",
            ];
      await dm("review", slackId, `Your project ${escapeSlack(p.title)} was ${decision}.`, {
        raw: true,
        blocks: [section(lines.filter(Boolean).join("\n"))],
      });
    }

    if (decision === "approved") {
      await postToChannel("shipped", `${escapeSlack(p.title)} was approved (${latestHours(p)}h).`, false, {
        raw: true,
        blocks: [section(`:airplane: *${slackLink(`${siteUrl()}/dashboard/${encodeURIComponent(p.id)}`, p.title)}* by ${person(slackId, "a builder")} was approved.`)],
      });
    }
  } catch (e) {
    console.error("notifyDecision", e);
  }
}

/* ------------------------------ reviewer applications ------------------------------ */

export async function notifyApplication(a: { name: string; slackId?: string; why: string }): Promise<void> {
  try {
    await postToChannel("review", `New reviewer application from ${escapeSlack(a.name)}`, false, {
      raw: true,
      blocks: [
        header("New reviewer application"),
        section(`${person(a.slackId, a.name)} wants to review.\n>${escapeSlack(clip(a.why, 300)).replace(/\n/g, "\n>")}`),
        actions(linkButton("Open applications", `${siteUrl()}/dashboard/org?tab=applications`, "primary")),
      ],
    });
  } catch (e) {
    console.error("notifyApplication", e);
  }
}

export async function notifyApplicationResult(slackId: string | undefined, accepted: boolean, note: string): Promise<void> {
  if (!slackId || !SLACK_ID.test(slackId)) return;
  try {
    const text = accepted
      ? `*You're now a Takeoff reviewer.* Open the ${slackLink(`${siteUrl()}/dashboard/reviewer`, "reviewer dashboard")} to start.`
      : `*Your reviewer application wasn't accepted this time.*`;
    await dm("review", slackId, accepted ? "You're now a Takeoff reviewer." : "Your reviewer application wasn't accepted.", {
      raw: true,
      blocks: [section(text + (note ? `\n>${escapeSlack(clip(note, 600)).replace(/\n/g, "\n>")}` : ""))],
    });
  } catch (e) {
    console.error("notifyApplicationResult", e);
  }
}

/* ------------------------------ digest ------------------------------ */

export function buildDigest(projects: Project[], now = new Date()): { text: string; blocks: SlackBlock[] } {
  const waiting = projects
    .filter((p) => {
      const s = projectStatus(p);
      return s === "pending" || s === "pending_hq";
    })
    .sort((a, b) => (Date.parse(latestSubmitted(a)) || 0) - (Date.parse(latestSubmitted(b)) || 0));

  const text = `Review queue: ${waiting.length} waiting`;
  if (waiting.length === 0) {
    return { text, blocks: [header("Review queue"), section("Nothing is waiting. The queue is clear.")] };
  }
  const lines = waiting
    .slice(0, 8)
    .map((p) => `• ${slackLink(reviewUrl(p.id), clip(p.title || "(untitled)", 50))} · ${latestHours(p)}h · waiting ${fmtAge(latestSubmitted(p), now) || "just now"}`);
  return {
    text,
    blocks: [
      header(`Review queue: ${waiting.length} waiting`),
      section(lines.join("\n")),
      ...(waiting.length > 8 ? [context(`and ${waiting.length - 8} more`)] : []),
      actions(linkButton("Open the queue", `${siteUrl()}/dashboard/reviewer`, "primary")),
    ],
  };
}

export async function postDigest(projects: Project[]) {
  const d = buildDigest(projects);
  return postToChannel("review", d.text, false, { raw: true, blocks: d.blocks });
}
