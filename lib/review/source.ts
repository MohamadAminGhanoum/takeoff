/**
 * One place to load and decide projects. Sidekick and the native review system are both
 * queried; if Sidekick is down or not connected, native projects still load and can still be
 * reviewed, which is the redundancy.
 */
import { NextRequest } from "next/server";
import { POST as sidekickRoute } from "@/lib/sidekick/route";
import type { Project, ReviewDecision } from "@/lib/sidekick/types";
import { listNative, getNative, isNativeId } from "./native";

export type SourceState = "ok" | "down";

export async function sidekickCall(action: string, input?: Record<string, unknown>): Promise<unknown> {
  const req = new NextRequest("http://localhost:3000/api/sidekick", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.SIDEKICK_SECRET || ""}`,
    },
    body: JSON.stringify({ action, input }),
  });
  const res = await sidekickRoute(req);
  if (!res.ok) throw new Error(`sidekick ${action} -> ${res.status}`);
  return res.json();
}

const tag = (p: Project, source: "sidekick" | "native"): Project => ({ ...p, source });

export async function loadProjects(): Promise<{
  projects: Project[];
  sidekick: SourceState;
  native: SourceState;
}> {
  const [sk, nat] = await Promise.allSettled([sidekickCall("GET_ALL_PROJECTS"), listNative()]);

  const sidekickList =
    sk.status === "fulfilled" && Array.isArray(sk.value) ? (sk.value as Project[]).map((p) => tag(p, "sidekick")) : null;
  const nativeList = nat.status === "fulfilled" ? nat.value.map((p) => tag(p, "native")) : null;

  const projects = [...(sidekickList ?? []), ...(nativeList ?? [])].filter((p) => p.ships?.length > 0);
  return { projects, sidekick: sidekickList ? "ok" : "down", native: nativeList ? "ok" : "down" };
}

export async function loadProject(id: string): Promise<Project | null> {
  if (isNativeId(id)) {
    try {
      const p = await getNative(id);
      return p ? tag(p, "native") : null;
    } catch {
      return null;
    }
  }
  try {
    const p = (await sidekickCall("GET_PROJECT_BY_ID", { id })) as Project;
    return p && typeof p === "object" ? tag(p, "sidekick") : null;
  } catch {
    return null;
  }
}

/** Sidekick-side decision, kept as it was before the native system existed. */
export async function decideInSidekick(projectId: string, decision: ReviewDecision): Promise<void> {
  const baseUrl = process.env.NEXT_PUBLIC_BACKEND_URL || "https://takeoff.vercel.app";
  const res = await fetch(`${baseUrl}/api/sidekick`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.SIDEKICK_SECRET}` },
    body: JSON.stringify({ action: decision === "approved" ? "APPROVE_PROJECT" : "REJECT_PROJECT", input: { id: projectId } }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Backend returned status code: ${res.status}`);
}
