'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Rocket } from 'lucide-react';

export default function CreateProjectPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const data = {
      title: formData.get('title'),
      description: formData.get('description'),
      repoUrl: formData.get('repoUrl'),
    };

    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      if (res.ok) {
        router.push('/dashboard/participant');
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 relative z-10">
      <div className="flex items-center gap-4">
        <Link
          href="/dashboard/participant"
          className="p-2 rounded-lg border border-border/60 hover:bg-card/40 text-muted-foreground transition"
        >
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

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-border/60 bg-card/20 backdrop-blur-md p-6"
      >
        <div>
          <label className="block text-xs font-mono uppercase tracking-wider text-muted-foreground mb-2">
            THE TITLE OF ZA PRO OF THE JECT!!!! (make it good or not... your choice:d)
          </label>
          <input
            name="title"
            required
            placeholder="idk? like a title for your project but not ai gen or smth??...OI"
            className="w-full px-3 py-2 rounded-lg bg-background/50 border border-border/60 text-sm font-mono focus:outline-none focus:border-primary"
          />
        </div>

        <div>
          <label className="block text-xs font-mono uppercase tracking-wider text-muted-foreground mb-2">
            Repository / Demo URL
          </label>
          <input
            name="repoUrl"
            type="url"
            required
            placeholder="https://github.com/user/your-repo"
            className="w-full px-3 py-2 rounded-lg bg-background/50 border border-border/60 text-sm font-mono focus:outline-none focus:border-primary"
          />
        </div>

        <div>
          <label className="block text-xs font-mono uppercase tracking-wider text-muted-foreground mb-2">
            specs? boring. describe your project in detail(or not...)?!...
          </label>
          <textarea
            name="description"
            required
            rows={4}
            placeholder="describe your project ... or not? derpa idk?? ty -the dev (cal!)?"
            className="w-full px-3 py-2 rounded-lg bg-background/50 border border-border/60 text-sm font-mono focus:outline-none focus:border-primary"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-primary/20 hover:bg-primary/30 text-primary border border-primary/40 text-xs font-mono font-bold rounded-lg uppercase tracking-wider transition disabled:opacity-50"
        >
          <Rocket size={14} />
          {loading ? 'derpaing...' : 'derpa! project!'}
        </button>
      </form>
    </div>
  );
}