import { NextRequest, NextResponse } from "next/server";
import { verifySlackRequest } from "@/lib/slack-verify";
import { isReviewerRecord } from "@/lib/reviewers";
import { loadProjects } from "@/lib/review/source";
import { listClaims } from "@/lib/review/claims";
import { buildDigest, siteUrl } from "@/lib/slack-notify";
import { slackLink } from "@/lib/slack";
import { projectStatus } from "@/lib/org/stats";

export const maxDuration = 15;

const say = (text: string, blocks?: unknown[]) =>
  NextResponse.json({ response_type: "ephemeral", text, ...(blocks ? { blocks } : {}) });

/** /takeoff queue | mine | help  (reviewers only, replies only to the person who asked) */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!verifySlackRequest(raw, req.headers)) return new NextResponse("bad signature", { status: 401 });

  const form = new URLSearchParams(raw);
  const userId = form.get("user_id") ?? "";
  const sub = (form.get("text") ?? "").trim().toLowerCase().split(/\s+/)[0] || "help";

  if (!(await isReviewerRecord([userId]).catch(() => false))) {
    return say("This command is for Takeoff reviewers. Ask an org member to add you.");
  }

  if (sub === "queue") {
    const { projects, sidekick, native } = await loadProjects();
    const d = buildDigest(projects);
    const warn = sidekick === "down" && native === "ok" ? "\n_Sidekick is offline, so this shows native submissions only._" : "";
    return say(d.text, [...d.blocks, ...(warn ? [{ type: "context", elements: [{ type: "mrkdwn", text: warn.trim() }] }] : [])]);
  }

  if (sub === "mine") {
    const [claims, { projects }] = await Promise.all([listClaims(), loadProjects()]);
    const mine = projects.filter((p) => claims[p.id]?.by === userId && ["pending", "pending_hq"].includes(projectStatus(p)));
    if (mine.length === 0) return say("You haven't claimed anything that's still waiting.");
    const lines = mine.map((p) => `• ${slackLink(`${siteUrl()}/dashboard/reviewer/${encodeURIComponent(p.id)}`, p.title || "(untitled)")}`);
    return say(`You have ${mine.length} claimed`, [{ type: "section", text: { type: "mrkdwn", text: `*Your claimed projects*\n${lines.join("\n")}` } }]);
  }

  return say("Takeoff commands", [
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*Takeoff commands*\n• \`/takeoff queue\` - what's waiting, oldest first\n• \`/takeoff mine\` - projects you claimed\n• \`/takeoff help\` - this message`,
      },
    },
  ]);
}
