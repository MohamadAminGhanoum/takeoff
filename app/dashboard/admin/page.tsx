import Link from "next/link";
import type { ReactNode } from "react";
import { requireRole } from "@/lib/roles";
import { redis } from "@/lib/redis";
import { getSettings } from "@/lib/settings";
import { listReviewers } from "@/lib/reviewers";
import { listAudit } from "@/lib/audit";
import { listApplications } from "@/lib/reviewerApps";
import { listClaims } from "@/lib/review/claims";
import { fetchProjects } from "@/lib/org/projects";
import { BOTS, BOT_LABEL, botStatus, interactivityConfigured, listSlackLog } from "@/lib/slack";
import { nephthysConfigured, loadStats } from "@/lib/nephthys/client";
import { aiConfigured } from "@/lib/checker/ai";
import { unifiedHelpBase } from "@/lib/unifiedhelp";
import { fmtAge, fmtDateTime } from "@/lib/org/format";
import { latestHours, latestSubmitted, projectStatus, statusCounts } from "@/lib/org/stats";
import { isNativeId } from "@/lib/review/native";
import { controlsAction, digestAction, overrideAction, toggleSubmissionsAction } from "./actions";
import s from "./hev.module.css";

export const dynamic = "force-dynamic";

type Light = "ok" | "bad" | "dim";
const LABEL: Record<Light, string> = { ok: "ONLINE", bad: "FAULT", dim: "NOT SET" };

function Bar({ pct, bad }: { pct: number; bad?: boolean }) {
  return (
    <div className={`${s.bar} ${bad ? s.barBad : ""}`} role="img" aria-label={`${Math.round(pct)} percent`}>
      <div className={s.barFill} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

function Panel({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className={s.panel}>
      <header className={s.panelHead}>
        <span>{title}</span>
        {right}
      </header>
      <div className={s.panelBody}>{children}</div>
    </section>
  );
}

async function ping(): Promise<{ ok: boolean; ms: number }> {
  const t = Date.now();
  try {
    await redis("PING");
    return { ok: true, ms: Date.now() - t };
  } catch {
    return { ok: false, ms: Date.now() - t };
  }
}

export default async function AdminConsole({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const session = await requireRole("org");
  const sp = await searchParams;

  const [redisState, settings, projectData, reviewers, apps, audit, slackLog, claims] = await Promise.all([
    ping(),
    getSettings(),
    fetchProjects(),
    listReviewers().catch(() => []),
    listApplications().catch(() => []),
    listAudit(14).catch(() => []),
    listSlackLog(8),
    listClaims().catch(() => ({})),
  ]);
  const helpStats = nephthysConfigured() ? await loadStats() : null;

  const { projects } = projectData;
  const c = statusCounts(projects);
  const decided = c.approved + c.rejected;
  const integrity = decided > 0 ? (c.approved / decided) * 100 : 100;
  const pendingApps = apps.filter((a) => a.status === "pending").length;
  const now = new Date();

  const waiting = projects
    .filter((p) => ["pending", "pending_hq"].includes(projectStatus(p)))
    .sort((a, b) => (Date.parse(latestSubmitted(a)) || 0) - (Date.parse(latestSubmitted(b)) || 0));
  const stuckNative = waiting.filter((p) => isNativeId(p.id));
  const oldestDays = waiting.length ? (now.getTime() - (Date.parse(latestSubmitted(waiting[0])) || now.getTime())) / 86_400_000 : 0;

  const bots = botStatus();
  const systems: { name: string; state: Light; note: string }[] = [
    { name: "Redis", state: redisState.ok ? "ok" : "bad", note: redisState.ok ? `${redisState.ms} ms` : "unreachable" },
    { name: "Native review", state: projectData.native === "ok" ? "ok" : "bad", note: projectData.native === "ok" ? "reading" : "cannot read" },
    { name: "Sidekick", state: projectData.sidekick === "ok" ? "ok" : "bad", note: projectData.sidekick === "ok" ? "linked" : "offline, native covers" },
    ...BOTS.map((b) => {
      const st = bots.find((x) => x.bot === b);
      const state: Light = !st?.token ? "dim" : st.channel ? "ok" : "bad";
      return { name: `Slack ${BOT_LABEL[b]}`, state, note: !st?.token ? "no token" : st.channel ? "token + channel" : "no channel id" };
    }),
    { name: "Slack commands", state: interactivityConfigured() ? "ok" : "dim", note: interactivityConfigured() ? "signing secret set" : "no signing secret" },
    {
      name: "Nephthys",
      state: !helpStats ? "dim" : helpStats.ok ? "ok" : "bad",
      note: !helpStats ? "no url" : helpStats.ok ? "stats ok" : helpStats.message,
    },
    { name: "Unified Help", state: unifiedHelpBase() ? "ok" : "dim", note: unifiedHelpBase() ? "links on" : "no url" },
    { name: "Repo check AI", state: aiConfigured() ? "ok" : "dim", note: aiConfigured() ? "key set" : "no key" },
  ];
  const online = systems.filter((x) => x.state === "ok").length;
  const faults = systems.filter((x) => x.state === "bad").length;

  return (
    <main className={s.root}>
      <div className={s.hazard} />
      <div className={s.top}>
        <div className={s.title}>
          <span className={s.lambda}>λ</span>
          Takeoff Operations Console
        </div>
        <div className={s.meta}>
          Operator {session.user.name ?? session.user.id} · {fmtDateTime(now.toISOString())} UTC ·{" "}
          <Link href="/dashboard/org">Org dash</Link> · <Link href="/dashboard">Exit</Link>
        </div>
      </div>
      <div className={s.hazard} />

      {sp.ok && <p className={`${s.notice} ${s.noticeOk}`}>{sp.ok}</p>}
      {sp.err && <p className={`${s.notice} ${s.noticeBad}`}>{sp.err}</p>}

      <div className={`${s.grid} ${s.stats}`}>
        <div className={s.panel}>
          <div className={s.panelBody}>
            <div className={s.statLabel}>Queue load</div>
            <div className={`${s.statValue} ${c.pending > 10 ? s.warn : ""}`}>{c.pending}</div>
            <Bar pct={(c.pending / 20) * 100} bad={c.pending > 10} />
            <div className={s.statLabel}>oldest {waiting.length ? fmtAge(latestSubmitted(waiting[0]), now) || "now" : "none"}</div>
          </div>
        </div>
        <div className={s.panel}>
          <div className={s.panelBody}>
            <div className={s.statLabel}>Suit integrity (approve rate)</div>
            <div className={s.statValue}>{decided > 0 ? `${Math.round(integrity)}%` : "N/A"}</div>
            <Bar pct={integrity} />
            <div className={s.statLabel}>{c.approved} approved / {c.rejected} rejected</div>
          </div>
        </div>
        <div className={s.panel}>
          <div className={s.panelBody}>
            <div className={s.statLabel}>Systems online</div>
            <div className={`${s.statValue} ${faults ? s.warn : ""}`}>{online}/{systems.length}</div>
            <Bar pct={(online / systems.length) * 100} bad={faults > 0} />
            <div className={s.statLabel}>{faults} fault{faults === 1 ? "" : "s"}</div>
          </div>
        </div>
        <div className={s.panel}>
          <div className={s.panelBody}>
            <div className={s.statLabel}>Reviewers on roster</div>
            <div className={s.statValue}>{reviewers.length}</div>
            <Bar pct={(reviewers.length / 20) * 100} />
            <div className={s.statLabel}>{pendingApps} application{pendingApps === 1 ? "" : "s"} waiting · <Link href="/dashboard/org?tab=applications">open</Link></div>
          </div>
        </div>
      </div>

      <div className={`${s.grid} ${s.cols}`}>
        <Panel title="Systems diagnostic">
          <table className={s.table}>
            <tbody>
              {systems.map((x) => (
                <tr key={x.name}>
                  <td>{x.name}</td>
                  <td className={s[x.state]}>{LABEL[x.state]}</td>
                  <td className={s.dim}>{x.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel title={`Pending queue (${waiting.length})`} right={<Link href="/dashboard/reviewer">Reviewer dash</Link>}>
          {waiting.length === 0 ? (
            <p className={s.dim}>Queue clear. No pending ships.</p>
          ) : (
            <table className={s.table}>
              <thead>
                <tr><th>Project</th><th>Hrs</th><th>Age</th><th>Claim</th></tr>
              </thead>
              <tbody>
                {waiting.slice(0, 10).map((p) => {
                  const claim = (claims as Record<string, { name?: string; by: string }>)[p.id];
                  const stale = (now.getTime() - (Date.parse(latestSubmitted(p)) || now.getTime())) / 86_400_000;
                  return (
                    <tr key={p.id}>
                      <td><Link href={`/dashboard/reviewer/${p.id}`}>{p.title || "(untitled)"}</Link></td>
                      <td>{latestHours(p)}</td>
                      <td className={stale > 3 ? s.bad : ""}>{fmtAge(latestSubmitted(p), now) || "now"}</td>
                      <td className={s.dim}>{claim ? claim.name ?? claim.by : "none"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <div style={{ marginTop: 10 }}>
            <div className={s.statLabel}>Backlog pressure, oldest {oldestDays.toFixed(1)} days</div>
            <Bar pct={(oldestDays / 7) * 100} bad={oldestDays > 3} />
          </div>
        </Panel>

        <Panel title="Controls">
          <form action={controlsAction} className={s.form}>
            <label className={s.check}>
              <input type="checkbox" name="submissionsOpen" defaultChecked={settings.submissionsOpen} /> Submissions open
            </label>
            <label className={s.check}>
              <input type="checkbox" name="reviewerAppsOpen" defaultChecked={settings.reviewerAppsOpen} /> Reviewer applications open
            </label>
            <label>
              Reviews needed per native ship (1 to 3)
              <input className={s.field} name="reviewsRequired" type="number" min={1} max={3} defaultValue={settings.reviewsRequired} />
            </label>
            <label>
              Dashboard banner
              <input className={s.field} name="banner" maxLength={200} defaultValue={settings.banner} />
            </label>
            <div className={s.row}>
              <button className={s.btn} type="submit">Apply controls</button>
            </div>
          </form>
          <div className={s.row} style={{ marginTop: 10 }}>
            <form action={toggleSubmissionsAction}>
              <button className={`${s.btn} ${settings.submissionsOpen ? s.btnDanger : s.btnGhost}`} type="submit">
                {settings.submissionsOpen ? "Close submissions now" : "Reopen submissions"}
              </button>
            </form>
            <form action={digestAction}>
              <button className={`${s.btn} ${s.btnGhost}`} type="submit">Post queue digest</button>
            </form>
          </div>
        </Panel>

        <Panel title="Override a stuck native ship">
          {stuckNative.length === 0 ? (
            <p className={s.dim}>No native ships are waiting.</p>
          ) : (
            <form action={overrideAction} className={s.form}>
              <select className={s.select} name="projectId" required defaultValue="">
                <option value="" disabled>Select a project</option>
                {stuckNative.map((p) => (
                  <option key={p.id} value={p.id}>{p.title} ({latestHours(p)}h)</option>
                ))}
              </select>
              <textarea className={s.area} name="feedback" rows={3} maxLength={2000} placeholder="Feedback for the author (required to reject)" />
              <div className={s.row}>
                <button className={s.btn} type="submit" name="decision" value="approved">Force approve</button>
                <button className={`${s.btn} ${s.btnDanger}`} type="submit" name="decision" value="rejected">Force reject</button>
              </div>
            </form>
          )}
        </Panel>

        <Panel title="Activity log">
          <div className={s.console}>
            {audit.length === 0 ? (
              <div className={s.dim}>No activity recorded.</div>
            ) : (
              audit.map((a, i) => (
                <div key={i}>
                  <span className={s.dim}>{fmtDateTime(a.at)}</span> {a.action} {a.detail}
                </div>
              ))
            )}
          </div>
        </Panel>

        <Panel title="Slack deliveries" right={<Link href="/dashboard/org?tab=messages">Full log</Link>}>
          <div className={s.console}>
            {slackLog.length === 0 ? (
              <div className={s.dim}>Nothing sent yet.</div>
            ) : (
              slackLog.map((l, i) => (
                <div key={i}>
                  <span className={s.dim}>{fmtDateTime(l.at)}</span> {l.bot} {l.method}{" "}
                  <span className={l.ok ? s.ok : s.bad}>{l.ok ? "ok" : l.error}</span>
                  {l.attempts > 1 ? ` (${l.attempts} tries)` : ""}
                </div>
              ))
            )}
          </div>
        </Panel>
      </div>
      <div className={s.hazard} style={{ marginTop: 10 }} />
    </main>
  );
}
