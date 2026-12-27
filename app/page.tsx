import Link from "next/link";
import { Chairs } from "@/components/chairs";
import { Logo } from "@/components/logo";

const STEPS = [
  ["You share one link", "Put it on WhatsApp, Instagram or your shop window. No app to download."],
  ["They pick a chair and a time", "Only free times show, so two people can never take the same one."],
  ["Payment confirms it", "Unpaid times open up again after 15 minutes, ready for someone else."],
];

export default function Home() {
  return (
    <>
      <div className="on-brand bg-brand text-white">
        <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6 sm:px-8">
          <Logo />
          <nav className="flex items-center gap-5">
            <Link className="py-2.5 font-semibold hover:text-accent" href="/login">Log in</Link>
            <Link className="hidden rounded-full bg-white px-5 py-2.5 font-semibold text-ink hover:bg-pale sm:block" href="/signup">Set up your salon</Link>
          </nav>
        </header>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-8 sm:px-8 sm:pb-24 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:pt-14">
          <div className="space-y-6">
            <h1 className="text-5xl! leading-none! sm:text-7xl!">Keep every chair booked.</h1>
            <p className="max-w-lg text-xl text-pale">
              Ijokoo gives your salon its own booking page. Customers pick a time and pay, and you see the whole day in one calendar.
            </p>
            <Link className="btn text-lg" href="/signup">Set up your salon</Link>
          </div>
          <Chairs />
        </section>
      </div>

      <main className="mx-auto max-w-6xl space-y-16 px-5 py-16 sm:px-8 sm:py-20">
        <section className="space-y-10">
          <h2 className="max-w-xl font-display text-3xl! leading-tight tracking-[-0.015em] text-balance sm:text-4xl!">
            From your link to a paid booking in three steps
          </h2>
          <ol className="grid gap-8 md:grid-cols-3">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="space-y-2 border-t-3 border-brand pt-4">
                <h3 className="text-xl font-bold">{i + 1}. {title}</h3>
                <p className="text-soft">{text}</p>
              </li>
            ))}
          </ol>
        </section>
        <section className="flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-accent p-7 sm:p-11">
          <h2 className="font-display text-3xl! leading-tight tracking-[-0.015em]">Your first booking page takes minutes.</h2>
          <Link className="inline-flex min-h-12 items-center rounded-full bg-ink px-6 font-bold text-white hover:bg-brand" href="/signup">Set up your salon</Link>
        </section>
      </main>
    </>
  );
}
