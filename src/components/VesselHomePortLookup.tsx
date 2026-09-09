"use client";

import { Fragment, useMemo, useState } from "react";
import type { AppConfig, GfwVesselHomePortResult } from "@/lib/types";
import { Anchor, Loader2, Download } from "lucide-react";

interface VesselHomePortLookupProps {
  config: AppConfig;
}

function parseImos(raw: string): string[] {
  const found = raw.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
  return [...new Set(found)];
}

function resultsToCsv(results: GfwVesselHomePortResult[]): string {
  const header = ["imo", "shipname", "flag", "callsign", "inferredHomePort", "visitCount", "totalDurationHrs", "portVisitCount", "error"];
  const rows = results.map((r) => {
    const p = r.inferredHomePort;
    return [
      r.imo,
      r.shipname ?? "",
      r.flag ?? "",
      r.callsign ?? "",
      p?.name ?? "",
      p?.visitCount ?? "",
      p ? p.totalDurationHrs.toFixed(1) : "",
      r.portVisitCount ?? "",
      r.error ?? "",
    ]
      .map((v) => `"${String(v).replace(/"/g, '""')}"`)
      .join(",");
  });
  return [header.join(","), ...rows].join("\n");
}

export function VesselHomePortLookup({ config }: VesselHomePortLookupProps) {
  const [imoText, setImoText] = useState("");
  const [results, setResults] = useState<GfwVesselHomePortResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const imos = useMemo(() => parseImos(imoText), [imoText]);
  const hasToken = Boolean(config.gfwApiToken.trim());

  const runLookup = async () => {
    if (imos.length === 0) return;
    setLoading(true);
    setError(null);
    setResults([]);

    try {
      const res = await fetch("/api/gfw/homeport", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imos, token: config.gfwApiToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Lookup failed.");
      }
      setResults(data.results as GfwVesselHomePortResult[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lookup failed.");
    } finally {
      setLoading(false);
    }
  };

  const downloadCsv = () => {
    const blob = new Blob([resultsToCsv(results)], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "vessel-home-ports.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleExpanded = (imo: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(imo)) next.delete(imo);
      else next.add(imo);
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-5">
        <div className="flex items-center gap-2 mb-1">
          <Anchor className="w-4 h-4 text-wholechain-500" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Vessel home port lookup
          </h2>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 leading-relaxed">
          Paste one or more IMO numbers (space, comma, or newline separated). Global Fishing Watch
          has no registered &quot;home port&quot; field, so this infers one from each vessel&apos;s
          full port-visit history — the most-visited port, tie-broken by total time in port.
        </p>

        {!hasToken && (
          <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
            Add your Global Fishing Watch API token in Settings before running a lookup.
          </div>
        )}

        <textarea
          value={imoText}
          onChange={(e) => setImoText(e.target.value)}
          placeholder={"7831410\n9139378\n..."}
          rows={5}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
        />

        <div className="mt-3 flex items-center gap-3">
          <button
            type="button"
            onClick={runLookup}
            disabled={loading || imos.length === 0 || !hasToken}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-wholechain-500 text-white hover:bg-wholechain-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading ? "Looking up…" : `Look up ${imos.length || ""} vessel${imos.length === 1 ? "" : "s"}`}
          </button>
          {results.length > 0 && (
            <button
              type="button"
              onClick={downloadCsv}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg border border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 dark:text-slate-200 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          )}
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}
      </div>

      {results.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="text-left px-4 py-2 font-medium">IMO</th>
                  <th className="text-left px-4 py-2 font-medium">Vessel</th>
                  <th className="text-left px-4 py-2 font-medium">Flag</th>
                  <th className="text-left px-4 py-2 font-medium">Inferred home port</th>
                  <th className="text-right px-4 py-2 font-medium">Visits</th>
                  <th className="text-right px-4 py-2 font-medium">Days in port</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {results.map((r) => (
                  <Fragment key={r.imo}>
                    <tr className="text-slate-800 dark:text-slate-200">
                      <td className="px-4 py-2 font-mono text-xs">{r.imo}</td>
                      {r.error ? (
                        <td colSpan={5} className="px-4 py-2 text-red-600 dark:text-red-400 text-xs">
                          {r.error}
                        </td>
                      ) : (
                        <>
                          <td className="px-4 py-2">{r.shipname ?? "—"}</td>
                          <td className="px-4 py-2">{r.flag ?? "—"}</td>
                          <td className="px-4 py-2 font-medium">
                            {r.inferredHomePort?.name ?? "No port visits found"}
                          </td>
                          <td className="px-4 py-2 text-right">{r.inferredHomePort?.visitCount ?? "—"}</td>
                          <td className="px-4 py-2 text-right">
                            {r.inferredHomePort
                              ? (r.inferredHomePort.totalDurationHrs / 24).toFixed(1)
                              : "—"}
                          </td>
                        </>
                      )}
                      <td className="px-4 py-2 text-right">
                        {!r.error && (r.topPorts?.length ?? 0) > 1 && (
                          <button
                            type="button"
                            onClick={() => toggleExpanded(r.imo)}
                            className="text-xs text-wholechain-600 dark:text-wholechain-400 underline"
                          >
                            {expanded.has(r.imo) ? "Hide" : "All ports"}
                          </button>
                        )}
                      </td>
                    </tr>
                    {expanded.has(r.imo) && r.topPorts && (
                      <tr>
                        <td colSpan={7} className="px-4 pb-3 pt-0">
                          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/40 px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
                            <span className="font-medium">Other visited ports: </span>
                            {r.topPorts
                              .slice(1)
                              .map((p) => `${p.name} (${p.visitCount} visits)`)
                              .join(", ") || "none"}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
