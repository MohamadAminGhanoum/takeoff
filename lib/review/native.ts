/**
 * Native review system. Submissions, votes and decisions live in Redis, so reviewing keeps
 * working when Sidekick is down or not connected. Project ids start with "n_".
 */
import { randomUUID } from "crypto";
import { redis } from "../redis";
import { getSettings } from "../settings";
import type { Project, ReviewDecision, ReviewVote, Ship, ShipStatus } from "../sidekick/types";

const PROJECTS = "takeoff:native:projects";
const LOCK = "takeoff:native:lock:";

export const isNativeId = (id: string) => /^n_[a-f0-9]{12}$/.test(id);

export class NativeError extends Error {}
const fail = (msg: string): never => {
  throw new NativeError(msg);
};

const now = () => new Date().toISOString();
const same = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/* ------------------------------ validation ------------------------------ */

const cleanText = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function cleanUrl(v: unknown, label: string, required: boolean): string | undefined {
  const raw = cleanText(v, 300);
  if (!raw) return required ? fail(`${label} is required.`) : undefined;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return fail(`${label} isn't a valid link.`);
  }
  if (u.protocol !== "https:") return fail(`${label} must start with https://`);
  return u.toString();
}

function cleanHours(v: unknown): number {
  const n = typeof v === "number" ? v : Number(typeof v === "string" ? v.trim() : NaN);
  if (!Number.isFinite(n) || n <= 0) return fail("Hours must be a number above 0.");
  if (n > 500) return fail("Hours must be 500 or less.");
  return Math.round(n * 10) / 10;
}

/* ------------------------------ storage ------------------------------ */

function parse(raw: unknown): Project | null {
  if (typeof raw !== "string") return null;
  try {
    const p = JSON.parse(raw) as Project;
    return p && typeof p.id === "string" && Array.isArray(p.ships) ? p : null;
  } catch {
    return null;
  }
}

export async function listNative(): Promise<Project[]> {
  const flat = (await redis<string[] | null>("HGETALL", PROJECTS)) ?? [];
  const out: Project[] = [];
  for (let i = 1; i < flat.length; i += 2) {
    const p = parse(flat[i]);
    if (p) out.push(p);
  }
  return out;
}

export async function getNative(id: string): Promise<Project | null> {
  if (!isNativeId(id)) return null;
  return parse(await redis<string | null>("HGET", PROJECTS, id));
}

const save = (p: Project) => redis("HSET", PROJECTS, p.id, JSON.stringify(p));

/** Serialises writes to one project so two reviewers voting at once can't overwrite each other. */
async function withLock<T>(id: string, fn: () => Promise<T>): Promise<T> {
  const key = LOCK + id;
  let got = false;
  for (let i = 0; i < 8 && !got; i++) {
    got = (await redis<string | null>("SET", key, "1", "NX", "EX", 10)) === "OK";
    if (!got) await new Promise((r) => setTimeout(r, 150));
  }
  if (!got) fail("Someone else is updating this project. Try again in a moment.");
  try {
    return await fn();
  } finally {
    await redis("DEL", key).catch(() => {});
  }
}

/** Five submissions per user per hour. Fails open if Redis hiccups. */
async function underSubmitLimit(userId: string, max = 5): Promise<boolean> {
  try {
    const key = `takeoff:native:rl:${userId}:${Math.floor(Date.now() / 3_600_000)}`;
    const n = await redis<number>("INCR", key);
    if (n === 1) await redis("EXPIRE", key, 3600);
    return n <= max;
  } catch {
    return true;
  }
}

/* ------------------------------ submitting ------------------------------ */

export type Author = { id: string; slackId?: string; email?: string };

export async function submitNative(
  author: Author,
  input: { title: unknown; description: unknown; codeUrl: unknown; demoUrl?: unknown; hours: unknown }
): Promise<Project> {
  const settings = await getSettings();
  if (!settings.submissionsOpen) fail("Submissions are closed right now.");

  const title = cleanText(input.title, 120);
  if (title.length < 3) fail("Give the project a title (at least 3 characters).");
  const description = cleanText(input.description, 4000);
  if (description.length < 20) fail("Describe the project in a couple of sentences (at least 20 characters).");
  const codeUrl = cleanUrl(input.codeUrl, "Repository link", true) as string;
  const demoUrl = cleanUrl(input.demoUrl, "Demo link", false);
  const hours = cleanHours(input.hours);

  if (!(await underSubmitLimit(author.id))) fail("That's a lot of submissions this hour. Try again later.");

  const ship: Ship = { id: `s_${randomUUID().replace(/-/g, "").slice(0, 10)}`, hoursSubmitted: hours, submittedAt: now(), status: "pending", votes: [] };
  const project: Project = {
    id: `n_${randomUUID().replace(/-/g, "").slice(0, 12)}`,
    title,
    description,
    codeUrl,
    demoUrl,
    authorId: author.slackId ?? author.id,
    authorSlackId: author.slackId,
    authorEmail: author.email,
    hackatimeProjectKeys: [],
    ships: [ship],
    source: "native",
    metadata: { ownerId: author.id },
  };
  await save(project);
  return project;
}

/** Owner re-ships a project whose last ship was rejected. */
export async function reshipNative(id: string, owner: Author, hours: unknown, note?: unknown): Promise<Project> {
  const settings = await getSettings();
  if (!settings.submissionsOpen) fail("Submissions are closed right now.");
  const h = cleanHours(hours);
  if (!(await underSubmitLimit(owner.id))) fail("That's a lot of submissions this hour. Try again later.");

  return withLock(id, async () => {
    const p = (await getNative(id)) ?? fail("Project not found.");
    if (!isOwner(p, owner)) fail("That isn't your project.");
    const last = p.ships[p.ships.length - 1];
    if (!last || last.status !== "rejected") fail("Only a rejected project can be shipped again.");
    const extra = cleanText(note, 1000);
    if (extra) p.description = `${p.description}\n\nUpdate: ${extra}`.slice(0, 5000);
    p.ships.push({ id: `s_${randomUUID().replace(/-/g, "").slice(0, 10)}`, hoursSubmitted: h, submittedAt: now(), status: "pending", votes: [] });
    await save(p);
    return p;
  });
}

export function isOwner(p: Project, who: Author): boolean {
  const ownerId = typeof p.metadata?.ownerId === "string" ? p.metadata.ownerId : undefined;
  return [who.id, who.slackId, who.email].some((v) => same(v, ownerId) || same(v, p.authorId) || same(v, p.authorSlackId) || same(v, p.authorEmail));
}

export async function listMine(who: Author): Promise<Project[]> {
  return (await listNative()).filter((p) => isOwner(p, who)).sort((a, b) => lastSubmitted(b).localeCompare(lastSubmitted(a)));
}

const lastSubmitted = (p: Project) => p.ships[p.ships.length - 1]?.submittedAt ?? "";

/* ------------------------------ reviewing ------------------------------ */

export type VoteResult = {
  project: Project;
  ship: Ship;
  /** Set when this vote settled the ship. */
  decided?: ShipStatus;
  approvals: number;
  rejections: number;
  required: number;
};

export function tally(ship: Ship) {
  const votes = ship.votes ?? [];
  return {
    approvals: votes.filter((v) => v.decision === "approved").length,
    rejections: votes.filter((v) => v.decision === "rejected").length,
  };
}

/**
 * Records one reviewer's vote. A ship is settled when one side reaches `reviewsRequired`
 * votes (default 1). With 2 required, a 1-1 split waits for a third reviewer.
 */
export async function castVote(
  projectId: string,
  reviewer: Author & { name?: string },
  decision: ReviewDecision,
  feedback: unknown,
  hours?: unknown
): Promise<VoteResult> {
  if (decision !== "approved" && decision !== "rejected") fail("Invalid decision.");
  const text = cleanText(feedback, 2000);
  if (decision === "rejected" && text.length < 10) fail("Say why it was rejected (at least 10 characters) so the author can fix it.");

  let assigned: number | undefined;
  if (decision === "approved" && hours !== undefined && hours !== "") assigned = cleanHours(hours);

  const settings = await getSettings();
  const required = settings.reviewsRequired;

  return withLock(projectId, async () => {
    const project = (await getNative(projectId)) ?? fail("Project not found.");
    const ship = project.ships[project.ships.length - 1] ?? fail("This project has no submission.");
    if (ship.status === "approved" || ship.status === "rejected") fail("This submission was already decided.");
    if (isOwner(project, reviewer)) fail("You can't review your own project.");

    ship.votes ??= [];
    if (ship.votes.some((v) => same(v.reviewerId, reviewer.id))) fail("You already voted on this submission.");

    const vote: ReviewVote = {
      reviewerId: reviewer.id,
      reviewerName: reviewer.name,
      decision,
      feedback: text,
      hoursAssigned: assigned,
      at: now(),
    };
    ship.votes.push(vote);

    const { approvals, rejections } = tally(ship);
    let decided: ShipStatus | undefined;
    if (approvals >= required) decided = "approved";
    else if (rejections >= required) decided = "rejected";
    if (decided) {
      ship.status = decided;
      ship.decidedAt = now();
    }
    await save(project);
    return { project, ship, decided, approvals, rejections, required };
  });
}

/** Org override: settles the current ship no matter how many votes it has. */
export async function forceDecide(
  projectId: string,
  actor: Author & { name?: string },
  decision: ReviewDecision,
  feedback: unknown
): Promise<VoteResult> {
  const text = cleanText(feedback, 2000);
  if (decision === "rejected" && text.length < 10) fail("Say why it was rejected (at least 10 characters).");
  const settings = await getSettings();

  return withLock(projectId, async () => {
    const project = (await getNative(projectId)) ?? fail("Project not found.");
    const ship = project.ships[project.ships.length - 1] ?? fail("This project has no submission.");
    ship.votes ??= [];
    ship.votes.push({ reviewerId: actor.id, reviewerName: actor.name ? `${actor.name} (org override)` : "Org override", decision, feedback: text, at: now() });
    ship.status = decision;
    ship.decidedAt = now();
    await save(project);
    const { approvals, rejections } = tally(ship);
    return { project, ship, decided: decision, approvals, rejections, required: settings.reviewsRequired };
  });
}
