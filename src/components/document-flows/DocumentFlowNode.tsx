"use client";

import { memo, useEffect, useState } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { AlertTriangle, Check, CheckCircle2, Lock, Boxes } from "lucide-react";
import type { ConfirmationFieldProposal, DocumentFlowNode } from "@/lib/types";
import { getEventTypeMeta } from "@/lib/event-types";
import type { WholechainEventType } from "@/lib/types";
import { DOCUMENT_FLOW_NODE_WIDTH } from "@/lib/document-flow-layout";

export interface DocumentFlowNodeData {
  node: DocumentFlowNode;
  locked: boolean;
  masterDataPending: boolean;
  active: boolean;
  onFieldChange: (nodeId: string, fieldIndex: number, value: string) => void;
  onConfirm: (nodeId: string, fields: ConfirmationFieldProposal[]) => void;
  onUnconfirm: (nodeId: string) => void;
  [key: string]: unknown;
}

function DocumentFlowNodeComponent({ data }: NodeProps) {
  const nodeData = data as DocumentFlowNodeData;
  const { node, locked, masterDataPending, active, onFieldChange, onConfirm, onUnconfirm } = nodeData;

  const [fields, setFields] = useState(node.fields);
  const [isConfirmed, setIsConfirmed] = useState(node.confirmed);

  useEffect(() => {
    setFields(node.fields);
  }, [node.id, node.fields]);

  useEffect(() => {
    setIsConfirmed(node.confirmed);
  }, [node.confirmed]);

  const meta = node.eventType ? getEventTypeMeta(node.eventType as WholechainEventType) : null;
  const styles = {
    border: meta?.borderClass ?? "border-slate-300 dark:border-slate-600",
    bg: meta?.bgClass ?? "bg-white dark:bg-slate-900",
    text: meta?.colorClass ?? "text-slate-800 dark:text-slate-200",
  };

  const unlockForEdit = () => {
    if (!isConfirmed || node.submitted || locked) return;
    setIsConfirmed(false);
    onUnconfirm(node.id);
  };

  const updateField = (index: number, value: string) => {
    if (locked || node.submitted) return;
    if (isConfirmed) unlockForEdit();
    const next = fields.map((field, i) => (i === index ? { ...field, value } : field));
    setFields(next);
    onFieldChange(node.id, index, value);
  };

  const handleConfirm = () => {
    onConfirm(node.id, fields);
    setIsConfirmed(true);
  };

  const hasEmptyFields = fields.some((field) => !field.value.trim());

  if (locked) {
    return (
      <div
        className={`rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 shadow-sm opacity-80`}
        style={{ width: DOCUMENT_FLOW_NODE_WIDTH }}
      >
        <Handle type="target" position={Position.Left} className="!bg-slate-400 !w-2 !h-2" />
        <div className="px-3 py-4 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <Lock className="w-4 h-4 flex-shrink-0" />
          <div>
            <p className="font-medium text-slate-700 dark:text-slate-300">{node.title}</p>
            <p className="text-xs mt-0.5">
              {masterDataPending
                ? "Confirm products and locations first"
                : "Confirm prior events first"}
            </p>
          </div>
        </div>
        <Handle type="source" position={Position.Right} className="!bg-slate-400 !w-2 !h-2" />
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl border-2 shadow-sm ${styles.border} ${styles.bg} ${
        node.submitted
          ? "opacity-90"
          : isConfirmed
            ? "border-emerald-400 dark:border-emerald-600"
            : active
              ? "ring-2 ring-wholechain-500/30 border-wholechain-500"
              : ""
      }`}
      style={{ width: DOCUMENT_FLOW_NODE_WIDTH }}
    >
      <Handle type="target" position={Position.Left} className="!bg-slate-400 !w-2 !h-2" />

      <div className={`px-3 py-2 border-b ${styles.border} flex items-start gap-2`}>
        <Boxes className={`w-4 h-4 mt-0.5 flex-shrink-0 ${styles.text}`} />
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-semibold ${styles.text}`}>{node.title}</p>
          <p className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {node.eventType}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          {node.submitted ? (
            <CheckCircle2 className="w-4 h-4 text-slate-500" aria-label="Submitted" />
          ) : isConfirmed ? (
            <Check className="w-4 h-4 text-emerald-600" aria-label="Confirmed" />
          ) : hasEmptyFields ? (
            <AlertTriangle className="w-4 h-4 text-amber-500" aria-label="Missing fields" />
          ) : null}
        </div>
      </div>

      <div className="px-2 py-2 max-h-[320px] overflow-y-auto nodrag nopan nowheel">
        <table className="w-full text-xs border-collapse">
          <tbody>
            {fields.map((field, index) => (
              <tr
                key={`${field.key}-${index}`}
                className="border-b border-slate-100 dark:border-slate-800 last:border-0"
              >
                <td className="py-1.5 pr-2 pl-1 text-slate-500 dark:text-slate-400 align-top w-[38%] font-medium">
                  {field.label}
                </td>
                <td className="py-1 pr-1 align-top">
                  {node.submitted ? (
                    <span className="text-slate-900 dark:text-slate-100 break-all">{field.value}</span>
                  ) : (
                    <input
                      type="text"
                      value={field.value}
                      onMouseDown={(event) => event.stopPropagation()}
                      onPointerDown={(event) => event.stopPropagation()}
                      onFocus={() => {
                        if (isConfirmed) unlockForEdit();
                      }}
                      onChange={(event) => updateField(index, event.target.value)}
                      className={`w-full rounded border px-2 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-wholechain-500/40 ${
                        isConfirmed
                          ? "border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20"
                          : "border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-950"
                      }`}
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {node.submitError && (
        <p className="px-3 text-[10px] text-red-600 dark:text-red-400 truncate">{node.submitError}</p>
      )}

      <div className="px-3 py-2 border-t border-slate-200/80 dark:border-slate-700/80 nodrag nopan">
        {node.submitted ? (
          <p className="text-[11px] text-slate-500 font-medium">Submitted to Wholechain</p>
        ) : isConfirmed ? (
          <button
            type="button"
            onClick={unlockForEdit}
            className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:underline"
          >
            Confirmed — click to edit
          </button>
        ) : (
          <button
            type="button"
            onClick={handleConfirm}
            className="w-full px-3 py-1.5 text-xs font-semibold rounded-lg bg-wholechain-500 text-white hover:bg-wholechain-600"
          >
            Confirm
          </button>
        )}
      </div>

      <Handle type="source" position={Position.Right} className="!bg-slate-400 !w-2 !h-2" />
    </div>
  );
}

export const DocumentFlowNodeCard = memo(DocumentFlowNodeComponent);
