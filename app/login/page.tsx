import { signIn } from "@/auth";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-slate-950 px-6 text-white">
      <h1 className="font-mono text-5xl font-bold uppercase tracking-widest text-sky-300">
        Takeoff
      </h1>
      <p className="text-slate-400">Sign in with Hack Club Auth?</p>
      <form
        action={async () => {
          "use server";
          await signIn("hackclub", { redirectTo: "/dashboard" });
        }}
      >
        <button className="rounded-none bg-red-500 px-8 py-3 font-semibold text-white transition hover:bg-sky-400">
          Sign in with Hack Club
        </button>
      </form>
    </main>
  );
}