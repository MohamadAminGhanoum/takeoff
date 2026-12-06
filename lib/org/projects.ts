import { loadProjects } from "@/lib/review/source";
import type { Project } from "@/lib/sidekick/types";

/** Every submitted project from Sidekick and the native review system. `ok` is false only when neither could be read. */
export async function fetchProjects(): Promise<{ ok: boolean; projects: Project[]; sidekick: "ok" | "down"; native: "ok" | "down" }> {
  try {
    const r = await loadProjects();
    return { ok: r.sidekick === "ok" || r.native === "ok", projects: r.projects, sidekick: r.sidekick, native: r.native };
  } catch {
    return { ok: false, projects: [], sidekick: "down", native: "down" };
  }
}
