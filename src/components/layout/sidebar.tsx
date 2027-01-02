"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_SECTIONS } from "@/constants/navigation";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils/cn";
import { useAskV2Availability } from "@/components/layout/ask-v2-availability";

export interface SidebarProps extends React.HTMLAttributes<HTMLElement> {
  onNavigate?: () => void;
  /** Null means the verified session is not available yet. */
  demo?: boolean | null;
}

function SidebarNavLink({
  href,
  label,
  badge,
  icon: Icon,
  active,
  onNavigate,
}: {
  href: string;
  label: string;
  badge?: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex items-center gap-2.5 rounded-field px-3 py-2 text-sm font-medium transition-colors",
        active
          ? "bg-brand-soft/70 text-brand-strong"
          : "text-secondary hover:bg-surface-subtle/70 hover:text-foreground",
      )}
    >
      {active && (
        <span className="absolute inset-y-1.5 left-0 w-0.5 bg-brand" aria-hidden="true" />
      )}
      <Icon
        className={cn("h-4.5 w-4.5", active ? "text-brand" : "text-muted group-hover:text-secondary")}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {badge && (
        <Badge className="px-1.5 text-[10px]">
          {badge}
        </Badge>
      )}
    </Link>
  );
}

export function Sidebar({ onNavigate, demo = null, className }: SidebarProps) {
  const pathname = usePathname();
  const askAvailable = useAskV2Availability();

  return (
    <nav aria-label="Main" className={cn("flex h-full flex-col gap-5 px-3 py-5", className)}>
      {NAV_SECTIONS.map((section) => {
        const demoFilteredItems = demo !== false
          ? section.items.filter(
              (item) => item.href !== "/import" && !item.href.startsWith("/ask"),
            )
          : section.items;
        const items = askAvailable
          ? demoFilteredItems
          : demoFilteredItems.filter((item) => item.href !== "/ask-v2");
        if (items.length === 0) return null;
        return (
          <div key={section.title} className="flex flex-col">
            <p className="px-3 pb-1.5 text-[11px] font-medium text-subtle">
              {section.title}
            </p>
            <div className="flex flex-col gap-0.5">
              {items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <SidebarNavLink
                    key={item.href}
                    href={item.href}
                    label={item.label}
                    badge={item.badge}
                    icon={item.icon}
                    active={active}
                    onNavigate={onNavigate}
                  />
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );
}
