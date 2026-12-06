import Link from 'next/link';
import { getRoles } from '@/lib/roles';
import { redirect } from 'next/navigation';
import { getMyApplication } from '@/lib/reviewerApps';
import { getSettings } from '@/lib/settings';
import { fmtDate } from '@/lib/org/format';
import { applyAction } from './actions';

export const dynamic = 'force-dynamic';

const input = 'w-full px-3 py-2 bg-background border border-border text-sm text-slate-100 focus:outline-none focus:border-primary';
const label = 'block text-xs font-mono uppercase tracking-wider text-muted-foreground';

export default async function ApplyPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { session, isReviewer } = await getRoles();
  if (!session) redirect('/login');
  const sp = await searchParams;

  const [settings, mine] = await Promise.all([getSettings(), getMyApplication(session.user.id).catch(() => null)]);
  const canApply = settings.reviewerAppsOpen && !isReviewer && (!mine || mine.status !== 'pending');

  return (
    <div className="max-w-2xl mx-auto space-y-6 p-6">
      <Link href="/dashboard" className="text-sm text-slate-400 hover:text-slate-100">← Dashboard</Link>
      <div>
        <h1 className="text-2xl font-black uppercase tracking-tight text-foreground">Become a reviewer</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Reviewers read submissions, run the repo check, and approve or send projects back with feedback.
        </p>
      </div>

      {sp.ok && <p className="border border-emerald-700 bg-emerald-950 px-3 py-2 text-sm text-emerald-200">Application sent. The org team will look at it.</p>}
      {sp.err && <p className="border border-rose-700 bg-rose-950 px-3 py-2 text-sm text-rose-200">{sp.err}</p>}

      {isReviewer && (
        <p className="bp-panel px-3 py-2 text-sm text-slate-200">
          You&apos;re already a reviewer. <Link href="/dashboard/reviewer" className="text-primary hover:underline">Open the reviewer dash</Link>.
        </p>
      )}

      {mine && !isReviewer && (
        <section className="bp-panel p-4 text-sm space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-100">Your last application</span>
            <span className={`border px-2 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider ${
              mine.status === 'accepted' ? 'border-emerald-700 text-emerald-400' : mine.status === 'declined' ? 'border-rose-700 text-rose-400' : 'border-amber-700 text-amber-400'
            }`}>{mine.status}</span>
          </div>
          <p className="text-xs text-muted-foreground">Sent {fmtDate(mine.createdAt)}{mine.decidedAt ? `, decided ${fmtDate(mine.decidedAt)}` : ''}</p>
          {mine.note && <p className="border-l-2 border-sky-400 bg-background px-3 py-2 text-slate-300 whitespace-pre-wrap">{mine.note}</p>}
          {mine.status === 'declined' && <p className="text-xs text-muted-foreground">You can apply again a week after a decline.</p>}
        </section>
      )}

      {!settings.reviewerAppsOpen && !isReviewer && (
        <p className="border border-amber-700 bg-amber-950 px-3 py-2 text-sm text-amber-200">Reviewer applications are closed right now.</p>
      )}

      {canApply && (
        <form action={applyAction} className="bp-panel p-6 space-y-4">
          <label className={label}>
            Why do you want to review?
            <textarea name="why" required minLength={30} maxLength={1500} rows={4} className={`${input} mt-1`} />
          </label>
          <label className={label}>
            Your experience (projects you shipped, hardware or software you know)
            <textarea name="experience" required minLength={30} maxLength={1500} rows={4} className={`${input} mt-1`} />
          </label>
          <label className={label}>
            Hardware areas you can judge (optional)
            <input name="hardware" maxLength={800} placeholder="PCBs, RC planes, flight controllers…" className={`${input} mt-1`} />
          </label>
          <label className={label}>
            Hours per week you can give
            <input name="hoursPerWeek" type="number" required min={1} max={40} defaultValue={3} className={`${input} mt-1`} />
          </label>
          <button type="submit" className="px-4 py-2 bg-primary text-primary-foreground border border-primary text-xs font-mono font-bold uppercase tracking-wider hover:bg-sky-200">
            Send application
          </button>
        </form>
      )}
    </div>
  );
}
