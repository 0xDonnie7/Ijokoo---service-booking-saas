import Link from "next/link";
import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="on-brand rounded-b-3xl bg-brand px-6 pb-24 pt-8 text-white">
        <div className="mx-auto max-w-md">
          <Link href="/" aria-label="Ijokoo home"><Logo /></Link>
        </div>
      </header>
      <main className="mx-auto -mt-16 max-w-md px-4 pb-10">
        <div className="card space-y-5 p-6! sm:p-8!">{children}</div>
      </main>
    </>
  );
}
