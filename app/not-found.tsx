import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md space-y-4 p-6 pt-24">
      <h1>We couldn&apos;t find that page</h1>
      <p className="text-soft">Check the link, or ask the salon to send it again.</p>
      <Link className="btn" href="/">Go to the start page</Link>
    </main>
  );
}
