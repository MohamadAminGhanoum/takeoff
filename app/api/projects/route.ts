import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { actorOf } from "@/lib/review/actor";
import { NativeError, listMine, submitNative } from "@/lib/review/native";
import { notifySubmission } from "@/lib/slack-notify";
import { logAudit } from "@/lib/audit";

export async function GET() {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  try {
    return NextResponse.json({ projects: await listMine(actorOf(session)) });
  } catch {
    return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== "object" || parsed === null) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "VALIDATION_ERROR", message: "Body must be a JSON object." }, { status: 400 });
  }

  const me = actorOf(session);
  try {
    const p = await submitNative(me, {
      title: body.title,
      description: body.description,
      codeUrl: body.repoUrl ?? body.codeUrl,
      demoUrl: body.demoUrl,
      hours: body.hours,
    });
    await logAudit(me.id, "project.submit", p.id);
    await notifySubmission(p);
    return NextResponse.json({ success: true, id: p.id }, { status: 201 });
  } catch (e) {
    if (e instanceof NativeError) return NextResponse.json({ error: "VALIDATION_ERROR", message: e.message }, { status: 400 });
    console.error("[api/projects]", e);
    return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}
