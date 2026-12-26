"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { isNavActive } from "@/lib/nav-active";
import { cn } from "@/lib/utils";

/**
 * App nav item (#289): the current section gets aria-current, full-strength
 * text and a grass underline (growth colour, DESIGN.md rule 5).
 */
export function NavLink({
  href,
  match = [href],
  children,
}: {
  href: string;
  match?: readonly string[];
  children: ReactNode;
}) {
  const active = isNavActive(usePathname() ?? "", match);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors hover:text-foreground",
        active ? "text-foreground" : "text-muted-foreground",
      )}
    >
      {children}
      {active && (
        <span aria-hidden className="absolute inset-x-3 -bottom-[11px] h-0.5 rounded-full bg-growth-ring-new" />
      )}
    </Link>
  );
}
