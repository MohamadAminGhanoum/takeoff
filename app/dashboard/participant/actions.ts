"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSignedIn } from "@/lib/roles";
import { logAudit } from "@/lib/audit";
import { actorOf } from "@/lib/review/actor";
import { NativeError, reshipNative, submitNative } from "@/lib/review/native";
import { notifySubmission } from "@/lib/slack-notify";

const str = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);

export async function submitProjectAction(fd: FormData) {
  const session = await requireSignedIn();
  const me = actorOf(session);

  let id = "";
  let failure = "";
  try {
    const p = await submitNative(me, {
      title: str(fd, "title", 120),
      description: str(fd, "description", 4000),
      codeUrl: str(fd, "repoUrl", 300),
      demoUrl: str(fd, "demoUrl", 300),
      hours: str(fd, "hours", 10),
    });
    id = p.id;
    await logAudit(me.id, "project.submit", p.id);
    await notifySubmission(p);
  } catch (e) {
    if (e instanceof NativeError) failure = e.message;
    else {
      console.error("[submit]", e);
      failure = "Couldn't save your project. Try again in a moment.";
    }
  }

  revalidatePath("/dashboard/participant");
  revalidatePath("/dashboard/reviewer");
  if (failure) redirect(`/dashboard/participant/submit?err=${encodeURIComponent(failure)}`);
  redirect(`/dashboard/participant?ok=${encodeURIComponent("Submitted. A reviewer will pick it up.")}&id=${id}`);
}

export async function reshipAction(fd: FormData) {
  const session = await requireSignedIn();
  const me = actorOf(session);
  const id = str(fd, "projectId", 100);

  let failure = "";
  try {
    const p = await reshipNative(id, me, str(fd, "hours", 10), str(fd, "note", 1000));
    await logAudit(me.id, "project.reship", id);
    await notifySubmission(p, true);
  } catch (e) {
    if (e instanceof NativeError) failure = e.message;
    else {
      console.error("[reship]", e);
      failure = "Couldn't ship it again. Try again in a moment.";
    }
  }

  revalidatePath("/dashboard/participant");
  revalidatePath(`/dashboard/${id}`);
  revalidatePath("/dashboard/reviewer");
  redirect(`/dashboard/${encodeURIComponent(id)}?${failure ? `err=${encodeURIComponent(failure)}` : `ok=${encodeURIComponent("Shipped again.")}`}`);
}
