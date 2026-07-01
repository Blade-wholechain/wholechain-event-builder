"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { ApiTurnDebug } from "@/lib/types";
import { formatTokenUsage } from "@/lib/api-debug";

interface ApiRequestInspectorProps {
  debug?: ApiTurnDebug;
  pending?: boolean;
  error?: string;
}

export function ApiRequestInspector({ debug, pending, error }: ApiRequestInspectorProps) {
  const [open, setOpen] = useState(false);
  const [activeRound, setActiveRound] = useState(0);

  const round = debug?.rounds[activeRound];

  if (pending) {
    return (
      <div className="mt-2 w-full min-w-[280px] max-w-2xl rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400">
        Waiting for Claude response to capture API payload and token usage…
      </div>
    );
  }

  if (error) {
    return (
      <div className="mt-2 w-full min-w-[280px] max-w-2xl rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
        Could not capture API debug info: {error}
      </div>
    );
  }

  if (!debug?.rounds.length) {
    return null;
  }

  return (
    <div className="mt-2 w-full min-w-[280px] max-w-2xl text-left">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="w-full flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:border-slate-600"
      >
        {open ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
        <span className="font-medium">API request sent to Claude</span>
        <span className="ml-auto text-slate-500 dark:text-slate-400">
          {formatTokenUsage(debug.totalUsage)}
          {debug.rounds.length > 1 ? ` · ${debug.rounds.length} calls` : ""}
        </span>
      </button>

      {open && round ? (
        <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 overflow-hidden dark:border-slate-700 dark:bg-slate-900/50">
          <div className="px-3 py-2 border-b border-slate-200 bg-white text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            <span>
              Model: <span className="font-medium text-slate-800 dark:text-slate-100">{debug.model}</span>
            </span>
            <span>
              This turn:{" "}
              <span className="font-medium text-slate-800 dark:text-slate-100">
                {formatTokenUsage(debug.totalUsage)}
              </span>
            </span>
          </div>

          {debug.rounds.length > 1 ? (
            <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-700 flex flex-wrap gap-2">
              {debug.rounds.map((item, index) => (
                <button
                  key={item.round}
                  type="button"
                  onClick={() => setActiveRound(index)}
                  className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                    activeRound === index
                      ? "bg-wholechain-500 text-white border-wholechain-500"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-600 dark:hover:bg-slate-700"
                  }`}
                >
                  Call {item.round} · {formatTokenUsage(item.usage)}
                </button>
              ))}
            </div>
          ) : null}

          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
            Call {round.round} tokens: {formatTokenUsage(round.usage)}
          </div>

          <pre className="api-debug-json p-3 text-xs leading-relaxed overflow-x-auto max-h-96 bg-slate-900 text-white">
            {JSON.stringify(round.request, null, 2)}
          </pre>
        </div>
      ) : null}
    </div>
  );
}
