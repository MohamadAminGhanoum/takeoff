import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Rocket } from 'lucide-react';
import { requireSignedIn } from '@/lib/roles';
import { getSettings } from '@/lib/settings';
import { submitProjectAction } from '../actions';

export const dynamic = 'force-dynamic';

const input =
  'w-full px-3 py-2 rounded-none bg-background border border-border text-sm font-mono focus:outline-none focus:border-primary';
const label = 'block text-xs font-mono uppercase tracking-wider text-muted-foreground mb-2';

export default async function CreateProjectPage({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  await requireSignedIn();
  const [{ err }, settings] = await Promise.all([searchParams, getSettings()]);

  return (
    <div className="max-w-2xl mx-auto space-y-6 relative z-10 p-6">
      <div className="flex items-center gap-4">
        <Link href="/dashboard/participant" className="p-2 rounded-none border border-border hover:bg-secondary text-muted-foreground">
          <ArrowLeft size={16} />
        </Link>
        <div>
          <h1 className="text-2xl font-black text-foreground uppercase tracking-tight">
            board the ship ship for derpaing!!!!(or not but idk?...)
          </h1>
          <p className="text-muted-foreground font-mono text-xs uppercase tracking-wider">
            idk ship or not... your choice... but if you do ship, make sure to fill out the form below with your project details
          </p>
        </div>
      </div>

      {!settings.submissionsOpen && (
        <p className="border border-amber-700 bg-amber-950 px-3 py-2 text-sm text-amber-200">Submissions are closed right now.</p>
      )}
      {err && <p className="border border-rose-700 bg-rose-950 px-3 py-2 text-sm text-rose-200">{err}</p>}

      <form action={submitProjectAction} className="space-y-4 bp-panel p-6">
        <div>
          <label className={label}>THE TITLE OF ZA PRO OF THE JECT!!!! (make it good or not... your choice:d)</label>
          <input name="title" required minLength={3} maxLength={120} placeholder="idk? like a title for your project but not ai gen or smth??...OI" className={input} />
        </div>

        <div>
          <label className={label}>Repository URL</label>
          <input name="repoUrl" type="url" required placeholder="https://github.com/user/your-repo" className={input} />
        </div>

        <div>
          <label className={label}>Demo URL (optional)</label>
          <input name="demoUrl" type="url" placeholder="https://" className={input} />
        </div>

        <div>
          <label className={label}>Hours spent</label>
          <input name="hours" type="number" required min={0.5} max={500} step={0.1} placeholder="12" className={input} />
        </div>

        <div>
          <label className={label}>specs? boring. describe your project in detail(or not...)?!...</label>
          <textarea name="description" required minLength={20} maxLength={4000} rows={5} placeholder="describe your project ... or not? derpa idk?? ty -the dev (cal!)?" className={input} />
        </div>

        <button
          type="submit"
          disabled={!settings.submissionsOpen}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground border border-primary text-xs font-mono font-bold rounded-none uppercase tracking-wider hover:bg-sky-200 disabled:opacity-50"
        >
          <Rocket size={14} />
          derpa! project!
        </button>
      </form>
    </div>
  );
}
