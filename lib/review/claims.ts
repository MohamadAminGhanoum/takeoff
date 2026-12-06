import { redis } from "../redis";

const KEY = "takeoff:claims";

export type Claim = { by: string; name?: string; at: string };

export async function claimProject(projectId: string, by: string, name?: string): Promise<{ ok: boolean; existing?: Claim }> {
  const claim: Claim = { by, name, at: new Date().toISOString() };
  // HSETNX so two people clicking at once can't both win
  const won = await redis<number>("HSETNX", KEY, projectId, JSON.stringify(claim));
  if (won === 1) return { ok: true };
  const raw = await redis<string | null>("HGET", KEY, projectId);
  try {
    return { ok: false, existing: raw ? (JSON.parse(raw) as Claim) : undefined };
  } catch {
    return { ok: false };
  }
}

export async function releaseClaim(projectId: string) {
  await redis("HDEL", KEY, projectId).catch(() => {});
}

export async function listClaims(): Promise<Record<string, Claim>> {
  const flat = (await redis<string[] | null>("HGETALL", KEY)) ?? [];
  const out: Record<string, Claim> = {};
  for (let i = 0; i < flat.length; i += 2) {
    try {
      out[flat[i]] = JSON.parse(flat[i + 1]) as Claim;
    } catch {
      // skip
    }
  }
  return out;
}
