"use client";

import * as React from "react";
import Link from "next/link";
import { Sidebar } from "@/components/layout/sidebar";
import { Header, type HeaderProps } from "@/components/layout/header";
import { MobileNav, MobileMenuButton } from "@/components/layout/mobile-nav";
import { Logo } from "@/components/layout/logo";
import { DemoBanner } from "@/components/layout/demo-banner";
import { DATA_CONTROLLER, HELP_PATH, PRIVACY_PATH, TERMS_PATH } from "@/lib/legal/constants";
import { cn } from "@/lib/utils/cn";

export interface AppShellProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Header props (title, user, actions) passed to the top bar. */
  header?: Omit<HeaderProps, "onMenuToggle" | "onSignOut" | "demo">;
  /** Called when the user picks "Sign out" from the user menu. */
  onSignOut?: () => void;
  /** Verified demo status; null hides restricted navigation until known. */
  demo?: boolean | null;
  children: React.ReactNode;
}

/** Authenticated app layout: sidebar + top bar + content. */
export function AppShell({
  header,
  onSignOut,
  demo = null,
  children,
  className,
}: AppShellProps) {
  const [navOpen, setNavOpen] = React.useState(false);

  return (
    <div className="flex min-h-screen w-full bg-background">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 border-r border-border bg-surface lg:block print:hidden">
        <Link
          href="/overview"
          className="flex h-14 items-center border-b border-border px-4"
          aria-label="LedgerAI, go to overview"
        >
          <Logo />
        </Link>
        <Sidebar demo={demo} />
      </aside>

      {/* Mobile nav drawer */}
      <MobileNav open={navOpen} onClose={() => setNavOpen(false)} demo={demo} />

      <div className="flex min-w-0 flex-1 flex-col">
        {demo && <DemoBanner />}
        <Header
          {...header}
          demo={demo}
          onSignOut={onSignOut}
          title={
            <span className="flex items-center gap-2">
              <MobileMenuButton onToggle={() => setNavOpen((o) => !o)} />
              {header?.title}
            </span>
          }
        />
        <main
          className={cn(
            "min-w-0 flex-1 overflow-x-hidden px-4 py-6 sm:px-6",
            className,
          )}
        >
          {children}
        </main>

        {/* Legal/help footer: Help, privacy notice and terms are always one
            click away from anywhere in the app, including demo mode. */}
        <footer className="border-t border-border px-4 py-3 sm:px-6 print:hidden">
          <p className="text-xs text-muted">
            <span>{`© ${new Date().getFullYear()} ${DATA_CONTROLLER}`}</span>
            {" · "}
            <Link
              href={HELP_PATH}
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Help
            </Link>
            {" · "}
            <Link
              href={PRIVACY_PATH}
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Privacy
            </Link>
            {" · "}
            <Link
              href={TERMS_PATH}
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Terms
            </Link>
          </p>
        </footer>
      </div>
    </div>
  );
}
