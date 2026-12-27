"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-md space-y-4 p-6 pt-24">
      <h1>Something went wrong</h1>
      <p className="text-soft">Your data is safe. Try again, and if it keeps happening, check the server log.</p>
      <button className="btn" onClick={reset}>Try again</button>
    </main>
  );
}
