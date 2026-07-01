"use client";

import { useCallback, useRef } from "react";
import { FileUp, X } from "lucide-react";
import type { ChatAttachment } from "@/lib/types";
import { v4 as uuidv4 } from "uuid";

const ACCEPTED_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "text/plain",
  "text/csv",
];

interface DocumentUploadProps {
  attachments: ChatAttachment[];
  onChange: (attachments: ChatAttachment[]) => void;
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

export function DocumentUpload({ attachments, onChange }: DocumentUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = useCallback(
    async (files: FileList | null) => {
      if (!files?.length) return;

      const newAttachments: ChatAttachment[] = [];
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
          newAttachments.push(await fileToAttachment(file));
        } catch (error) {
          const message =
            error instanceof Error ? error.message : `Failed to read file: ${file.name}`;
          alert(message);
        }
      }

      if (newAttachments.length) {
        onChange([...attachments, ...newAttachments]);
      }
    },
    [attachments, onChange]
  );

  const removeAttachment = (id: string) => {
    onChange(attachments.filter((a) => a.id !== id));
  };

  return (
    <div>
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

      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2">
          {attachments.map((a) => (
            <span
              key={a.id}
              className="inline-flex items-center gap-1.5 text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2.5 py-1 rounded-full"
            >
              📎 {a.name}
              <button
                type="button"
                onClick={() => removeAttachment(a.id)}
                className="hover:text-red-600"
                aria-label={`Remove ${a.name}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-wholechain-600 dark:hover:text-wholechain-400 transition-colors"
      >
        <FileUp className="w-3.5 h-3.5" />
        Attach document (PDF, image, CSV, text)
      </button>
    </div>
  );
}
