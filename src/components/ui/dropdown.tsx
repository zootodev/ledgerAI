"use client";

import * as React from "react";
import Link from "next/link";
import { useRef, useEffect } from "react";
import { cn } from "@/lib/utils/cn";

const ITEM_CLASSES =
  "flex w-full items-center gap-2 rounded-field px-3 py-2 text-left text-sm transition-colors";

export interface DropdownItemProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  destructive?: boolean;
  icon?: React.ReactNode;
}

export function DropdownItem({
  className,
  destructive,
  icon,
  children,
  ...props
}: DropdownItemProps) {
  return (
    <button
      type="button"
      role="menuitem"
      className={cn(
        ITEM_CLASSES,
        destructive
          ? "text-danger hover:bg-danger-soft"
          : "text-foreground hover:bg-surface-subtle",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {icon}
      {children}
    </button>
  );
}

export interface DropdownLinkProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: string;
  icon?: React.ReactNode;
}

/**
 * A navigation entry in a dropdown menu. Rendered as a real anchor (Next Link)
 * so menu destinations keep browser affordances: middle-click/open-in-new-tab,
 * copy-link, and a status-bar URL. Actions such as "Sign out" stay buttons.
 */
export function DropdownLink({
  className,
  href,
  icon,
  children,
  ...props
}: DropdownLinkProps) {
  return (
    <Link
      href={href}
      role="menuitem"
      className={cn(ITEM_CLASSES, "text-foreground hover:bg-surface-subtle", className)}
      {...props}
    >
      {icon}
      {children}
    </Link>
  );
}

export interface DropdownProps {
  trigger:
    | React.ReactNode
    | ((props: DropdownTriggerRenderProps) => React.ReactNode);
  children: React.ReactNode;
  align?: "start" | "end";
  className?: string;
  menuClassName?: string;
  onOpenChange?: (open: boolean) => void;
}

export interface DropdownTriggerRenderProps {
  open: boolean;
  menuId: string;
}

/** Lightweight dropdown menu. Trigger should render a button or clickable element. */
export function Dropdown({
  trigger,
  children,
  align = "end",
  className,
  menuClassName,
  onOpenChange,
}: DropdownProps) {
  const [open, setOpen] = React.useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = React.useId();

  const setOpenState = React.useCallback(
    (nextOpen: boolean) => {
      setOpen(nextOpen);
      onOpenChange?.(nextOpen);
    },
    [onOpenChange],
  );

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenState(false);
      }
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenState(false);
        rootRef.current?.querySelector("button")?.focus();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open, setOpenState]);

  const renderedTrigger =
    typeof trigger === "function"
      ? trigger({ open, menuId })
      : trigger;

  return (
    <div ref={rootRef} className={cn("relative inline-block", className)}>
      <div onClick={() => setOpenState(!open)}>{renderedTrigger}</div>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          className={cn(
            "absolute z-30 mt-1 min-w-44 rounded-card border border-border bg-surface p-1.5 shadow-popover",
            align === "end" ? "right-0" : "left-0",
            menuClassName,
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}
