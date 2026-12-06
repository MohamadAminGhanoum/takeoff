"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSignedIn } from "@/lib/roles";
import { logAudit } from "@/lib/audit";
import { AppError, submitApplication } from "@/lib/reviewerApps";
import { notifyApplication } from "@/lib/slack-notify";
import { actorOf } from "@/lib/review/actor";

const str = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);

export async function applyAction(fd: FormData) {
  const session = await requireSignedIn();
  const me = actorOf(session);

  let failure = "";
  try {
    const app = await submitApplication(
      { id: me.id, name: me.name, email: me.email, slackId: me.slackId },
      {
        why: str(fd, "why", 1500),
        experience: str(fd, "experience", 1500),
        hardware: str(fd, "hardware", 800),
        hoursPerWeek: str(fd, "hoursPerWeek", 6),
      }
    );
    await logAudit(me.id, "reviewer.apply", app.id);
    await notifyApplication({ name: app.name, slackId: app.slackId, why: app.why });
  } catch (e) {
    if (e instanceof AppError) failure = e.message;
    else {
      console.error("[apply]", e);
      failure = "Couldn't save your application. Try again in a moment.";
    }
  }

  revalidatePath("/dashboard/apply");
  redirect(failure ? `/dashboard/apply?err=${encodeURIComponent(failure)}` : "/dashboard/apply?ok=1");
}
