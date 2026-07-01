"use client";

import { useCallback, useRef } from "react";
import { FileUp, X } from "lucide-react";
import { v4 as uuidv4 } from "uuid";
import type { ChatAttachment, WorkflowStage, WorkflowStageUpload } from "@/lib/types";
import { WORKFLOW_STAGE_AUTO } from "@/lib/types";
import { formatWorkflowStageLabel, sortWorkflowStages } from "@/lib/workflow-documents";

const ACCEPTED_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "text/plain",
  "text/csv",
];

interface WorkflowDocumentUploadProps {
  uploads: WorkflowStageUpload[];
  stages: WorkflowStage[];
  onChange: (uploads: WorkflowStageUpload[]) => void;
}

function fileToAttachment(file: File): Promise<ChatAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(",")[1] ?? "";
      resolve({
        id: uuidv4(),
        name: file.name,
        mediaType: file.type || "application/octet-stream",
        base64,
      });
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error(`Failed to read file: ${file.name}`));
    };
    reader.readAsDataURL(file);
  });
}

export function WorkflowDocumentUpload({
  uploads,
  stages,
  onChange,
}: WorkflowDocumentUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const sortedStages = sortWorkflowStages(stages);

  const handleFiles = useCallback(
    async (files: FileList | null) => {
      if (!files?.length) return;

      const nextUploads = [...uploads];

      for (const file of Array.from(files)) {
        if (
          !ACCEPTED_TYPES.includes(file.type) &&
          !file.name.match(/\.(pdf|png|jpe?g|gif|webp|txt|csv)$/i)
        ) {
          alert(`Unsupported file type: ${file.name}. Use PDF, images, or text/CSV files.`);
          continue;
        }
        if (file.size > 10 * 1024 * 1024) {
          alert(`File too large (max 10MB): ${file.name}`);
          continue;
        }

        try {
          const attachment = await fileToAttachment(file);
          nextUploads.push({
            attachment,
            assignedStageId: WORKFLOW_STAGE_AUTO,
          });
        } catch (error) {
          const message =
            error instanceof Error ? error.message : `Failed to read file: ${file.name}`;
          alert(message);
        }
      }

      if (nextUploads.length !== uploads.length) {
        onChange(nextUploads);
      }
    },
    [onChange, uploads]
  );

  const removeUpload = (attachmentId: string) => {
    onChange(uploads.filter((upload) => upload.attachment.id !== attachmentId));
  };

  const updateAssignment = (attachmentId: string, assignedStageId: string) => {
    onChange(
      uploads.map((upload) =>
        upload.attachment.id === attachmentId ? { ...upload, assignedStageId } : upload
      )
    );
  };

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.txt,.csv"
        className="hidden"
        onChange={(e) => {
          void handleFiles(e.target.files).catch((error) => {
            console.error("File upload failed:", error);
            alert(error instanceof Error ? error.message : "Failed to upload file.");
          });
          e.target.value = "";
        }}
      />

      {uploads.length > 0 && (
        <ul className="space-y-2">
          {uploads.map((upload) => (
            <li
              key={upload.attachment.id}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            >
              <div className="flex items-start gap-2">
                <span className="text-xs text-slate-700 dark:text-slate-300 truncate flex-1 pt-1.5">
                  📎 {upload.attachment.name}
                </span>
                <button
                  type="button"
                  onClick={() => removeUpload(upload.attachment.id)}
                  className="text-slate-400 hover:text-red-500 shrink-0"
                  aria-label={`Remove ${upload.attachment.name}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <label className="mt-2 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Applies to
              </label>
              <select
                value={upload.assignedStageId}
                onChange={(e) => updateAssignment(upload.attachment.id, e.target.value)}
                className="mt-0.5 w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs text-slate-700 dark:text-slate-200"
              >
                <option value={WORKFLOW_STAGE_AUTO}>
                  Let Wholechain AI decide (confirm mapping with me)
                </option>
                {sortedStages.map((stage, index) => (
                  <option key={stage.id} value={stage.id}>
                    {formatWorkflowStageLabel(stage, index)}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-wholechain-600 dark:hover:text-wholechain-400 transition-colors"
      >
        <FileUp className="w-3.5 h-3.5" />
        {uploads.length ? "Add more documents" : "Upload documents (PDF, image, CSV, text)"}
      </button>

      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
        Assign each file to a workflow stage, or choose &ldquo;Let Wholechain AI decide&rdquo; —
        Wholechain AI will still build events for <strong>every stage</strong> in this workflow.
      </p>
    </div>
  );
}
