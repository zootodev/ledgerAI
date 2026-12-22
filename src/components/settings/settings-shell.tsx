"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { Tabs } from "@/components/ui/tabs";

export interface SettingsShellProps {
  active:
    | "profile"
    | "business"
    | "accounts"
    | "categories"
    | "rules"
    | "security"
    | "account";
  userName?: string;
  userEmail: string;
  businessName: string;
  onSignOut?: () => void;
  /** Show the read-only demo banner. */
  demo?: boolean | null;
  children: React.ReactNode;
}

export function SettingsShell({
  active,
  userName,
  userEmail,
  onSignOut,
  demo = null,
  children,
}: SettingsShellProps) {
  const router = useRouter();

  const paths: Record<string, string> = {
    profile: "/settings/profile",
    business: "/settings/business",
    accounts: "/settings/accounts",
    categories: "/settings/categories",
    rules: "/settings/rules",
    security: "/settings/security",
    account: "/settings/account",
  };

  return (
    <AppShell
      onSignOut={onSignOut}
      demo={demo}
      header={{
        title: "Settings",
        user: userName ? { name: userName, email: userEmail } : null,
      }}
    >
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Settings</h1>
        </div>

        <Tabs
          ariaLabel="Settings sections"
          value={active}
          onChange={(value: string) => router.push(paths[value] ?? "/settings/accounts")}
          items={[
            { value: "profile", label: "Profile" },
            { value: "business", label: "Business" },
            { value: "accounts", label: "Accounts" },
            { value: "categories", label: "Categories" },
            { value: "rules", label: "Rules" },
            { value: "security", label: "Security" },
            { value: "account", label: "Account" },
          ]}
        />

        {demo ? (
          <div className="space-y-3">
            <p id="demo-settings-readonly" className="text-sm text-muted">
              Settings are read-only in the demo.
            </p>
            <fieldset
              disabled
              aria-describedby="demo-settings-readonly"
              className="min-w-0 space-y-6"
            >
              <legend className="sr-only">Read-only demo settings</legend>
              {children}
            </fieldset>
          </div>
        ) : (
          children
        )}
      </div>
    </AppShell>
  );
}