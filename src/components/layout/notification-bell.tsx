"use client";

import * as React from "react";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownLink } from "@/components/ui/dropdown";
import {
  buildNotificationItems,
  countUnreadNotifications,
  formatNotificationBadge,
  isNotificationSummary,
  type NotificationSummary,
} from "@/lib/notifications";

const CACHE_TTL_MS = 60_000;
const summaryCache = new Map<string, { summary: NotificationSummary; expiresAt: number }>();
const pendingRequests = new Map<string, Promise<NotificationSummary>>();
const demoLastSeenByBusiness = new Map<string, string>();

function localStorageKey(businessId: string): string {
  return `ledgerai:notifications:lastSeen:${businessId}`;
}

function readLastSeenAt(businessId: string, demo: boolean): string | null {
  if (demo) return demoLastSeenByBusiness.get(businessId) ?? null;

  try {
    const value = window.localStorage.getItem(localStorageKey(businessId));
    return value && Number.isFinite(Date.parse(value)) ? value : null;
  } catch (error) {
    console.warn("[notifications] Could not read last-seen state", error);
    return null;
  }
}

function writeLastSeenAt(
  businessId: string,
  demo: boolean,
  lastSeenAt: string,
): void {
  if (demo) {
    demoLastSeenByBusiness.set(businessId, lastSeenAt);
    return;
  }

  try {
    window.localStorage.setItem(localStorageKey(businessId), lastSeenAt);
  } catch (error) {
    console.error("[notifications] Could not save last-seen state", error);
  }
}

async function fetchSummary(cacheKey: string): Promise<NotificationSummary> {
  const cached = summaryCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.summary;

  const pending = pendingRequests.get(cacheKey);
  if (pending) return pending;

  const request = (async () => {
    const response = await fetch("/api/notifications", { cache: "no-store" });
    if (!response.ok) throw new Error("Notification request failed.");

    const payload: unknown = await response.json();
    if (!isNotificationSummary(payload)) {
      throw new Error("Notification response was invalid.");
    }

    summaryCache.set(cacheKey, {
      summary: payload,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });
    return payload;
  })();

  pendingRequests.set(cacheKey, request);
  try {
    return await request;
  } finally {
    pendingRequests.delete(cacheKey);
  }
}

export interface NotificationBellProps {
  cacheKey: string;
  demo: boolean;
}

export function NotificationBell({ cacheKey, demo }: NotificationBellProps) {
  const [summary, setSummary] = React.useState<NotificationSummary | null>(null);
  const [lastSeenAt, setLastSeenAt] = React.useState<string | null>(null);
  const [loadError, setLoadError] = React.useState(false);
  const pendingLastSeenAt = React.useRef<string | null>(null);

  const applySummary = React.useCallback(
    (next: NotificationSummary) => {
      setSummary(next);
      const effectiveDemo = demo || next.isDemo;
      const pendingSeenAt = pendingLastSeenAt.current;
      const storedSeenAt = pendingSeenAt ?? readLastSeenAt(next.businessId, effectiveDemo);
      if (pendingSeenAt) {
        writeLastSeenAt(next.businessId, effectiveDemo, pendingSeenAt);
        pendingLastSeenAt.current = null;
      }
      setLastSeenAt(storedSeenAt);
      setLoadError(false);
    },
    [demo],
  );

  React.useEffect(() => {
    let active = true;
    void fetchSummary(cacheKey)
      .then((next) => {
        if (active) applySummary(next);
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [applySummary, cacheKey]);

  const items = summary
    ? buildNotificationItems(
        demo && !summary.isDemo
          ? { ...summary, isDemo: true, imports: [] }
          : summary,
      )
    : [];
  const unreadCount = countUnreadNotifications(items, lastSeenAt);

  const handleOpenChange = React.useCallback(
    (open: boolean) => {
      if (!open) return;
      const seenAt = new Date().toISOString();
      setLastSeenAt(seenAt);
      pendingLastSeenAt.current = seenAt;
      if (summary) {
        writeLastSeenAt(summary.businessId, demo || summary.isDemo, seenAt);
      }
      void fetchSummary(cacheKey)
        .then(applySummary)
        .catch(() => setLoadError(true));
    },
    [applySummary, cacheKey, demo, summary],
  );

  return (
    <Dropdown
      onOpenChange={handleOpenChange}
      menuClassName="w-80 max-w-[calc(100vw-2rem)]"
      trigger={({ open, menuId }) => (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={`Notifications, ${unreadCount} unread`}
          aria-expanded={open}
          aria-controls={menuId}
          aria-haspopup="menu"
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
          {unreadCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-on-accent"
            >
              {formatNotificationBadge(unreadCount)}
            </span>
          )}
        </Button>
      )}
    >
      <div role="none" className="border-b border-border px-3 py-2">
        <p className="text-sm font-medium text-foreground">Notifications</p>
      </div>
      {loadError ? (
        <div className="px-3 py-3 text-sm text-danger" role="alert">
          Notifications couldn&apos;t load. Close and reopen the bell to retry.
        </div>
      ) : items.length === 0 ? (
        summary ? (
          <div className="px-3 py-3 text-sm text-muted" role="status">
            You&apos;re all caught up.
          </div>
        ) : (
          <div className="px-3 py-3 text-sm text-muted" role="status">
            Loading notifications...
          </div>
        )
      ) : (
        items.map((item) => {
          const unread =
            Date.parse(item.createdAt) >
            (lastSeenAt ? Date.parse(lastSeenAt) : -Infinity);
          return (
            <DropdownLink
              key={item.id}
              href={item.href}
              className={unread ? "font-semibold" : "text-secondary"}
            >
              <span className="min-w-0 flex-1">{item.label}</span>
              <time
                className="shrink-0 text-[10px] text-muted"
                dateTime={item.createdAt}
              >
                {new Intl.DateTimeFormat(undefined, {
                  month: "short",
                  day: "numeric",
                }).format(new Date(item.createdAt))}
              </time>
            </DropdownLink>
          );
        })
      )}
    </Dropdown>
  );
}
