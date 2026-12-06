import { NextRequest, NextResponse } from "next/server";
import { verifySlackRequest } from "@/lib/slack-verify";
import { isReviewerRecord } from "@/lib/reviewers";
import { claimProject } from "@/lib/review/claims";
import { getNative } from "@/lib/review/native";
import { claimedBlocks } from "@/lib/slack-notify";
import { logAudit } from "@/lib/audit";

export const maxDuration = 15;

type Payload = {
  type?: string;
  user?: { id?: string; name?: string; username?: string };
  response_url?: string;
  actions?: { action_id?: string; value?: string }[];
};

/** Button clicks from the review channel. Only "Claim" exists; approving always happens on the site. */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!verifySlackRequest(raw, req.headers)) return new NextResponse("bad signature", { status: 401 });

  let payload: Payload;
  try {
    payload = JSON.parse(new URLSearchParams(raw).get("payload") ?? "") as Payload;
  } catch {
    return new NextResponse("bad payload", { status: 400 });
  }

  const action = payload.actions?.[0];
  const userId = payload.user?.id;
  const reply = async (text: string) => {
    const url = payload.response_url;
    if (!url || !/^https:\/\/hooks\.slack\.com\//.test(url)) return;
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ response_type: "ephemeral", replace_original: false, text }),
    }).catch(() => {});
  };

  if (payload.type !== "block_actions" || action?.action_id !== "claim_review" || !userId || !action.value) {
    return new NextResponse(null, { status: 200 });
  }

  if (!(await isReviewerRecord([userId]).catch(() => false))) {
    await reply("Only Takeoff reviewers can claim a project. Ask an org member to add you.");
    return new NextResponse(null, { status: 200 });
  }

  const project = await getNative(action.value).catch(() => null);
  if (!project) {
    await reply("I couldn't find that project.");
    return new NextResponse(null, { status: 200 });
  }

  const res = await claimProject(project.id, userId, payload.user?.name ?? payload.user?.username);
  if (!res.ok) {
    await reply(res.existing ? `<@${res.existing.by}> already claimed this one.` : "Someone already claimed this one.");
    return new NextResponse(null, { status: 200 });
  }

  await logAudit(userId, "review.claim", project.id);
  const url = payload.response_url;
  if (url && /^https:\/\/hooks\.slack\.com\//.test(url)) {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        replace_original: true,
        text: `${project.title} is being reviewed`,
        blocks: claimedBlocks(project, userId),
      }),
    }).catch(() => {});
  }
  return new NextResponse(null, { status: 200 });
}
