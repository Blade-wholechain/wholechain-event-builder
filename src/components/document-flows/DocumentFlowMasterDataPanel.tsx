"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight } from "lucide-react";
import type { DocumentFlowNode } from "@/lib/types";
import { documentFlowNodeToProposal } from "@/lib/document-flow-storage";
import { EditableEventConfirmation } from "@/components/EditableEventConfirmation";

interface DocumentFlowMasterDataPanelProps {
  nodes: DocumentFlowNode[];
  onConfirm: (nodeId: string, fields: DocumentFlowNode["fields"]) => void;
  onUnconfirm: (nodeId: string) => void;
}

export function DocumentFlowMasterDataPanel({
  nodes,
  onConfirm,
  onUnconfirm,
}: DocumentFlowMasterDataPanelProps) {
  const [expanded, setExpanded] = useState(
    () => nodes.some((node) => !node.confirmed && !node.submitted)
  );

  const sorted = useMemo(
    () => [...nodes].sort((a, b) => (a.order ?? 999) - (b.order ?? 999)),
    [nodes]
  );

  if (!sorted.length) {
    return null;
  }

  const pendingCount = sorted.filter((node) => !node.confirmed && !node.submitted).length;
  const allDone = pendingCount === 0;

  const firstOpenIndex = sorted.findIndex((node) => !node.confirmed && !node.submitted);

  return (
    <div
      className={`rounded-xl border ${
        allDone
          ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/20"
          : "border-amber-200 bg-amber-50/80 dark:border-amber-800 dark:bg-amber-950/30"
      }`}
    >
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left"
      >
        {allDone ? (
          <ChevronDown className={`w-4 h-4 text-emerald-600 transition-transform ${expanded ? "" : "-rotate-90"}`} />
        ) : (
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />
        )}
        <div className="flex-1 min-w-0">
          <p
            className={`text-sm font-semibold ${
              allDone
                ? "text-emerald-800 dark:text-emerald-200"
                : "text-amber-900 dark:text-amber-100"
            }`}
          >
            {allDone
              ? `${sorted.length} product/location record(s) ready`
              : `${pendingCount} new product/location record(s) need review before events`}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            {expanded
              ? "Confirm each table below, then confirm events on the diagram."
              : "Click to review and create required master data in Wholechain."}
          </p>
        </div>
        {!expanded && !allDone && <ChevronRight className="w-4 h-4 text-amber-700" />}
      </button>

      {expanded && (
        <div className="px-4 pb-4 space-y-3 border-t border-amber-200/80 dark:border-amber-800/80 pt-3">
          {sorted.map((node, index) => {
            const locked =
              !node.submitted &&
              !node.confirmed &&
              index > firstOpenIndex &&
              firstOpenIndex !== -1;

            return (
              <EditableEventConfirmation
                key={node.id}
                proposal={documentFlowNodeToProposal(node)}
                confirmed={node.confirmed}
                submitted={node.submitted}
                locked={locked}
                active={!node.submitted && !node.confirmed && index === firstOpenIndex}
                stageIndex={node.order}
                onConfirm={(proposal) => onConfirm(node.id, proposal.fields)}
                onUnconfirm={() => onUnconfirm(node.id)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
