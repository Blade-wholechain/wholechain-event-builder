"use client";

import { useState } from "react";
import type { AppConfig } from "@/lib/types";
import { normalizeAppConfig } from "@/lib/types";
import {
  CLAUDE_MODELS,
  formatModelPricing,
  getClaudeModelOption,
} from "@/lib/claude-models";
import { X } from "lucide-react";

interface SettingsPanelProps {
  config: AppConfig;
  onSave: (config: AppConfig) => void;
  onClose: () => void;
}

export function SettingsPanel({ config, onSave, onClose }: SettingsPanelProps) {
  const [draft, setDraft] = useState<AppConfig>(() => normalizeAppConfig(config));

  const update = <K extends keyof AppConfig>(key: K, value: AppConfig[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const selectedModel = getClaudeModelOption(draft.claudeModel);

  return (
    <div className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/80">
      <div className="max-w-5xl mx-auto px-4 py-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-6">
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-3">
              Claude (Anthropic)
            </h3>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                API key
              </span>
              <input
                type="password"
                value={draft.anthropicApiKey}
                onChange={(e) => update("anthropicApiKey", e.target.value)}
                placeholder="sk-ant-..."
                autoComplete="off"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
              />
              <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Each person uses their own Claude key from{" "}
                <a
                  href="https://console.anthropic.com/settings/keys"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-wholechain-600 dark:text-wholechain-400 underline"
                >
                  console.anthropic.com
                </a>
                . Stored in this browser only — never committed to the repo.
              </span>
            </label>
          </section>

          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-3">
              Claude model
            </h3>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Model</span>
              <select
                value={draft.claudeModel}
                onChange={(e) => update("claudeModel", e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
              >
                {CLAUDE_MODELS.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.label}
                    {model.recommended ? " (Recommended)" : ""}
                    {" — "}
                    {formatModelPricing(model)}
                  </option>
                ))}
              </select>
            </label>
            {selectedModel && (
              <p className="mt-2 text-xs text-slate-500 leading-relaxed">
                {selectedModel.description}
                {" · "}
                <span className="font-medium">{formatModelPricing(selectedModel)}</span>
              </p>
            )}
            <p className="mt-2 text-xs text-slate-400">
              Cheapest: Haiku 4.5. Best value: Sonnet 4.6. Most accurate on hard documents: Opus
              4.8.
            </p>
          </section>

          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-3">
              Appearance
            </h3>
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.darkMode}
                onChange={(e) => update("darkMode", e.target.checked)}
                className="mt-0.5 rounded border-slate-300 dark:border-slate-600"
              />
              <span>
                <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                  Dark mode
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Easier on the eyes in low light. You can also toggle from the header.
                </span>
              </span>
            </label>
          </section>

          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-3">
              Conversation context
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 leading-relaxed">
              Claude has no server-side memory. Each message must include instructions and
              history in the API request. Use a shorter context window to avoid resending the
              entire chat every time. The system prompt is cached by Anthropic to reduce cost on
              repeat calls.
            </p>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                History sent to Claude
              </span>
              <select
                value={draft.contextMode}
                onChange={(e) =>
                  update("contextMode", e.target.value as AppConfig["contextMode"])
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
              >
                <option value="minimal">Minimal — last 6 messages (lowest tokens)</option>
                <option value="recent">Recent — last 12 messages (recommended)</option>
                <option value="full">Full — entire chat (highest tokens)</option>
              </select>
            </label>
            <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
              Your full chat stays visible in the UI. Only the selected window is sent to the API.
              Clear chat between unrelated documents.
            </p>
          </section>

          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-3">
              Token usage
            </h3>
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.tokenSaverMode}
                onChange={(e) => update("tokenSaverMode", e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                  Token saver mode (recommended)
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Omits re-sent PDFs/images from older messages, trims long chat history,
                  caps very large master-data catalogs, compacts tool responses, and uses prompt caching.
                </span>
              </span>
            </label>
          </section>

          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-3">
              Wholechain
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Environment</span>
                <select
                  value={draft.environment}
                  onChange={(e) =>
                    update("environment", e.target.value as AppConfig["environment"])
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                >
                  <option value="sandbox">Sandbox</option>
                  <option value="production">Production</option>
                </select>
              </label>

              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">API Key (X-API-KEY)</span>
                <input
                  type="password"
                  value={draft.apiKey}
                  onChange={(e) => update("apiKey", e.target.value)}
                  placeholder="Your Wholechain Integration API key"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                />
                <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
              Used for GET/POST /Integration/Products, GET/POST /Integration/Locations, GET
              /epcis/Events/details, and POST /Integration/Events
                </span>
              </label>
            </div>
          </section>
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-3">
              Global Fishing Watch
            </h3>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                API access token
              </span>
              <input
                type="password"
                value={draft.gfwApiToken}
                onChange={(e) => update("gfwApiToken", e.target.value)}
                placeholder="Paste your GFW API access token"
                autoComplete="off"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
              />
              <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Used by the Vessels tab to look up inferred home ports by IMO. Create a token at{" "}
                <a
                  href="https://globalfishingwatch.org/our-apis"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-wholechain-600 dark:text-wholechain-400 underline"
                >
                  globalfishingwatch.org/our-apis
                </a>
                . Stored in this browser only.
              </span>
            </label>
          </section>
        </div>

        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
          Settings are stored in this browser only. API keys are sent to the app server when you
          chat — they are not saved in the deployed code or git repo.
        </p>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => onSave(normalizeAppConfig(draft))}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-wholechain-500 text-white hover:bg-wholechain-600 transition-colors"
          >
            Save settings
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 hover:bg-white dark:border-slate-700 dark:hover:bg-slate-800 dark:text-slate-200 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
