"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const path = usePathname();
  const active = href === "/dashboard"
    ? path === href || path.startsWith("/dashboard/bookings")
    : path.startsWith(href);
  return (
    <Link href={href} aria-current={active ? "page" : undefined}
      className={`whitespace-nowrap rounded-full px-4 py-2.5 ${active ? "bg-white font-semibold text-ink" : "text-pale hover:text-white"}`}>
      {children}
    </Link>
  );
}
