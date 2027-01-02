"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "@/components/ui/use-toast";

export function showActionFailureNotice(
  result: unknown,
  errorTitle: string,
  fallbackDescription?: string,
): boolean {
  if (isDemoActionResult(result)) return showDemoActionNotice(result);

  const description =
    typeof result === "object" &&
    result !== null &&
    "error" in result &&
    typeof result.error === "string"
      ? result.error
      : fallbackDescription;
  toast("danger", {
    title: errorTitle,
    description,
  });
  return false;
}

export function showDemoActionNotice(
  result: unknown,
): boolean {
  if (!isDemoActionResult(result)) return false;

  toast("info", {
    title: "Demo mode",
    description: (
      <span>
        Changes aren&apos;t saved in the demo. Create your own account to keep
        your work.{" "}
        <Link href="/signup" className="font-medium text-primary underline underline-offset-2">
          Create account
        </Link>
      </span>
    ),
  });
  return true;
}

export function useDemoActionNotice(
  result: unknown,
): boolean {
  const lastNotified = React.useRef<unknown>(null);

  React.useEffect(() => {
    if (!isDemoActionResult(result) || lastNotified.current === result) {
      return;
    }
    lastNotified.current = result;
    showDemoActionNotice(result);
  }, [result]);

  return isDemoActionResult(result);
}

function isDemoActionResult(result: unknown): result is { reason: "demo" } {
  return typeof result === "object" && result !== null && "reason" in result &&
    result.reason === "demo";
}
