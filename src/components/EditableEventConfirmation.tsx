"use client";

import { useEffect, useState } from "react";
import { Check, Lock, Pencil } from "lucide-react";
import type { ConfirmationProposal, ConfirmationFieldProposal } from "@/lib/types";
import { getProposalKind } from "@/lib/confirmation-blocks";

interface EditableEventConfirmationProps {
  proposal: ConfirmationProposal;
  confirmed?: boolean;
  submitted?: boolean;
  locked?: boolean;
  active?: boolean;
  stageIndex?: number;
  onConfirm: (proposal: ConfirmationProposal) => void;
  onUnconfirm?: () => void;
}

function getKindLabel(proposal: ConfirmationProposal): string {
  const kind = getProposalKind(proposal);
  if (kind === "event") {
    return `Event type: ${proposal.eventType ?? "event"}`;
  }
  if (kind === "product") {
    return "New product";
  }
  return "New location";
}

export function EditableEventConfirmation({
  proposal,
  confirmed = false,
  submitted = false,
  locked = false,
  active = false,
  stageIndex,
  onConfirm,
  onUnconfirm,
}: EditableEventConfirmationProps) {
  const [fields, setFields] = useState<ConfirmationFieldProposal[]>(proposal.fields);
  const [isConfirmed, setIsConfirmed] = useState(confirmed);

  useEffect(() => {
    setFields(proposal.fields);
  }, [proposal.id]);

  useEffect(() => {
    setIsConfirmed(confirmed);
  }, [confirmed]);

  const unlockForEdit = () => {
    if (!isConfirmed || submitted || locked) {
      return;
    }
    setIsConfirmed(false);
    onUnconfirm?.();
  };

  const updateField = (index: number, value: string) => {
    if (locked || submitted) {
      return;
    }
    if (isConfirmed) {
      unlockForEdit();
    }
    setFields((current) =>
      current.map((field, i) => (i === index ? { ...field, value } : field))
    );
  };

  const handleConfirm = () => {
    onConfirm({ ...proposal, fields });
    setIsConfirmed(true);
  };

  if (locked) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 p-4 opacity-70">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400 flex items-center gap-2">
          <Lock className="w-4 h-4" />
          {proposal.title}
          {stageIndex ? <span className="text-xs">(Stage {stageIndex})</span> : null}
        </p>
        <p className="text-xs text-slate-400 mt-1">
          Confirm the previous item first to unlock this table.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl border-2 p-4 ${
        submitted
          ? "border-slate-300 bg-slate-50/80 dark:border-slate-600 dark:bg-slate-900/40 opacity-90"
          : isConfirmed
            ? "border-emerald-400 bg-emerald-50/80 dark:border-emerald-700 dark:bg-emerald-950/30"
            : active
              ? "border-wholechain-500 bg-wholechain-50/60 dark:border-wholechain-500 dark:bg-wholechain-950/30 ring-2 ring-wholechain-500/20"
              : "border-wholechain-400 bg-wholechain-50/50 dark:border-wholechain-600 dark:bg-wholechain-950/20"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
        <div>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            {submitted ? (
              <Check className="w-4 h-4 text-slate-500" />
            ) : isConfirmed ? (
              <Check className="w-4 h-4 text-emerald-600" />
            ) : (
              <Pencil className="w-4 h-4 text-wholechain-600" />
            )}
            {proposal.title}
            {active && !isConfirmed && !submitted && (
              <span className="text-[10px] font-semibold uppercase tracking-wide text-wholechain-600 dark:text-wholechain-400">
                Active
              </span>
            )}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 capitalize">
            {getKindLabel(proposal)}
          </p>
        </div>
        {isConfirmed && !submitted && (
          <span className="text-[11px] font-medium uppercase tracking-wide text-emerald-700 dark:text-emerald-300 bg-white/80 dark:bg-slate-900/80 px-2 py-1 rounded-full border border-emerald-200 dark:border-emerald-800">
            Confirmed — click a value to edit
          </span>
        )}
        {!isConfirmed && !submitted && (
          <span className="text-[11px] font-medium uppercase tracking-wide text-wholechain-700 dark:text-wholechain-300 bg-white/80 dark:bg-slate-900/80 px-2 py-1 rounded-full border border-wholechain-200 dark:border-wholechain-800">
            Editable — click any value to change it
          </span>
        )}
      </div>

      {!isConfirmed && !submitted && (
        <p className="text-xs text-slate-600 dark:text-slate-300 mb-3 leading-relaxed">
          Edit values below, then click <strong>Confirm</strong> to lock this table and unlock the
          next. You can edit again anytime before submitting to Wholechain.
        </p>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
        <table className="w-full text-sm border-collapse min-w-[400px]">
          <thead>
            <tr>
              <th className="text-left px-3 py-2 bg-slate-100 dark:bg-slate-800 font-medium text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700 w-2/5">
                Field
              </th>
              <th className="text-left px-3 py-2 bg-slate-100 dark:bg-slate-800 font-medium text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                Value
              </th>
            </tr>
          </thead>
          <tbody>
            {fields.map((field, index) => (
              <tr
                key={`${field.key}-${index}`}
                className="border-b border-slate-100 dark:border-slate-800 last:border-0"
              >
                <td className="px-3 py-2 text-slate-600 dark:text-slate-400 align-top font-medium">
                  {field.label}
                </td>
                <td className="px-3 py-2 align-top">
                  {submitted ? (
                    <span className="text-slate-900 dark:text-slate-100">{field.value}</span>
                  ) : (
                    <input
                      type="text"
                      value={field.value}
                      readOnly={isConfirmed}
                      onMouseDown={() => {
                        if (isConfirmed) {
                          unlockForEdit();
                        }
                      }}
                      onFocus={() => {
                        if (isConfirmed) {
                          unlockForEdit();
                        }
                      }}
                      onChange={(e) => updateField(index, e.target.value)}
                      className={`w-full rounded-md border px-2 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-wholechain-500/40 focus:border-wholechain-500 ${
                        isConfirmed
                          ? "border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/20 cursor-text"
                          : "border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900"
                      }`}
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {submitted ? (
        <p className="mt-3 text-xs text-slate-600 dark:text-slate-400 font-medium">
          Submitted to Wholechain.
        </p>
      ) : isConfirmed ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <p className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
            Confirmed — click any value to unlock and edit.
          </p>
          <button
            type="button"
            onClick={unlockForEdit}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/40 transition-colors"
          >
            Edit
          </button>
        </div>
      ) : (
        <div className="mt-3">
          <button
            type="button"
            onClick={handleConfirm}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-wholechain-500 text-white hover:bg-wholechain-600 transition-colors"
          >
            Confirm
          </button>
        </div>
      )}
    </div>
  );
}
