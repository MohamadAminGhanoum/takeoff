import { redis } from "./redis";

const KEY = "takeoff:settings";

export type Settings = {
  rsvpCount: number;
  submissionsOpen: boolean;
  banner: string;
  /** Votes one side needs before a native ship is decided (1 to 3). */
  reviewsRequired: number;
  reviewerAppsOpen: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  rsvpCount: 49,
  submissionsOpen: true,
  banner: "",
  reviewsRequired: 1,
  reviewerAppsOpen: true,
};

export async function getSettings(): Promise<Settings> {
  try {
    const flat = (await redis<string[] | null>("HGETALL", KEY)) ?? [];
    const m: Record<string, string> = {};
    for (let i = 0; i < flat.length; i += 2) m[flat[i]] = flat[i + 1];
    const n = m.rsvpCount !== undefined ? Number(m.rsvpCount) : NaN;
    const req = m.reviewsRequired !== undefined ? Math.floor(Number(m.reviewsRequired)) : NaN;
    return {
      rsvpCount: Number.isFinite(n) ? n : DEFAULT_SETTINGS.rsvpCount,
      submissionsOpen: m.submissionsOpen !== "0",
      banner: m.banner ?? "",
      reviewsRequired: Number.isFinite(req) ? Math.min(3, Math.max(1, req)) : DEFAULT_SETTINGS.reviewsRequired,
      reviewerAppsOpen: m.reviewerAppsOpen !== "0",
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(s: Settings) {
  await redis(
    "HSET",
    KEY,
    "rsvpCount",
    String(s.rsvpCount),
    "submissionsOpen",
    s.submissionsOpen ? "1" : "0",
    "banner",
    s.banner,
    "reviewsRequired",
    String(Math.min(3, Math.max(1, Math.floor(s.reviewsRequired)))),
    "reviewerAppsOpen",
    s.reviewerAppsOpen ? "1" : "0"
  );
}
