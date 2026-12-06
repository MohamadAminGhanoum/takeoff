import React from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, Clock, User, Code2, Link2 } from 'lucide-react';
import { getRoles } from '@/lib/roles';
import { actorOf } from '@/lib/review/actor';
import { isNativeId, isOwner } from '@/lib/review/native';
import { loadProject } from '@/lib/review/source';
import { getSettings } from '@/lib/settings';
import { fmtDate } from '@/lib/org/format';
import { reshipAction } from '../participant/actions';
import type { ShipStatus } from '@/lib/sidekick/types';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; err?: string }>;
}

function safeUrl(url?: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

const TONE: Record<ShipStatus, string> = {
  pending: 'text-amber-400 border-amber-700 bg-amber-950',
  pending_hq: 'text-amber-400 border-amber-700 bg-amber-950',
  approved: 'text-emerald-400 border-emerald-700 bg-emerald-950',
  rejected: 'text-rose-400 border-rose-700 bg-rose-950',
};

export default async function SubmissionDetailPage({ params, searchParams }: PageProps) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);

  const { session, isReviewer } = await getRoles();
  if (!session) redirect(`/login?callbackUrl=/dashboard/${encodeURIComponent(id)}`);

  const project = await loadProject(id);
  if (!project) notFound();

  const me = actorOf(session);
  const owner = isNativeId(project.id)
    ? isOwner(project, me)
    : [me.id, me.slackId, me.email]
        .filter((v): v is string => !!v)
        .map((v) => v.toLowerCase())
        .includes(String(project.authorId ?? '').toLowerCase());

  if (!owner && !isReviewer) notFound();
  if (!owner && isReviewer) redirect(`/dashboard/reviewer/${encodeURIComponent(project.id)}`);

  const ship = project.ships[project.ships.length - 1];
  const status: ShipStatus = ship?.status ?? 'pending';
  const codeUrl = safeUrl(project.codeUrl);
  const demoUrl = safeUrl(project.demoUrl);
  const settings = await getSettings();
  const canReship = isNativeId(project.id) && status === 'rejected' && settings.submissionsOpen;

  // Authors only see feedback once the ship is decided.
  const feedback = status === 'approved' || status === 'rejected' ? (ship?.votes ?? []).filter((v) => v.feedback) : [];

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <Link href="/dashboard/participant" className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-slate-100">
        <ArrowLeft size={16} /> Back to your projects
      </Link>

      {sp.ok && <p className="border border-emerald-700 bg-emerald-950 px-3 py-2 text-sm text-emerald-200">{sp.ok}</p>}
      {sp.err && <p className="border border-rose-700 bg-rose-950 px-3 py-2 text-sm text-rose-200">{sp.err}</p>}

      <section className="bp-panel">
        <div className="p-6">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono uppercase bg-background text-slate-400 px-2 py-1 border border-border">{project.id}</span>
            <span className={`px-2.5 py-0.5 text-xs font-semibold tracking-wide border uppercase flex items-center gap-1 ${TONE[status]}`}>
              <Clock size={12} /> {status.replace('_', ' ')}
            </span>
          </div>
          <h1 className="text-2xl font-bold mt-4 text-slate-100">{project.title}</h1>
          <div className="flex items-center gap-2 text-sm text-slate-400 mt-1">
            <User size={14} /> {ship ? `${ship.hoursSubmitted}h submitted ${fmtDate(ship.submittedAt)}` : 'Not submitted yet'}
            {project.ships.length > 1 && ` · ship ${project.ships.length}`}
          </div>
        </div>

        <div className="space-y-6 border-t border-border p-6">
          <div>
            <h2 className="font-semibold text-sm text-slate-100 mb-2 flex items-center gap-2"><Code2 size={16} /> Project description</h2>
            <p className="text-slate-300 text-sm leading-relaxed bg-background p-4 border border-border whitespace-pre-wrap">
              {project.description || 'No description provided.'}
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="font-semibold text-sm text-slate-100 flex items-center gap-2"><Link2 size={16} /> Links</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {codeUrl && <a href={codeUrl} target="_blank" rel="noopener noreferrer" className="p-3 border border-border text-sm bg-background hover:border-primary text-sky-300 font-medium truncate block">Source repository</a>}
              {demoUrl && <a href={demoUrl} target="_blank" rel="noopener noreferrer" className="p-3 border border-border text-sm bg-background hover:border-primary text-emerald-400 font-medium truncate block">Live demo</a>}
            </div>
          </div>

          {feedback.length > 0 && (
            <div className="space-y-2">
              <h2 className="font-semibold text-sm text-slate-100">Reviewer feedback</h2>
              {feedback.map((v, i) => (
                <p key={i} className="border-l-2 border-sky-400 bg-background px-3 py-2 text-sm text-slate-300 whitespace-pre-wrap">{v.feedback}</p>
              ))}
            </div>
          )}
        </div>
      </section>

      {canReship && (
        <form action={reshipAction} className="bp-panel p-6 space-y-3">
          <h2 className="font-semibold text-slate-100">Ship it again</h2>
          <input type="hidden" name="projectId" value={project.id} />
          <label className="block text-xs font-mono uppercase tracking-wider text-muted-foreground">
            Hours (total)
            <input name="hours" type="number" required min={0.5} max={500} step={0.1} defaultValue={ship?.hoursSubmitted} className="mt-1 w-full px-3 py-2 bg-background border border-border text-sm font-mono focus:outline-none focus:border-primary" />
          </label>
          <label className="block text-xs font-mono uppercase tracking-wider text-muted-foreground">
            What did you change? (optional)
            <textarea name="note" rows={3} maxLength={1000} className="mt-1 w-full px-3 py-2 bg-background border border-border text-sm font-mono focus:outline-none focus:border-primary" />
          </label>
          <button type="submit" className="px-4 py-2 bg-primary text-primary-foreground border border-primary text-xs font-mono font-bold uppercase tracking-wider hover:bg-sky-200">
            Ship again
          </button>
        </form>
      )}
    </div>
  );
}
