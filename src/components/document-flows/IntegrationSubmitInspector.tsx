"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { IntegrationCallDebug } from "@/lib/types";

interface IntegrationSubmitInspectorProps {
  calls: IntegrationCallDebug[];
  pending?: boolean;
}

function formatResponse(call: IntegrationCallDebug): string {
  if (call.response !== null && call.response !== undefined) {
    try {
      return JSON.stringify(call.response, null, 2);
    } catch {
      return call.rawResponse;
    }
  }
  return call.rawResponse || "(empty response)";
}

export function IntegrationSubmitInspector({ calls, pending }: IntegrationSubmitInspectorProps) {
  const [open, setOpen] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [view, setView] = useState<"request" | "response">("request");

  if (pending) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400">
        Submitting to Wholechain Integration API…
      </div>
    );
  }

  if (!calls.length) {
    return null;
  }

  const active = calls[activeIndex] ?? calls[0];
  const allOk = calls.every((call) => call.ok);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="w-full flex items-center gap-2 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
      >
        {open ? (
          <ChevronDown className="w-4 h-4 shrink-0 text-slate-500" />
        ) : (
          <ChevronRight className="w-4 h-4 shrink-0 text-slate-500" />
        )}
        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Wholechain Integration API
        </span>
        <span
          className={`ml-auto text-xs font-medium px-2 py-0.5 rounded-full ${
            allOk
              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
              : "bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300"
          }`}
        >
          {allOk ? "All calls succeeded" : "Some calls failed"}
        </span>
      </button>

      {open && active ? (
        <div className="border-t border-slate-200 dark:border-slate-700">
          <div className="px-4 py-2 flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60">
            {calls.map((call, index) => (
              <button
                key={call.id}
                type="button"
                onClick={() => {
                  setActiveIndex(index);
                  setView("request");
                }}
                className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                  activeIndex === index
                    ? "bg-wholechain-500 text-white border-wholechain-500"
                    : call.ok
                      ? "bg-white text-slate-600 border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-600"
                      : "bg-red-50 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-200 dark:border-red-800"
                }`}
              >
                {call.label} · {call.status}
              </button>
            ))}
          </div>

          <div className="px-4 py-2 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-4 gap-y-1 border-b border-slate-200 dark:border-slate-700">
            <span>
              <span className="font-medium text-slate-800 dark:text-slate-100">
                {active.method} {active.path}
              </span>
            </span>
            <span className="truncate max-w-full" title={active.url}>
              {active.url}
            </span>
            <span>
              Status:{" "}
              <span className={active.ok ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}>
                {active.status} {active.statusText}
              </span>
            </span>
          </div>

          <div className="px-4 py-2 flex gap-2 border-b border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setView("request")}
              className={`text-xs px-3 py-1 rounded-md font-medium ${
                view === "request"
                  ? "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              }`}
            >
              Request payload
            </button>
            <button
              type="button"
              onClick={() => setView("response")}
              className={`text-xs px-3 py-1 rounded-md font-medium ${
                view === "response"
                  ? "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              }`}
            >
              Raw response
            </button>
          </div>

          <pre className="api-debug-json p-4 text-xs leading-relaxed overflow-x-auto max-h-[420px] bg-slate-900 text-white">
            {view === "request"
              ? JSON.stringify(active.requestBody, null, 2)
              : formatResponse(active)}
          </pre>
        </div>
      ) : null}
    </div>
  );
}
