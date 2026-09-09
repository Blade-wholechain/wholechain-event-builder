"use client";

import { useEffect, useState } from "react";
import { FileStack, FolderOpen, Plus, Trash2 } from "lucide-react";
import type { DocumentFlow } from "@/lib/types";
import { deleteDocumentFlow, loadDocumentFlows } from "@/lib/document-flow-storage";

function formatStatus(status: DocumentFlow["status"]): string {
  if (status === "submitted") return "Submitted";
  if (status === "partially_submitted") return "Partial";
  return "Draft";
}

function statusBadgeClass(status: DocumentFlow["status"]): string {
  if (status === "submitted") {
    return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300";
  }
  if (status === "partially_submitted") {
    return "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300";
  }
  return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
}

interface DocumentFlowLibraryProps {
  refreshKey?: number;
  onNew: () => void;
  onOpen: (flow: DocumentFlow) => void;
}

export function DocumentFlowLibrary({ refreshKey = 0, onNew, onOpen }: DocumentFlowLibraryProps) {
  const [flows, setFlows] = useState<DocumentFlow[]>([]);

  useEffect(() => {
    setFlows(loadDocumentFlows());
  }, [refreshKey]);

  const handleDelete = (id: string, name: string) => {
    if (!confirm(`Delete document flow "${name}"?`)) return;
    deleteDocumentFlow(id);
    setFlows(loadDocumentFlows());
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Document flows
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Upload documents, review AI-proposed event diagrams, and submit to Wholechain.
          </p>
        </div>
        <button
          type="button"
          onClick={onNew}
          className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg bg-wholechain-500 text-white hover:bg-wholechain-600"
        >
          <Plus className="w-4 h-4" />
          New document flow
        </button>
      </div>

      {flows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50 p-12 text-center">
          <FileStack className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-4" />
          <h3 className="text-base font-medium text-slate-900 dark:text-slate-100 mb-2">
            No document flows yet
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-6">
            Upload invoices, BOLs, or packing slips and let Claude propose a traceability diagram
            with editable event fields.
          </p>
          <button
            type="button"
            onClick={onNew}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-wholechain-500 text-white hover:bg-wholechain-600"
          >
            <Plus className="w-4 h-4" />
            Create from documents
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {flows.map((flow) => (
            <article
              key={flow.id}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {flow.name || "Untitled flow"}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {flow.documentNames.length
                      ? flow.documentNames.join(", ")
                      : "No documents listed"}
                  </p>
                </div>
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-1 rounded-full ${statusBadgeClass(flow.status)}`}
                >
                  {formatStatus(flow.status)}
                </span>
              </div>
              <div className="flex flex-wrap gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span>{flow.nodes.length} nodes</span>
                <span>Updated {new Date(flow.updatedAt).toLocaleString()}</span>
              </div>
              <div className="flex flex-wrap gap-2 mt-auto pt-1">
                <button
                  type="button"
                  onClick={() => onOpen(flow)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg bg-wholechain-500 text-white hover:bg-wholechain-600"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  Open
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(flow.id, flow.name)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
