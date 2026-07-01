"use client";

import type { WorkflowStage } from "@/lib/types";
import { getEventTypeMeta } from "@/lib/event-types";
import { cn } from "@/lib/cn";

interface StageChipProps {
  stage: Pick<WorkflowStage, "eventType" | "label">;
  active?: boolean;
  onClick?: () => void;
  showArrow?: boolean;
  size?: "sm" | "md";
  className?: string;
}

export function StageChip({
  stage,
  active = false,
  onClick,
  showArrow = false,
  size = "md",
  className,
}: StageChipProps) {
  const meta = getEventTypeMeta(stage.eventType);
  const displayLabel = stage.label?.trim() || meta.shortLabel;

  const Component = onClick ? "button" : "div";

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Component
        type={onClick ? "button" : undefined}
        onClick={
          onClick
            ? (event) => {
                event.stopPropagation();
                onClick();
              }
            : undefined
        }
        className={cn(
          "rounded-lg border font-medium transition-colors",
          size === "sm" ? "px-2 py-1 text-xs" : "px-3 py-1.5 text-sm",
          meta.borderClass,
          meta.bgClass,
          meta.colorClass,
          active && "ring-2 ring-wholechain-500 ring-offset-1 dark:ring-offset-slate-900",
          onClick && "hover:opacity-90 cursor-pointer"
        )}
      >
        {displayLabel}
      </Component>
      {showArrow && (
        <span className="text-slate-300 dark:text-slate-600 px-0.5" aria-hidden>
          →
        </span>
      )}
    </div>
  );
}
