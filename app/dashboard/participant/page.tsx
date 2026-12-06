import React from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { requireSignedIn } from '@/lib/roles';
import { actorOf } from '@/lib/review/actor';
import { listMine } from '@/lib/review/native';
import { tally } from '@/lib/review/native';
import { fmtAge, fmtDate } from '@/lib/org/format';
import { projectStatus, latestHours, latestSubmitted } from '@/lib/org/stats';
import type { Project, ShipStatus } from '@/lib/sidekick/types';

export const dynamic = 'force-dynamic';

const LABEL: Record<ShipStatus, string> = {
  pending: 'Waiting for review',
  pending_hq: 'Waiting for HQ',
  approved: 'Approved',
  rejected: 'Needs changes',
};
const TONE: Record<ShipStatus, string> = {
  pending: 'text-amber-400 border-amber-700',
  pending_hq: 'text-amber-400 border-amber-700',
  approved: 'text-emerald-400 border-emerald-700',
  rejected: 'text-rose-400 border-rose-700',
};

export default async function ParticipantDashboard({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const session = await requireSignedIn();
  const sp = await searchParams;

  let mine: Project[] = [];
  let loadFailed = false;
  try {
    mine = await listMine(actorOf(session));
  } catch {
    loadFailed = true;
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 relative z-10 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-foreground uppercase tracking-tight">NONO BOSS derpa!</h1>
          <p className="text-muted-foreground font-mono text-xs uppercase tracking-wider">Track your ongoing project ships and hardware grants</p>
        </div>
        <Link href="/dashboard/participant/submit" className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground border border-primary text-xs font-mono font-bold rounded-none uppercase tracking-wider hover:bg-sky-200">
          <Plus size={14} /> Ship New Project
        </Link>
      </div>

      {sp.ok && <p className="border border-emerald-700 bg-emerald-950 px-3 py-2 text-sm text-emerald-200">{sp.ok}</p>}
      {sp.err && <p className="border border-rose-700 bg-rose-950 px-3 py-2 text-sm text-rose-200">{sp.err}</p>}
      {loadFailed && <p className="border border-border bg-card px-3 py-2 text-sm text-slate-300">Couldn&apos;t load your projects right now. Try refreshing.</p>}

      {mine.length === 0 && !loadFailed ? (
        <div className="bp-panel p-12 text-center text-xs font-mono tracking-wide text-muted-foreground uppercase">
          No active personal submissions found // deploy your first node above
        </div>
      ) : (
        <ul className="space-y-3">
          {mine.map((p) => {
            const status = projectStatus(p);
            const ship = p.ships[p.ships.length - 1];
            const { approvals, rejections } = tally(ship);
            const lastVote = [...(ship.votes ?? [])].reverse().find((v) => v.feedback);
            return (
              <li key={p.id} className="bp-panel p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={`/dashboard/${p.id}`} className="text-lg font-bold text-foreground hover:text-primary">
                    {p.title}
                  </Link>
                  <span className={`border px-2 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider ${TONE[status]}`}>{LABEL[status]}</span>
                </div>
                <p className="mt-1 text-xs font-mono text-muted-foreground">
                  {latestHours(p)}h · submitted {fmtDate(latestSubmitted(p))}
                  {(status === 'pending' || status === 'pending_hq') && ` · waiting ${fmtAge(latestSubmitted(p))}`}
                  {p.ships.length > 1 && ` · ship ${p.ships.length}`}
                  {(status === 'pending' || status === 'pending_hq') && (approvals > 0 || rejections > 0) && ` · ${approvals} approve, ${rejections} reject so far`}
                </p>
                {status === 'rejected' && lastVote && (
                  <p className="mt-3 border-l-2 border-rose-700 bg-background px-3 py-2 text-sm text-slate-300 whitespace-pre-wrap">{lastVote.feedback}</p>
                )}
                {status === 'rejected' && (
                  <Link href={`/dashboard/${p.id}`} className="mt-3 inline-block text-xs font-mono uppercase tracking-wider text-primary hover:underline">
                    Fix it and ship again
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
