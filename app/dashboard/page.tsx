import Link from "next/link";
import { redirect } from "next/navigation";
import { getRoles } from "@/lib/roles";
import { getSettings } from "@/lib/settings";

const card =
  "block border border-border bg-card p-6 transition-colors hover:border-primary";

export default async function Dashboard() {
  const { session, isOrg, isReviewer } = await getRoles();
  if (!session) redirect("/login");
  const settings = await getSettings();

  return (
    <main className="min-h-screen px-6 py-12 text-white">
      <div className="mx-auto w-full max-w-4xl">
        <Link
          href="/"
          className="font-bold tracking-widest text-slate-300 transition-colors hover:text-sky-400"
        >
          TAKEOFF
        </Link>

        {settings.banner && (
          <p className="mt-6 border border-sky-700 bg-sky-950 px-3 py-2 text-sm text-sky-100">{settings.banner}</p>
        )}

        <h1 className="mt-8 text-3xl font-bold text-sky-300">
          Hey {session.user.name ?? "there"}
        </h1>
        {session.user.email && (
          <p className="mt-2 text-sm text-slate-400">{session.user.email}</p>
        )}

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Link href="/dashboard/participant" className={card}>
            <h2 className="text-lg font-semibold">Participant dash</h2>
            <p className="mt-1 text-sm text-slate-400">
              Your projects and submissions.
            </p>
          </Link>

          {isReviewer && (
            <Link href="/dashboard/reviewer" className={card}>
              <h2 className="text-lg font-semibold">Reviewer dash</h2>
              <p className="mt-1 text-sm text-slate-400">
                Review submitted projects.
              </p>
            </Link>
          )}

          {!isReviewer && settings.reviewerAppsOpen && (
            <Link href="/dashboard/apply" className={card}>
              <h2 className="text-lg font-semibold">Become a reviewer</h2>
              <p className="mt-1 text-sm text-slate-400">
                Apply to help review projects.
              </p>
            </Link>
          )}

          {isOrg && (
            <Link href="/dashboard/org" className={card}>
              <h2 className="text-lg font-semibold">Org dash</h2>
              <p className="mt-1 text-sm text-slate-400">
                Manage reviewers and the program.
              </p>
            </Link>
          )}

          {isOrg && (
            <Link href="/dashboard/admin" className={card}>
              <h2 className="text-lg font-semibold">Admin console</h2>
              <p className="mt-1 text-sm text-slate-400">
                Systems, queue and controls.
              </p>
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}
