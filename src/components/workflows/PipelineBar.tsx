"use client";

import type { WorkflowStage } from "@/lib/types";
import { StageChip } from "./StageChip";

interface PipelineBarProps {
  stages: WorkflowStage[];
  activeStageId?: string;
  onStageClick?: (stageId: string) => void;
}

export function PipelineBar({ stages, activeStageId, onStageClick }: PipelineBarProps) {
  const sorted = [...stages].sort((a, b) => a.order - b.order);

  if (!sorted.length) {
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400">No stages defined.</p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-y-2">
      {sorted.map((stage, index) => (
        <StageChip
          key={stage.id}
          stage={stage}
          active={stage.id === activeStageId}
          onClick={onStageClick ? () => onStageClick(stage.id) : undefined}
          showArrow={index < sorted.length - 1}
        />
      ))}
    </div>
  );
}
