"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/roles";
import { logAudit } from "@/lib/audit";
import { getSettings, saveSettings } from "@/lib/settings";
import { actorOf } from "@/lib/review/actor";
import { NativeError, forceDecide, isNativeId } from "@/lib/review/native";
import { loadProjects } from "@/lib/review/source";
import { notifyDecision, postDigest } from "@/lib/slack-notify";

function back(kind: "ok" | "err", msg: string): never {
  revalidatePath("/dashboard/admin");
  revalidatePath("/dashboard/reviewer");
  redirect(`/dashboard/admin?${kind}=${encodeURIComponent(msg.slice(0, 300))}`);
}

const str = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);

export async function controlsAction(fd: FormData) {
  const session = await requireRole("org");
  const required = Number.parseInt(str(fd, "reviewsRequired", 2), 10);
  if (!Number.isFinite(required) || required < 1 || required > 3) back("err", "Reviews required must be 1, 2 or 3.");

  let failed = false;
  try {
    const current = await getSettings();
    const next = {
      ...current,
      submissionsOpen: fd.get("submissionsOpen") === "on",
      reviewerAppsOpen: fd.get("reviewerAppsOpen") === "on",
      reviewsRequired: required,
      banner: str(fd, "banner", 200),
    };
    await saveSettings(next);
    await logAudit(session.user.id, "settings.save", JSON.stringify(next));
  } catch (e) {
    console.error("controlsAction", e);
    failed = true;
  }
  if (failed) back("err", "Couldn't save the controls. Is Redis up?");
  revalidatePath("/");
  back("ok", "Controls saved.");
}

/** One button: stop new submissions right now, or reopen them. */
export async function toggleSubmissionsAction() {
  const session = await requireRole("org");
  let msg = "";
  let failed = false;
  try {
    const current = await getSettings();
    const open = !current.submissionsOpen;
    await saveSettings({ ...current, submissionsOpen: open });
    await logAudit(session.user.id, open ? "admin.reopen" : "admin.lockdown", "submissions");
    msg = open ? "Submissions are open again." : "Submissions are closed.";
  } catch (e) {
    console.error("toggleSubmissionsAction", e);
    failed = true;
  }
  if (failed) back("err", "Couldn't change submissions. Is Redis up?");
  revalidatePath("/");
  back("ok", msg);
}

export async function digestAction() {
  const session = await requireRole("org");
  const { projects } = await loadProjects();
  const r = await postDigest(projects);
  if (!r.ok) back("err", `Slack said: ${r.error ?? "unknown error"}`);
  await logAudit(session.user.id, "slack.digest", `${projects.length} projects`);
  back("ok", "Queue digest posted.");
}

/** Org override for a native project that is stuck, for example a 1-1 split with no third reviewer. */
export async function overrideAction(fd: FormData) {
  const session = await requireRole("org");
  const me = actorOf(session);
  const id = str(fd, "projectId", 100);
  const decision = str(fd, "decision", 20);
  const feedback = str(fd, "feedback", 2000);
  if (!isNativeId(id)) back("err", "Pick a native project from the list.");
  if (decision !== "approved" && decision !== "rejected") back("err", "Pick approve or reject.");

  let msg = "";
  let failure = "";
  try {
    const r = await forceDecide(id, me, decision as "approved" | "rejected", feedback);
    await logAudit(me.id, `admin.override.${decision}`, id);
    await notifyDecision(r.project, decision as "approved" | "rejected", `${me.name} (org)`, feedback);
    msg = `Forced ${decision}.`;
  } catch (e) {
    if (e instanceof NativeError) failure = e.message;
    else {
      console.error("overrideAction", e);
      failure = "Couldn't apply the override.";
    }
  }
  if (failure) back("err", failure);
  back("ok", msg);
}
