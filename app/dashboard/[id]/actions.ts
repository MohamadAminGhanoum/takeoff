"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/roles";
import { logAudit } from "@/lib/audit";
import { actorOf } from "@/lib/review/actor";
import { NativeError, castVote, isNativeId } from "@/lib/review/native";
import { decideInSidekick, loadProject } from "@/lib/review/source";
import { notifyDecision, notifyProgress } from "@/lib/slack-notify";
import { postToChannel } from "@/lib/slack";

const str = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);

function back(id: string, kind: "ok" | "err", msg: string): never {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/reviewer");
  revalidatePath(`/dashboard/reviewer/${id}`);
  redirect(`/dashboard/reviewer/${encodeURIComponent(id)}?${kind}=${encodeURIComponent(msg.slice(0, 300))}`);
}

/** Approve or reject the project's current submission. Works for Sidekick and native projects. */
export async function reviewAction(fd: FormData) {
  const session = await requireRole("reviewer");
  const me = actorOf(session);

  const projectId = str(fd, "projectId", 100);
  const decision = str(fd, "decision", 20);
  const feedback = str(fd, "feedback", 2000);
  if (!projectId) redirect("/dashboard/reviewer");
  if (decision !== "approved" && decision !== "rejected") back(projectId, "err", "Pick approve or reject.");

  let message = "";
  let failure = "";

  try {
    if (isNativeId(projectId)) {
      const r = await castVote(projectId, me, decision as "approved" | "rejected", feedback, str(fd, "hours", 10));
      await logAudit(me.id, `review.vote.${decision}`, projectId);
      if (r.decided) {
        await logAudit(me.id, `project.${r.decided}`, projectId);
        await notifyDecision(r.project, r.decided === "approved" ? "approved" : "rejected", me.name, feedback);
        message = `Submission ${r.decided}.`;
      } else {
        await notifyProgress(r.project, r.approvals, r.rejections, r.required, me.name);
        message = `Vote recorded. Approvals ${r.approvals} of ${r.required}, rejections ${r.rejections} of ${r.required}.`;
      }
    } else {
      const project = await loadProject(projectId);
      await decideInSidekick(projectId, decision as "approved" | "rejected");
      await postToChannel(decision === "approved" ? "shipped" : "review", `Project ${project?.title ?? projectId} was ${decision} by ${me.name}.`);
      await logAudit(me.id, `project.${decision}`, projectId);
      message = `Submission ${decision}.`;
    }
  } catch (e) {
    if (e instanceof NativeError) failure = e.message;
    else {
      console.error("[review action]", e);
      failure = "Couldn't save that review. Try again in a moment.";
    }
  }

  if (failure) back(projectId, "err", failure);
  back(projectId, "ok", message);
}
