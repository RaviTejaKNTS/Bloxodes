"use client";

import type { RefObject } from "react";
import Link from "next/link";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import type { GameTopNavContext } from "@/lib/game-top-nav-types";
import { cn } from "@/lib/utils";

type SiteToolsMenuProps = {
  tools: GameTopNavContext["tools"];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigate?: () => void;
  triggerId: string;
  triggerRef: RefObject<HTMLButtonElement>;
};

/** Loaded by SiteTopNav the first time someone reaches for the Tools tab. */
export function SiteToolsMenu({ tools, open, onOpenChange, onNavigate, triggerId, triggerRef }: SiteToolsMenuProps) {
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      {/* Positions the menu under the real button, which stays mounted so it never loses focus. */}
      <DropdownMenuTrigger asChild>
        <span aria-hidden className="pointer-events-none absolute inset-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-64"
        aria-labelledby={triggerId}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus();
        }}
      >
        {tools.map((tool) => (
          <DropdownMenuItem key={tool.href} asChild className={cn(tool.active ? "bg-surface-muted font-medium text-foreground" : "")}>
            <Link href={tool.href} prefetch={false} onClick={onNavigate} aria-current={tool.active ? "page" : undefined}>
              {tool.label}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
