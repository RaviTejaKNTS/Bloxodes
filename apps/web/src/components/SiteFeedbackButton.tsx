"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useLazyComponent } from "@/hooks/use-lazy-component";
import { cn } from "@/lib/utils";

type SiteFeedbackButtonProps = {
  className?: string;
  labelClassName?: string;
};

const loadPanel = () => import("@/components/SiteFeedbackPanel").then((module) => module.SiteFeedbackPanel);

export function SiteFeedbackButton({ className, labelClassName }: SiteFeedbackButtonProps) {
  const [open, setOpen] = useState(false);
  const [Panel, requestPanel] = useLazyComponent(loadPanel);
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        variant="ghost"
        className={cn(
          "h-auto justify-start rounded-none p-0 text-sm font-medium text-muted transition hover:bg-transparent hover:text-foreground",
          className
        )}
        aria-label="Give feedback to improve Bloxodes"
        aria-haspopup="dialog"
        aria-expanded={open}
        data-state={open ? "open" : "closed"}
        title="Give feedback to improve Bloxodes"
        onPointerEnter={requestPanel}
        onFocus={requestPanel}
        onClick={() => {
          requestPanel();
          setOpen(true);
        }}
      >
        <span className={cn("inline", labelClassName)}>Give feedback</span>
      </Button>
      {Panel ? <Panel open={open} onOpenChange={setOpen} triggerRef={triggerRef} /> : null}
    </>
  );
}
