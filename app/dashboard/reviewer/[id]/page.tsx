import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Check, ShieldAlert, Clock, User, Code2, Link2, Eye } from 'lucide-react';
import { requireRole } from '@/lib/roles';
import { actorOf } from '@/lib/review/actor';
import { loadProject } from '@/lib/review/source';
import { isNativeId, isOwner, tally } from '@/lib/review/native';
import { getSettings } from '@/lib/settings';
import { reviewAction } from '../../[id]/actions';
import type { ShipStatus } from '@/lib/sidekick/types';
import CheckPanel from '@/components/checker/CheckPanel';
import { aiConfigured } from '@/lib/checker/ai';
import { loadLastCheck } from '@/lib/checker/service';
import { loadTickets } from '@/lib/nephthys/client';
import HelpTicketsPanel from '@/components/support/HelpTicketsPanel';
import { helpProfileUrl, helpSearchUrl } from '@/lib/unifiedhelp';
import { fmtDateTime } from '@/lib/org/format';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; err?: string }>;
}

const Card = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <div className={`border bg-card text-card-foreground border-border ${className}`}>{children}</div>
);
const CardHeader = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <div className={`flex flex-col space-y-1.5 p-6 ${className}`}>{children}</div>
);
const CardTitle = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <h3 className={`font-semibold leading-none tracking-tight text-foreground ${className}`}>{children}</h3>
);
const CardContent = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <div className={`p-6 pt-0 ${className}`}>{children}</div>
);

const TONE: Record<ShipStatus, string> = {
  approved: 'bg-emerald-900 text-emerald-400 border-emerald-700',
  rejected: 'bg-rose-900 text-rose-400 border-rose-700',
  pending: 'bg-amber-900 text-amber-400 border-amber-700',
  pending_hq: 'bg-amber-900 text-amber-400 border-amber-700',
};

const field = 'w-full bg-background border border-border px-3 py-2 text-sm font-mono text-foreground focus:outline-none focus:border-primary';

export default async function ReviewerWorkstationPage({ params, searchParams }: PageProps) {
  const [{ id }, sp, session] = await Promise.all([params, searchParams, requireRole('reviewer')]);
  const project = await loadProject(id);
  if (!project) notFound();

  const me = actorOf(session);
  const ship = project.ships[project.ships.length - 1];
  const currentStatus: ShipStatus = ship?.status ?? 'pending';
  const native = isNativeId(project.id);
  const open = currentStatus === 'pending' || currentStatus === 'pending_hq';
  const own = native ? isOwner(project, me) : false;
  const votes = ship?.votes ?? [];
  const mine = votes.some((v) => v.reviewerId.toLowerCase() === me.id.toLowerCase());
  const { approvals, rejections } = tally(ship);
  const settings = await getSettings();
  const canVote = open && !own && !mine;

  const [lastCheck, helpTickets] = await Promise.all([loadLastCheck(project.id), loadTickets()]);
  const profile = helpProfileUrl(project.authorSlackId ?? project.authorId);
  const search = helpSearchUrl(project.title);

  return (
    <div className="max-w-5xl mx-auto space-y-6 relative z-10 p-6">
      <Link href="/dashboard/reviewer" className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground hover:text-primary">
        <ArrowLeft size={14} /> Back to Evaluation Audit Log
      </Link>

      {sp.ok && <p className="border border-emerald-700 bg-emerald-950 px-3 py-2 text-sm text-emerald-200">{sp.ok}</p>}
      {sp.err && <p className="border border-rose-700 bg-rose-950 px-3 py-2 text-sm text-rose-200">{sp.err}</p>}

      <div className="grid gap-6 md:grid-cols-3">
        <div className="md:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase bg-background text-muted-foreground px-2 py-1 border border-border">
                  REF_NODE: {project.id.slice(0, 12)} · {native ? 'native' : 'sidekick'}
                </span>
                <span className={`px-2.5 py-0.5 text-[10px] font-mono font-bold tracking-wider border uppercase flex items-center gap-1 ${TONE[currentStatus]}`}>
                  <Clock size={12} /> {currentStatus.replace('_', ' ')}
                </span>
              </div>
              <CardTitle className="text-2xl font-black text-foreground mt-4">{project.title}</CardTitle>
              <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground mt-1">
                <User size={12} className="text-primary" /> AUTHOR ID reference: {project.authorId}
              </div>
            </CardHeader>

            <CardContent className="space-y-6 border-t border-border pt-6">
              <div>
                <h3 className="font-bold text-sm text-foreground mb-2 flex items-center gap-2 font-mono uppercase tracking-wider">
                  <Code2 size={16} className="text-primary" /> Submission Specs
                </h3>
                <p className="text-muted-foreground text-sm leading-relaxed bg-background p-4 border border-border whitespace-pre-wrap font-sans">
                  {project.description || 'No project specs provided by author.'}
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="font-bold text-sm text-foreground flex items-center gap-2 font-mono uppercase tracking-wider">
                  <Link2 size={16} className="text-primary" /> Core Artifact Links
                </h3>
                <div className="grid gap-2 sm:grid-cols-2 font-mono text-xs">
                  <a href={project.codeUrl} target="_blank" rel="noopener noreferrer" className="p-3 border border-border bg-background hover:border-primary text-primary font-bold truncate block">
                    SOURCE REPOSITORY
                  </a>
                  {project.demoUrl && (
                    <a href={project.demoUrl} target="_blank" rel="noopener noreferrer" className="p-3 border border-border bg-background hover:border-primary text-emerald-400 font-bold truncate block">
                      DEPLOYED LIVE DEMO
                    </a>
                  )}
                  {profile && (
                    <a href={profile} target="_blank" rel="noopener noreferrer" className="p-3 border border-border bg-background hover:border-primary text-sky-300 font-bold truncate block">
                      AUTHOR HELP HISTORY (UNIFIED HELP)
                    </a>
                  )}
                  {search && (
                    <a href={search} target="_blank" rel="noopener noreferrer" className="p-3 border border-border bg-background hover:border-primary text-sky-300 font-bold truncate block">
                      SEARCH TICKETS FOR THIS PROJECT
                    </a>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          <CheckPanel
            initial={lastCheck}
            aiAvailable={aiConfigured()}
            defaults={{
              repoUrl: project.codeUrl,
              description: project.description,
              hours: ship?.hoursSubmitted,
              projectId: project.id,
            }}
          />

          <HelpTicketsPanel authorId={project.authorId} result={helpTickets} />
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-xs font-mono font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
                <Eye size={14} className="text-primary" /> Auditor Control
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {native && (
                <p className="text-xs font-mono text-muted-foreground leading-relaxed">
                  {approvals} approve / {rejections} reject. {settings.reviewsRequired} matching {settings.reviewsRequired === 1 ? 'review decides' : 'reviews decide'} this.
                </p>
              )}

              {own && <p className="text-xs text-amber-300">This is your own project. Another reviewer has to decide it.</p>}
              {mine && <p className="text-xs text-sky-300">You already voted on this submission.</p>}
              {!open && <p className="text-xs text-muted-foreground">This submission was already decided.</p>}

              {canVote && (
                <form action={reviewAction} className="space-y-3">
                  <input type="hidden" name="projectId" value={project.id} />
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                    Feedback {native ? '(required to reject)' : ''}
                    <textarea name="feedback" rows={4} maxLength={2000} className={`${field} mt-1`} placeholder="What should the author know?" />
                  </label>
                  {native && (
                    <label className="block text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                      Hours to credit (optional)
                      <input name="hours" type="number" min={0.5} max={500} step={0.1} defaultValue={ship?.hoursSubmitted} className={`${field} mt-1`} />
                    </label>
                  )}
                  <button type="submit" name="decision" value="approved" className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-mono font-bold tracking-wider uppercase border border-emerald-500">
                    <Check size={14} /> Approve & Ship Ship
                  </button>
                  <button type="submit" name="decision" value="rejected" className="w-full flex items-center justify-center gap-2 px-4 py-2.5 border border-rose-700 bg-background hover:bg-rose-900 text-rose-400 text-xs font-mono font-bold tracking-wider uppercase">
                    <ShieldAlert size={14} /> Decline Node
                  </button>
                </form>
              )}
            </CardContent>
          </Card>

          {votes.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-xs font-mono font-bold uppercase tracking-widest text-muted-foreground">Votes</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {votes.map((v, i) => (
                  <div key={i} className="border-l-2 pl-3 text-xs" style={{ borderColor: v.decision === 'approved' ? '#34d399' : '#fb7185' }}>
                    <div className="font-mono text-muted-foreground">
                      {v.decision} · {v.reviewerName ?? v.reviewerId} · {fmtDateTime(v.at)}
                      {v.hoursAssigned !== undefined && ` · ${v.hoursAssigned}h`}
                    </div>
                    {v.feedback && <p className="mt-1 text-slate-300 whitespace-pre-wrap">{v.feedback}</p>}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
