"use client";

import { useEffect, useState } from "react";
import {
  DEFAULT_APP_CONFIG,
  normalizeAppConfig,
  SETTINGS_STORAGE_KEY,
  type AppConfig,
} from "@/lib/types";
import { applyDarkMode } from "@/lib/theme";
import { getClaudeModelOption } from "@/lib/claude-models";
import { SettingsPanel } from "@/components/SettingsPanel";
import { ChatInterface } from "@/components/ChatInterface";
import { WorkflowsPage } from "@/components/workflows/WorkflowsPage";
import { DocumentFlowsPage } from "@/components/document-flows/DocumentFlowsPage";
import { VesselHomePortLookup } from "@/components/VesselHomePortLookup";
import { ThemeToggle } from "@/components/ThemeToggle";
import { MessageSquare, Package, Settings, GitBranch, FileStack, Anchor } from "lucide-react";
import { cn } from "@/lib/cn";

type AppTab = "chat" | "workflows" | "documents" | "vessels";

export default function HomePage() {
  const [config, setConfig] = useState<AppConfig>(DEFAULT_APP_CONFIG);
  const [showSettings, setShowSettings] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>("chat");

  useEffect(() => {
    try {
      const stored = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (stored) {
        setConfig(normalizeAppConfig(JSON.parse(stored) as Partial<AppConfig>));
      }
    } catch {
      // ignore invalid stored settings
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) {
      applyDarkMode(config.darkMode);
    }
  }, [config.darkMode, hydrated]);

  const saveConfig = (next: AppConfig) => {
    const normalized = normalizeAppConfig(next);
    setConfig(normalized);
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
    applyDarkMode(normalized.darkMode);
  };

  const toggleDarkMode = () => {
    saveConfig({ ...config, darkMode: !config.darkMode });
  };

  if (!hydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500 dark:text-slate-400">
        Loading...
      </div>
    );
  }

  const hasWholechainKey = Boolean(config.apiKey.trim());
  const hasClaudeKey = Boolean(config.anthropicApiKey.trim());
  const isConfigured = hasWholechainKey && hasClaudeKey;
  const modelLabel = getClaudeModelOption(config.claudeModel)?.label ?? config.claudeModel;

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-wholechain-500 flex items-center justify-center">
              <Package className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Wholechain Event Builder
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload documents · Match master data · Build & submit events
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <nav className="hidden sm:flex items-center rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 mr-1">
              <button
                type="button"
                onClick={() => setActiveTab("chat")}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition-colors",
                  activeTab === "chat"
                    ? "bg-wholechain-500 text-white"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                )}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Chat
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("workflows")}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition-colors",
                  activeTab === "workflows"
                    ? "bg-wholechain-500 text-white"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                )}
              >
                <GitBranch className="w-3.5 h-3.5" />
                Workflows
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("documents")}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition-colors",
                  activeTab === "documents"
                    ? "bg-wholechain-500 text-white"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                )}
              >
                <FileStack className="w-3.5 h-3.5" />
                Create using documents
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("vessels")}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition-colors",
                  activeTab === "vessels"
                    ? "bg-wholechain-500 text-white"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                )}
              >
                <Anchor className="w-3.5 h-3.5" />
                Vessels
              </button>
            </nav>
            <ThemeToggle darkMode={config.darkMode} onToggle={toggleDarkMode} />
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg border border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 dark:text-slate-200 transition-colors"
            >
              <Settings className="w-4 h-4" />
              Settings
              {!isConfigured && (
                <span className="w-2 h-2 rounded-full bg-amber-500" title="Configuration needed" />
              )}
            </button>
          </div>
        </div>

        <div className="sm:hidden max-w-6xl mx-auto px-4 pb-3 flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("chat")}
            className={cn(
              "flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border",
              activeTab === "chat"
                ? "bg-wholechain-500 text-white border-wholechain-500"
                : "border-slate-200 dark:border-slate-700"
            )}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Chat
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("workflows")}
            className={cn(
              "flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border",
              activeTab === "workflows"
                ? "bg-wholechain-500 text-white border-wholechain-500"
                : "border-slate-200 dark:border-slate-700"
            )}
          >
            <GitBranch className="w-3.5 h-3.5" />
            Workflows
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("documents")}
            className={cn(
              "flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border",
              activeTab === "documents"
                ? "bg-wholechain-500 text-white border-wholechain-500"
                : "border-slate-200 dark:border-slate-700"
            )}
          >
            <FileStack className="w-3.5 h-3.5" />
            Documents
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("vessels")}
            className={cn(
              "flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border",
              activeTab === "vessels"
                ? "bg-wholechain-500 text-white border-wholechain-500"
                : "border-slate-200 dark:border-slate-700"
            )}
          >
            <Anchor className="w-3.5 h-3.5" />
            Vessels
          </button>
        </div>
      </header>

      {showSettings && (
        <SettingsPanel
          config={config}
          onSave={(next) => {
            saveConfig(next);
            setShowSettings(false);
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      <main className="flex-1 max-w-6xl mx-auto w-full px-4 py-6">
        {!hasClaudeKey && (
          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
            Add your Claude API key in Settings before sending chat messages.
          </div>
        )}
        {!hasWholechainKey && (
          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
            Configure your Wholechain API key in Settings before Claude can look up products,
            locations, or submit events.
          </div>
        )}
        {activeTab === "chat" ? (
          <ChatInterface config={config} modelLabel={modelLabel} />
        ) : activeTab === "workflows" ? (
          <WorkflowsPage config={config} modelLabel={modelLabel} />
        ) : activeTab === "documents" ? (
          <DocumentFlowsPage config={config} />
        ) : (
          <VesselHomePortLookup config={config} />
        )}
      </main>
    </div>
  );
}
