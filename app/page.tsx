"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SceneBackground from "@/components/SceneBackground";

const SLACK_URL = "https://app.slack.com/client/E09V59WQY1E/C0BATDA4MEF";
const RSVP_URL = "https://rsvp.hackclub.community/take-off";
const RSVP_COUNT_URL = "/api/rsvp-count";
const RSVP_FALLBACK = 49; //HERE REMEMBER TO CHANGE THE RSVP EVERY TIME TO HAVE NR: DONT DELETE THIS COMMENT PLS;)

const projects = [
  {
    title: "RC Plane",
    creator: "Hydrance",
    image: "/RC-plane.webp",
    description:
      "A 3D-printed RC plane from scratch. Lightweight PLA, brushless motors, flight controller, ESC, transmitter, receiver, GPS, and a handful of servos.",
  },
  {
    title: "Flight sensor",
    creator: "Limitens",
    image: "/flight-sensor.webp",
    description:
      "A keychain flight sensor that tracks the closest planes overhead using public flight data.",
  },
  {
    title: "Drone controller module",
    creator: "Abohisham",
    image: "/drone-pcb.webp",
    description:
      "A controller for a 4-motor drone, plus an IMU to figure out position and orientation.",
  },
  {
    title: "Rocket flight controller",
    creator: "dash.pt101",
    image: "/rocket-flight-controller.webp",
    description:
      "A rocket flight controller with TVC and active control, plus in-flight speed estimates.",
  },
  {
    title: "Desktop jet engine",
    creator: "Ryan",
    image: "/Desktop-jet-engine.webp",
    description: "A miniature turbojet replica powered by a DC motor.",
  },
  {
    title: "Hover",
    creator: "Shauryac",
    image: "/Hover.webp",
    description:
      "A custom mini racing/stunt drone with ML-assisted balancing, auto stunts, and semi-autonomous flight.",
  },
  {
    title: "RC transmitter",
    creator: "Yarne",
    image: "/RC-transmitter.jpg",
    description:
      "A 2.4GHz transmitter for drones, planes, and cars, built around the RP2040 and nRF24.",
  },
];

const buildIdeas: [string, string][] = [
  ["🛩️", "RC planes & drones"],
  ["📡", "Hobby radar / ADS-B"],
  ["📍", "Flight trackers"],
  ["🎮", "Aviation games"],
  ["🚀", "Rockets"],
  ["🎛️", "Instrument panels"],
  ["🕹️", "Flight sims & mods"],
];

const timeline = [
  { label: "RSVP", date: "now", state: "active" as const },
  { label: "Sponsors", date: "soon™", state: "upcoming" as const },
  { label: "Takeoff begins", date: "TBA", state: "upcoming" as const },
];

const faqs = [
  {
    q: "what is this?",
    a: "A YSWS (You Ship, We Ship) where you build aviation-related hardware or software, and we send prizes + funding for your build.",
  },
  {
    q: "is this legit?",
    a: "Hack Club is the world's largest community of teen makers and a 501(c)(3) nonprofit backed by tech leaders.",
  },
  {
    q: "I don't know any hardware or software!",
    a: "That's fine. Takeoff is beginner-friendly — there are starter projects and docs to help you learn as you go.",
  },
  {
    q: "who's eligible?",
    a: "You need to be 13–18 years old (inclusive) to be eligible.",
  },
  {
    q: "I have more questions",
    a: "Drop them in #takeoff-help on the Hack Club Slack — someone will get back to you.",
  },
];

const footerLinks = [
  {
    title: "resources",
    links: [
      { label: "Code of Conduct", href: "https://hackclub.com/conduct" },
      { label: "Hackatime", href: "https://hackatime.hackclub.com" },
      { label: "Hack Club Bank", href: "https://hackclub.com/bank" },
      {
        label: "Privacy & Terms",
        href: "https://hackclub.com/privacy-and-terms#hack-club-privacy-notice",
      },
    ],
  },
  {
    title: "hack club",
    links: [
      { label: "Home", href: "https://hackclub.com" },
      { label: "Team", href: "https://hackclub.com/team" },
      { label: "YSWS Directory", href: "https://ysws.hackclub.com" },
      { label: "Donate", href: "https://hackclub.com/philanthropy" },
    ],
  },
];

function Label({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-block rounded-full border border-amber-400/40 bg-amber-400/5 px-3 py-1 font-mono text-[11px] uppercase tracking-widest text-amber-300">
      {children}
    </span>
  );
}

export default function Home() {
  const [rsvpCount, setRsvpCount] = useState<number>(RSVP_FALLBACK);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    fetch("/api/me")
      .then((r) => r.json())
      .then((data) => setSignedIn(!!data.signedIn))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const res = await fetch(RSVP_COUNT_URL, { cache: "no-store" });
        if (!res.ok) throw new Error("no endpoint");
        const json = await res.json();
        if (!cancelled && typeof json.count === "number") setRsvpCount(json.count);
      } catch {
        // stay on fallback
      }
    };
    tick();
    const id = setInterval(tick, 10000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  return (
    <div className="relative min-h-screen bg-[#0a1220] text-white">
      {/* Background stays put — no scroll parallax, no repaints */}
        <SceneBackground />

      {/* Decorative sticker layer — clipped so it can't hit the copy */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[820px] select-none overflow-hidden">
        <img
          src="/flag-standalone.png"
          alt=""
          aria-hidden="true"
          className="hidden md:block absolute top-48 left-4 w-45 rotate-12 opacity-70"
        />
        <img
          src="/flag-standalone-bw.webp"
          alt=""
          aria-hidden="true"
          className="hidden md:block absolute top-64 right-8 w-48 opacity-60"
        />
        <img
          src="/airplane.png"
          alt=""
          aria-hidden="true"
          className="hidden lg:block absolute top-32 right-24 w-60 -rotate-12 opacity-50"
        />
      </div>

      {/* Fixed glass navbar */}
      <header className="fixed inset-x-0 top-0 z-40 flex justify-center px-4 pt-4">
        <nav className="flex w-full max-w-6xl items-center justify-between rounded-2xl border border-white/15 bg-slate-950/70 px-5 py-3 shadow-xl backdrop-blur-md">
          <Link
            href="/"
            className="font-mono text-sm font-bold tracking-widest text-amber-300"
          >
            TAKEOFF
          </Link>
          <div className="hidden items-center gap-6 text-sm text-slate-200 sm:flex">
            <a href="#about" className="transition-colors hover:text-amber-300">
              about
            </a>
            <a href="#how" className="transition-colors hover:text-amber-300">
              how it works
            </a>
            <a href="#showcase" className="transition-colors hover:text-amber-300">
              projects
            </a>
            <a href="#faq" className="transition-colors hover:text-amber-300">
              faq
            </a>
            <a
              href={SLACK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-amber-300"
            >
              slack
            </a>
          </div>
          <Link
            href={signedIn ? "/dashboard" : "/login"}
            className="rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-semibold transition-colors hover:border-amber-300 hover:text-amber-300"
          >
            {signedIn ? "dashboard" : "sign in"}
          </Link>
        </nav>
      </header>

      <main className="relative z-10 pt-32">
        {/* HERO */}
        <section id="about" className="mx-auto max-w-4xl px-6 text-center">
          <Label>hack club ysws · ages 13–18</Label>
          <h1 className="mt-6 font-mono text-6xl font-bold tracking-tight text-white drop-shadow-[0_8px_40px_rgba(251,191,36,0.15)] sm:text-8xl">
            TAKEOFF
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-slate-300 sm:text-xl">
            Build something aviation-shaped — a drone, an RC plane, a rocket,
            a little ADS-B tracker, a flight sim mod — and we&apos;ll help fund
            the build. Prizes are, obviously, aviation-themed.
          </p>

          <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
            <a
              href={RSVP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-amber-400 px-8 py-3.5 font-bold text-slate-950 transition-transform hover:scale-105 hover:bg-amber-300"
            >
              RSVP for Takeoff
            </a>
            <a
              href={SLACK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-white/25 bg-slate-950/50 px-8 py-3.5 font-semibold text-white backdrop-blur transition-colors hover:border-amber-300 hover:text-amber-300"
            >
              Join the Slack
            </a>
          </div>

          <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-slate-950/65 px-4 py-1.5 text-sm backdrop-blur">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-400" />
            </span>
            <span className="font-semibold text-amber-300">
              {rsvpCount.toLocaleString()}
            </span>
            <span className="text-slate-300">RSVP&apos;d</span>
          </div>
        </section>

        {/* TIMELINE */}
        <section className="mx-auto mt-32 max-w-4xl px-6">
          <div className="text-center">
            <Label>status</Label>
            <h2 className="mt-3 text-2xl font-bold sm:text-3xl">
              where we&apos;re at
            </h2>
          </div>
          <div className="relative mt-12">
            <div className="absolute left-2 right-2 top-2 hidden h-px bg-white/10 md:block" />
            <div className="relative flex flex-col gap-8 md:flex-row md:justify-between md:gap-0">
              {timeline.map((step) => (
                <div
                  key={step.label}
                  className="flex items-center gap-3 md:flex-1 md:flex-col md:gap-2"
                >
                  <div
                    className={`z-10 h-3 w-3 shrink-0 rounded-full ${
                      step.state === "active"
                        ? "bg-amber-400 ring-4 ring-amber-400/25 animate-pulse"
                        : "bg-slate-600"
                    }`}
                  />
                  <div className="md:text-center">
                    <div
                      className={`text-sm font-semibold ${
                        step.state === "active"
                          ? "text-amber-300"
                          : "text-slate-200"
                      }`}
                    >
                      {step.label}
                    </div>
                    <div className="font-mono text-xs text-slate-500">
                      {step.date}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* WHAT COUNTS */}
        <section className="mx-auto mt-32 max-w-4xl px-6 text-center">
          <Label>what counts</Label>
          <h2 className="mt-3 text-2xl font-bold sm:text-3xl">
            If it flies (or pretends to), ship it
          </h2>
          <p className="mt-3 text-sm text-slate-400">
            Not sure whether your idea counts? Ask in{" "}
            <span className="text-amber-300">#takeoff-help</span> — nobody
            will bite.
          </p>

          <div className="mt-8 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
            {buildIdeas.map(([emoji, label]) => (
              <div
                key={label}
                className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-left transition-colors hover:border-amber-400/50 hover:bg-white/[0.06]"
              >
                <div className="text-2xl">{emoji}</div>
                <div className="mt-2 text-slate-200">{label}</div>
              </div>
            ))}
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section id="how" className="mx-auto mt-32 max-w-4xl px-6">
          <div className="text-center">
            <Label>how it works</Label>
            <h2 className="mt-3 text-2xl font-bold sm:text-3xl">
              blueprints → runway → box at your door
            </h2>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              {
                n: "01",
                t: "Design",
                d: (
                  <>
                    Sketch out the project and journal your progress. Track
                    code/design hours with{" "}
                    <a
                      href="https://hackatime.hackclub.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-amber-300 underline decoration-amber-300/40 underline-offset-2 hover:decoration-amber-300"
                    >
                      Hackatime
                    </a>{" "}
                    as evidence.
                  </>
                ),
              },
              {
                n: "02",
                t: "Ship",
                d: <>Submit your build to Takeoff and get funding to build it IRL.</>,
              },
              {
                n: "03",
                t: "Prizes",
                d: <>Trade your hours for aviation gear in the shop — use it on your next project.</>,
              },
            ].map((step) => (
              <div
                key={step.n}
                className="rounded-xl border border-white/10 bg-white/[0.03] p-5"
              >
                <div className="font-mono text-xs text-amber-300">
                  {step.n} //
                </div>
                <h3 className="mt-1 text-lg font-bold">{step.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  {step.d}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* SHOWCASE */}
        <section id="showcase" className="mx-auto mt-32 max-w-5xl px-6">
          <div className="text-center">
            <Label>from the last round</Label>
            <h2 className="mt-3 text-2xl font-bold sm:text-3xl">
              [previous submissions]
            </h2>
          </div>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <div
                key={p.title}
                className="group relative min-h-64 overflow-hidden rounded-xl border border-white/15 bg-cover bg-center p-5 shadow-lg shadow-black/40"
                style={{ backgroundImage: `url('${p.image}')` }}
              >
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/75 to-slate-900/30" />
                <div className="relative z-10 flex h-full flex-col justify-end">
                  <h3 className="text-lg font-bold text-white">{p.title}</h3>
                  <div className="font-mono text-xs text-amber-300">
                    by {p.creator}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-200">
                    {p.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto mt-32 max-w-2xl px-6">
          <div className="text-center">
            <Label>faq</Label>
            <h2 className="mt-3 text-2xl font-bold sm:text-3xl">
              things people actually ask
            </h2>
          </div>

          <div className="mt-8 divide-y divide-white/10 rounded-xl border border-white/10 bg-white/[0.03] px-5">
            {faqs.map((f) => (
              <details key={f.q} name="faq" className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-slate-100">
                  <span className="font-semibold">{f.q}</span>
                  <span className="font-mono text-amber-300 transition-transform group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  {f.a}
                </p>
              </details>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <a
              href={RSVP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-amber-400 px-7 py-3 font-bold text-slate-950 transition-colors hover:bg-amber-300"
            >
              RSVP Now
            </a>
            <a
              href={SLACK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-white/25 px-7 py-3 font-semibold text-white transition-colors hover:border-amber-300 hover:text-amber-300"
            >
              Ask in #takeoff-help
            </a>
          </div>
        </section>

        {/* RESOURCES */}
        <section className="mx-auto mt-32 max-w-5xl px-6">
          <div className="grid grid-cols-2 gap-8 border-t border-white/10 pt-10 text-left md:grid-cols-3">
            {footerLinks.map((col) => (
              <div key={col.title}>
                <h3 className="mb-4 font-mono text-xs uppercase tracking-widest text-amber-300">
                  {col.title}
                </h3>
                <ul className="space-y-2 text-sm">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-slate-400 transition-colors hover:text-amber-300"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <div>
              <h3 className="mb-4 font-mono text-xs uppercase tracking-widest text-amber-300">
                takeoff
              </h3>
              <ul className="space-y-2 text-sm">
                <li>
                  <a
                    href={SLACK_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-slate-400 transition-colors hover:text-amber-300"
                  >
                    Slack
                  </a>
                </li>
                <li>
                  <a
                    href={RSVP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-slate-400 transition-colors hover:text-amber-300"
                  >
                    RSVP
                  </a>
                </li>
                <li>
                  <Link
                    href={signedIn ? "/dashboard" : "/login"}
                    className="text-slate-400 transition-colors hover:text-amber-300"
                  >
                    {signedIn ? "Dashboard" : "Sign in"}
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* FOOTER */}
        <footer className="mx-auto mb-16 mt-24 max-w-3xl px-6 text-center text-sm text-slate-500">
          <p>
            Takeoff is a{" "}
            <a
              href="https://hackclub.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-300 hover:underline"
            >
              Hack Club
            </a>{" "}
            YSWS. Hack Club is a 501(c)(3) nonprofit run by teenagers, for
            teenagers.
          </p>
          <p className="mt-2">
            Questions? Ping <span className="text-slate-300">#takeoff-help</span>{" "}
            on{" "}
            <a
              href={SLACK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-300 hover:underline"
            >
              the Slack
            </a>
            .
          </p>
          <p className="mt-6 text-xs text-slate-600">
            🏳️ built with love, (Abohisham and Java Junkie orgs...)
          </p>
        </footer>
      </main>
    </div>
  );
}