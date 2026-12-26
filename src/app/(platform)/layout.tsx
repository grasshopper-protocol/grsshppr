import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { Compass, SquaresFour, CalendarDots } from "@phosphor-icons/react/dist/ssr";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserMenu } from "@/components/user-menu";
import { MobileNav } from "@/components/mobile-nav";
import { NavLink } from "@/components/nav-link";
import { NotificationBell } from "@/components/notification-bell";
import { CalendarConnectedNotice } from "@/modules/calendar/connected-notice";
import { PausedBanner } from "@/core/safety/paused-banner";

export default function PlatformLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-sm">
        <nav className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2">
              <Image src="/logo.svg" alt="" width={36} height={36} priority />
              <span className="text-base font-semibold tracking-tight text-foreground">Grsshppr</span>
            </Link>
            <div className="hidden items-center gap-1 sm:flex">
              <NavLink href="/explore" match={["/explore", "/mentor"]}>
                <Compass size={16} />
                Explore
              </NavLink>
              <NavLink href="/dashboard" match={["/dashboard"]}>
                <SquaresFour size={16} />
                Dashboard
              </NavLink>
              <NavLink href="/sessions" match={["/sessions", "/session"]}>
                <CalendarDots size={16} />
                Sessions
              </NavLink>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <MobileNav />
            <NotificationBell />
            <ThemeToggle />
            <UserMenu />
          </div>
        </nav>
      </header>
      <main className="flex-1">
        <div className="mx-auto max-w-5xl px-4 py-8">
          <Suspense>
            <PausedBanner />
          </Suspense>
          <Suspense>
            <CalendarConnectedNotice />
          </Suspense>
          {children}
        </div>
      </main>
    </>
  );
}
