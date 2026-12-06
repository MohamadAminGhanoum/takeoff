/** Reviewer applications. People apply, org accepts or declines, accepting adds them as a reviewer. */
import { randomUUID } from "crypto";
import { redis } from "./redis";
import { addReviewer, isReviewerRecord } from "./reviewers";
import { getSettings } from "./settings";

const APPS = "takeoff:reviewer-apps";
const BY_USER = "takeoff:reviewer-apps:by-user";
const REAPPLY_AFTER_MS = 7 * 86_400_000;

export type AppStatus = "pending" | "accepted" | "declined";

export type ReviewerApp = {
  id: string;
  userId: string;
  name: string;
  email?: string;
  slackId?: string;
  why: string;
  experience: string;
  hardware: string;
  hoursPerWeek: number;
  status: AppStatus;
  note?: string;
  createdAt: string;
  decidedAt?: string;
  decidedBy?: string;
};

export class AppError extends Error {}
const fail = (m: string): never => {
  throw new AppError(m);
};

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function parse(raw: unknown): ReviewerApp | null {
  if (typeof raw !== "string") return null;
  try {
    const a = JSON.parse(raw) as ReviewerApp;
    return a && typeof a.id === "string" ? a : null;
  } catch {
    return null;
  }
}

export async function getApplication(id: string): Promise<ReviewerApp | null> {
  return parse(await redis<string | null>("HGET", APPS, id));
}

export async function getMyApplication(userId: string): Promise<ReviewerApp | null> {
  const id = await redis<string | null>("HGET", BY_USER, userId);
  return id ? getApplication(id) : null;
}

export async function listApplications(): Promise<ReviewerApp[]> {
  const flat = (await redis<string[] | null>("HGETALL", APPS)) ?? [];
  const out: ReviewerApp[] = [];
  for (let i = 1; i < flat.length; i += 2) {
    const a = parse(flat[i]);
    if (a) out.push(a);
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function submitApplication(
  user: { id: string; name: string; email?: string; slackId?: string },
  form: { why: unknown; experience: unknown; hardware: unknown; hoursPerWeek: unknown }
): Promise<ReviewerApp> {
  const settings = await getSettings();
  if (!settings.reviewerAppsOpen) fail("Reviewer applications are closed right now.");
  if (await isReviewerRecord([user.slackId, user.email]).catch(() => false)) fail("You're already a reviewer.");

  const why = text(form.why, 1500);
  const experience = text(form.experience, 1500);
  const hardware = text(form.hardware, 800);
  if (why.length < 30) fail("Tell us why you want to review (at least 30 characters).");
  if (experience.length < 30) fail("Describe your experience (at least 30 characters).");
  const hrs = Number(text(form.hoursPerWeek, 6));
  if (!Number.isFinite(hrs) || hrs < 1 || hrs > 40) fail("Hours per week must be a number from 1 to 40.");
  if (!user.slackId && !user.email) fail("Your account has no Slack ID or email, so we can't add you as a reviewer.");

  const prev = await getMyApplication(user.id);
  if (prev?.status === "pending") fail("You already have an application waiting.");
  if (prev?.status === "declined" && prev.decidedAt && Date.now() - Date.parse(prev.decidedAt) < REAPPLY_AFTER_MS) {
    fail("Your last application was declined less than a week ago. Try again later.");
  }

  const app: ReviewerApp = {
    id: `a_${randomUUID().replace(/-/g, "").slice(0, 10)}`,
    userId: user.id,
    name: user.name.slice(0, 100),
    email: user.email,
    slackId: user.slackId,
    why,
    experience,
    hardware,
    hoursPerWeek: Math.round(hrs),
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  await redis("HSET", APPS, app.id, JSON.stringify(app));
  await redis("HSET", BY_USER, user.id, app.id);
  return app;
}

export async function decideApplication(id: string, actor: string, accept: boolean, note: unknown): Promise<ReviewerApp> {
  const app = (await getApplication(id)) ?? fail("Application not found.");
  if (app.status !== "pending") fail(`That application was already ${app.status}.`);
  const n = text(note, 600);
  if (!accept && n.length < 5) fail("Add a short reason so they know what to improve.");

  if (accept) {
    const key = app.slackId ?? app.email;
    if (!key) fail("This applicant has no Slack ID or email to add.");
    await addReviewer({ key: key as string, email: app.email, slackId: app.slackId, addedBy: actor, addedAt: new Date().toISOString() });
  }

  const done: ReviewerApp = { ...app, status: accept ? "accepted" : "declined", note: n || undefined, decidedAt: new Date().toISOString(), decidedBy: actor };
  await redis("HSET", APPS, done.id, JSON.stringify(done));
  return done;
}
