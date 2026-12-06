import React from 'react';
import Link from 'next/link';
import { ArrowRight, Clock, CheckCircle2, Search, SlidersHorizontal, Filter } from 'lucide-react';
import { loadProjects } from '@/lib/review/source';
import { listClaims } from '@/lib/review/claims';
import { tally } from '@/lib/review/native';
import { getSettings } from '@/lib/settings';
import { getRoles } from '@/lib/roles';
import { fmtAge } from '@/lib/org/format';
import { latestHours, latestSubmitted, projectStatus } from '@/lib/org/stats';
import type { Project, ShipStatus } from '@/lib/sidekick/types';

export const dynamic = 'force-dynamic';

const Card = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <div className={`border bg-card text-card-foreground border-border ${className}`}>{children}</div>
);

interface PageProps {
  searchParams: Promise<{ query?: string; queue?: string }>;
}

const TONE: Record<ShipStatus, string> = {
  approved: 'bg-emerald-900 text-emerald-400 border-emerald-700',
  rejected: 'bg-rose-900 text-rose-400 border-rose-700',
  pending: 'bg-amber-900 text-amber-400 border-amber-700',
  pending_hq: 'bg-amber-900 text-amber-400 border-amber-700',
};

export default async function ReviewerDashboardPage({ searchParams }: PageProps) {
  const { query = '', queue = 'pending' } = await searchParams;
  const [{ projects, sidekick, native }, claims, settings, { session }] = await Promise.all([
    loadProjects(),
    listClaims().catch(() => ({})),
    getSettings(),
    getRoles(),
  ]);
  const myIds = [session?.user.id, session?.user.slack_id].filter((v): v is string => !!v);

  const statusOf = (p: Project): ShipStatus => projectStatus(p);
  const needle = query.trim().toLowerCase();

  const filtered = projects
    .filter((p) => {
      const status = statusOf(p);
      const matchesSearch = !needle || [p.title, p.id, p.authorId].some((v) => (v ?? '').toLowerCase().includes(needle));
      const matchesQueue =
        queue === 'all' ||
        (queue === 'pending' && (status === 'pending' || status === 'pending_hq')) ||
        status === queue;
      return matchesSearch && matchesQueue;
    })
    .sort((a, b) => (Date.parse(latestSubmitted(a)) || 0) - (Date.parse(latestSubmitted(b)) || 0));

  const actionablePending = projects.filter((p) => ['pending', 'pending_hq'].includes(statusOf(p))).length;
  const completed = projects.filter((p) => statusOf(p) === 'approved').length;
  const claimedByMe = projects.filter((p) => ['pending', 'pending_hq'].includes(statusOf(p)) && myIds.includes((claims as Record<string, { by: string }>)[p.id]?.by)).length;

  return (
    <div className="max-w-7xl mx-auto space-y-6 relative z-10 p-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-black text-foreground uppercase tracking-tight flex items-center gap-2">
            <Filter size={24} className="text-primary" /> loggys!
          </h1>
          <p className="text-muted-foreground font-mono text-xs uppercase tracking-wider mt-0.5">Hi!</p>
        </div>
        <Link href="/dashboard/reviewer/check" className="border border-border px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800">
          check a reporepo!
        </Link>
      </div>

      {sidekick === 'down' && (
        <p className="border border-amber-700 bg-amber-950 px-3 py-2 text-sm text-amber-200">
          {native === 'ok'
            ? 'Sidekick is offline, so only native submissions are listed. Reviewing them still works.'
            : 'Neither Sidekick nor the native review system could be read. Check Redis and the Sidekick settings.'}
        </p>
      )}
      {settings.reviewsRequired > 1 && (
        <p className="border border-border bg-card px-3 py-2 text-sm text-slate-300">
          Native projects need {settings.reviewsRequired} matching reviews before they are decided.
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">queued ships</p>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <div className="text-3xl font-black text-foreground font-mono mt-2">{actionablePending} Current Ships!</div>
        </Card>
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">My audits?</p>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="text-3xl font-black text-foreground font-mono mt-2">{completed} Done!</div>
        </Card>
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">claimed by me</p>
            <SlidersHorizontal className="h-4 w-4 text-sky-300" />
          </div>
          <div className="text-3xl font-black text-foreground font-mono mt-2">{claimedByMe}</div>
        </Card>
      </div>

      <Card className="p-4 flex flex-col md:flex-row gap-4 items-center justify-between">
        <form method="GET" className="relative w-full md:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            name="query"
            defaultValue={query}
            placeholder="Find ref or title?"
            className="w-full bg-background border border-border pl-9 pr-4 py-2 text-xs font-mono tracking-wide text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary uppercase"
          />
          <input type="hidden" name="queue" value={queue} />
        </form>

        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
          {[
            { label: 'qeued ships', value: 'pending' },
            { label: 'approved ships', value: 'approved' },
            { label: 'rejected', value: 'rejected' },
            { label: 'all', value: 'all' },
          ].map((btn) => (
            <Link
              key={btn.value}
              href={`/dashboard/reviewer?query=${encodeURIComponent(query)}&queue=${btn.value}`}
              className={`px-3 py-1.5 text-[10px] font-mono font-bold tracking-wider uppercase border ${
                queue === btn.value
                  ? 'bg-secondary text-primary border-primary'
                  : 'bg-background border-border text-muted-foreground hover:text-foreground'
              }`}
            >
              {btn.label}
            </Link>
          ))}
        </div>
      </Card>

      <div className="bg-card border border-border overflow-hidden">
        <div className="p-5 border-b border-border flex justify-between items-center">
          <h2 className="text-md font-bold tracking-wide text-foreground">Assigned?</h2>
          <span className="text-[10px] font-mono text-muted-foreground uppercase">{filtered.length} shown, oldest first</span>
        </div>
        <div className="divide-y divide-border">
          {filtered.length === 0 ? (
            <div className="p-12 text-center text-xs font-mono tracking-wider text-muted-foreground uppercase">NO logs!</div>
          ) : (
            filtered.map((project) => {
              const status = statusOf(project);
              const ship = project.ships[project.ships.length - 1];
              const { approvals, rejections } = tally(ship);
              const claim = (claims as Record<string, { by: string; name?: string }>)[project.id];
              const open = status === 'pending' || status === 'pending_hq';
              return (
                <div key={project.id} className="p-4 flex items-center justify-between hover:bg-secondary border-l-2 border-l-transparent hover:border-l-primary">
                  <div className="space-y-1 min-w-0">
                    <Link href={`/dashboard/reviewer/${project.id}`} className="font-bold text-foreground hover:text-primary">
                      {project.title}
                    </Link>
                    <div className="flex flex-wrap gap-2 text-xs font-mono text-muted-foreground">
                      <span>{project.source === 'native' ? 'native' : 'sidekick'}</span>
                      <span>•</span>
                      <span className="text-primary">{latestHours(project)}h</span>
                      {open && <><span>•</span><span>waiting {fmtAge(latestSubmitted(project)) || 'just now'}</span></>}
                      {open && (approvals > 0 || rejections > 0) && <><span>•</span><span>{approvals} yes / {rejections} no</span></>}
                      {open && claim && <><span>•</span><span className="text-sky-300">claimed{claim.name ? ` by ${claim.name}` : ''}</span></>}
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className={`px-2.5 py-0.5 text-[10px] font-mono font-bold tracking-wider border uppercase ${TONE[status]}`}>
                      {status.replace('_', ' ')}
                    </span>
                    <Link href={`/dashboard/reviewer/${project.id}`} className="text-muted-foreground hover:text-primary">
                      <ArrowRight size={16} />
                    </Link>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
