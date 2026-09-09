"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Loader2, Sparkles } from "lucide-react";
import type { AppConfig, ChatAttachment, ConfirmationFieldProposal, DocumentFlow, IntegrationCallDebug } from "@/lib/types";
import { DocumentUpload } from "@/components/DocumentUpload";
import { sortDiagramNodes } from "@/lib/document-diagram-blocks";
import { getSubmitOrder } from "@/lib/document-flow-payload";
import { layoutDocumentFlow } from "@/lib/document-flow-layout";
import {
  getEventEdges,
  getEventNodes,
  getMasterDataNodes,
  layoutEventNodes,
  normalizeDocumentFlowNode,
} from "@/lib/document-flow-utils";
import {
  computeDocumentFlowStatus,
  mergeDiagramIntoFlow,
  saveDocumentFlow,
} from "@/lib/document-flow-storage";
import { DocumentFlowCanvas } from "./DocumentFlowCanvas";
import { DocumentFlowMasterDataPanel } from "./DocumentFlowMasterDataPanel";
import { IntegrationSubmitInspector } from "@/components/IntegrationSubmitInspector";

interface DocumentFlowEditorProps {
  flow: DocumentFlow;
  config: AppConfig;
  onBack: () => void;
  onSaved: () => void;
}

function sortEventNodes(flow: DocumentFlow) {
  return getSubmitOrder(getEventNodes(flow.nodes), getEventEdges(flow.nodes, flow.edges)).sort(
    (a, b) => (a.order ?? 999) - (b.order ?? 999)
  );
}

function sortMasterDataNodes(nodes: DocumentFlow["nodes"]) {
  return getMasterDataNodes(nodes).sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
}

export function DocumentFlowEditor({ flow: initialFlow, config, onBack, onSaved }: DocumentFlowEditorProps) {
  const [flow, setFlow] = useState<DocumentFlow>(initialFlow);
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [submitIntegrationCalls, setSubmitIntegrationCalls] = useState<IntegrationCallDebug[]>([]);
  const layoutRanForFlowId = useRef<string | null>(null);

  const masterDataNodes = useMemo(() => sortMasterDataNodes(flow.nodes), [flow.nodes]);
  const eventNodes = useMemo(() => sortEventNodes(flow), [flow]);
  const eventEdges = useMemo(
    () => getEventEdges(flow.nodes, flow.edges),
    [flow.nodes, flow.edges]
  );

  const masterDataReady =
    masterDataNodes.length === 0 ||
    masterDataNodes.every((node) => node.confirmed || node.submitted);

  const firstOpenEventIndex = eventNodes.findIndex(
    (node) => !node.confirmed && !node.submitted
  );

  const allConfirmed =
    flow.nodes.length > 0 &&
    masterDataReady &&
    eventNodes.every((node) => node.confirmed || node.submitted);

  const persistFlow = useCallback((next: DocumentFlow) => {
    const saved = saveDocumentFlow({
      ...next,
      status: computeDocumentFlowStatus(next.nodes),
    });
    setFlow(saved);
    return saved;
  }, []);

  const updateNodes = useCallback(
    (updater: (nodes: DocumentFlow["nodes"]) => DocumentFlow["nodes"]) => {
      setFlow((current) => persistFlow({ ...current, nodes: updater(current.nodes) }));
    },
    [persistFlow]
  );

  useEffect(() => {
    if (!eventNodes.length) {
      return;
    }

    const needsLayout = eventNodes.every(
      (node) => node.position.x === 0 && node.position.y === 0
    );
    const stackedInColumn = eventNodes.every((node) => node.position.x === 0);

    if (!needsLayout && !stackedInColumn) {
      layoutRanForFlowId.current = flow.id;
      return;
    }

    if (layoutRanForFlowId.current === flow.id) {
      return;
    }
    layoutRanForFlowId.current = flow.id;

    const layouted = layoutEventNodes(flow.nodes, flow.edges, layoutDocumentFlow);
    persistFlow({ ...flow, nodes: layouted });
  }, [flow.id, flow.nodes, flow.edges, eventNodes, persistFlow, flow]);

  const handleFieldChange = useCallback(
    (nodeId: string, fieldIndex: number, value: string) => {
      updateNodes((nodes) =>
        nodes.map((node) => {
          if (node.id !== nodeId) return node;
          return {
            ...node,
            fields: node.fields.map((field, index) =>
              index === fieldIndex ? { ...field, value } : field
            ),
          };
        })
      );
    },
    [updateNodes]
  );

  const handleConfirmNode = useCallback(
    (nodeId: string, fields: ConfirmationFieldProposal[]) => {
      updateNodes((nodes) =>
        nodes.map((node) => {
          if (node.id !== nodeId) return node;
          const wholechainEventId =
            fields.find((field) => field.key === "Id" || field.key === "id")?.value.trim() ||
            node.wholechainEventId;
          return {
            ...node,
            fields,
            confirmed: true,
            wholechainEventId: node.kind === "event" ? wholechainEventId : node.wholechainEventId,
          };
        })
      );
    },
    [updateNodes]
  );

  const handleUnconfirmNode = useCallback(
    (nodeId: string) => {
      const isMasterData = masterDataNodes.some((node) => node.id === nodeId);
      const orderedList = isMasterData ? masterDataNodes : eventNodes;
      const targetOrder = orderedList.find((node) => node.id === nodeId)?.order ?? 999;

      updateNodes((nodes) =>
        nodes.map((node) => {
          const sameGroup = isMasterData
            ? node.kind === "product" || node.kind === "location"
            : node.kind === "event";
          if (!sameGroup) return node;
          if (node.id === nodeId) return { ...node, confirmed: false };
          if ((node.order ?? 999) > targetOrder) return { ...node, confirmed: false };
          return node;
        })
      );
    },
    [eventNodes, masterDataNodes, updateNodes]
  );

  const canvasCallbacks = useMemo(
    () => ({
      onFieldChange: handleFieldChange,
      onConfirm: handleConfirmNode,
      onUnconfirm: handleUnconfirmNode,
      getLocked: (nodeId: string) => {
        if (!masterDataReady) return true;
        const index = eventNodes.findIndex((node) => node.id === nodeId);
        if (index === -1) return false;
        const node = eventNodes[index];
        if (node.confirmed || node.submitted) return false;
        return index > firstOpenEventIndex && firstOpenEventIndex !== -1;
      },
      getActive: (nodeId: string) => {
        if (!masterDataReady) return false;
        const index = eventNodes.findIndex((node) => node.id === nodeId);
        return index === firstOpenEventIndex;
      },
      masterDataPending: !masterDataReady,
    }),
    [
      handleFieldChange,
      handleConfirmNode,
      handleUnconfirmNode,
      masterDataReady,
      eventNodes,
      firstOpenEventIndex,
    ]
  );

  const handleAnalyze = async () => {
    if (!attachments.length) {
      setError("Upload at least one document to analyze.");
      return;
    }
    if (!config.anthropicApiKey.trim()) {
      setError("Add your Claude API key in Settings.");
      return;
    }

    setError(null);
    setIsAnalyzing(true);

    try {
      const response = await fetch("/api/document-flow/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attachments,
          flowName: flow.name,
          config: {
            environment: config.environment,
            apiKey: config.apiKey,
            anthropicApiKey: config.anthropicApiKey,
            claudeModel: config.claudeModel,
          },
        }),
      });

      const data = (await response.json()) as {
        nodes?: DocumentFlow["nodes"];
        edges?: DocumentFlow["edges"];
        summary?: string;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || `Analyze failed (${response.status})`);
      }

      const diagramNodes = sortDiagramNodes(data.nodes ?? []).map((node, index) =>
        normalizeDocumentFlowNode({
          id: node.id,
          kind: node.kind,
          eventType: node.eventType,
          title: node.title,
          order: node.order ?? index + 1,
          fields: node.fields,
          position: { x: 0, y: 0 },
          confirmed: false,
          submitted: false,
        })
      );

      const documentNames = attachments.map((attachment) => attachment.name);
      const merged = mergeDiagramIntoFlow(
        { ...flow, name: flow.name || `Flow — ${documentNames[0] ?? "documents"}` },
        diagramNodes,
        data.edges ?? [],
        documentNames
      );

      const layouted = layoutEventNodes(merged.nodes, merged.edges, layoutDocumentFlow);
      layoutRanForFlowId.current = merged.id;

      const saved = saveDocumentFlow({
        ...merged,
        nodes: layouted,
        status: computeDocumentFlowStatus(layouted),
      });
      setFlow(saved);
      setSummary(data.summary ?? null);
      onSaved();
    } catch (analyzeError) {
      setError(analyzeError instanceof Error ? analyzeError.message : "Analyze failed");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSubmitAll = async () => {
    if (!config.apiKey.trim()) {
      setError("Configure your Wholechain API key in Settings.");
      return;
    }

    setError(null);
    setIsSubmitting(true);
    setSubmitIntegrationCalls([]);

    const sortedNodes = getSubmitOrder(flow.nodes, flow.edges);

    try {
      const response = await fetch("/api/document-flow/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodes: sortedNodes,
          edges: flow.edges,
          config: {
            environment: config.environment,
            apiKey: config.apiKey,
          },
        }),
      });

      const data = (await response.json()) as {
        results?: Array<{
          nodeId: string;
          success: boolean;
          wholechainEventId?: string;
          error?: string;
        }>;
        integrationCalls?: IntegrationCallDebug[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || `Submit failed (${response.status})`);
      }

      setSubmitIntegrationCalls(data.integrationCalls ?? []);

      const resultMap = new Map((data.results ?? []).map((result) => [result.nodeId, result]));

      const nextFlow = persistFlow({
        ...flow,
        nodes: flow.nodes.map((node) => {
          const result = resultMap.get(node.id);
          if (!result) return node;
          return {
            ...node,
            submitted: result.success,
            submitError: result.success ? undefined : result.error,
            wholechainEventId: result.wholechainEventId ?? node.wholechainEventId,
            fields: node.fields.map((field) => {
              if (
                (field.key === "Id" || field.key === "id") &&
                result.wholechainEventId
              ) {
                return { ...field, value: result.wholechainEventId };
              }
              return field;
            }),
          };
        }),
      });

      setFlow(nextFlow);
      onSaved();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Submit failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFlowNameChange = (name: string) => {
    persistFlow({ ...flow, name });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300 hover:text-wholechain-600"
          >
            <ArrowLeft className="w-4 h-4" />
            Library
          </button>
          <input
            type="text"
            value={flow.name}
            onChange={(event) => handleFlowNameChange(event.target.value)}
            placeholder="Flow name"
            className="text-lg font-semibold bg-transparent border-b border-transparent hover:border-slate-300 focus:border-wholechain-500 focus:outline-none text-slate-900 dark:text-slate-100 min-w-[200px]"
          />
        </div>
        <button
          type="button"
          onClick={() => void handleSubmitAll()}
          disabled={!allConfirmed || isSubmitting}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-wholechain-500 text-white hover:bg-wholechain-600 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          Submit all to Wholechain
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </div>
      )}

      <IntegrationSubmitInspector calls={submitIntegrationCalls} pending={isSubmitting} />

      <DocumentFlowMasterDataPanel
        nodes={masterDataNodes}
        onConfirm={handleConfirmNode}
        onUnconfirm={handleUnconfirmNode}
      />

      {!masterDataReady && eventNodes.length > 0 && (
        <p className="text-xs text-amber-700 dark:text-amber-300 px-1">
          Confirm all products and locations above before editing events on the diagram.
        </p>
      )}

      {summary && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
          {summary}
        </div>
      )}

      {eventNodes.length === 0 && flow.nodes.length > 0 ? (
        <div className="rounded-lg border-2 border-amber-300 bg-amber-50 px-4 py-4 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
          <p className="font-semibold mb-1">No events in this flow</p>
          <p>
            This flow only has {flow.nodes.length} master-data node
            {flow.nodes.length === 1 ? "" : "s"} (product/location). Click{" "}
            <strong>Re-analyze documents</strong> below — Claude must return at least one{" "}
            <strong>kind: &quot;event&quot;</strong> node (receive, ship, commission, etc.) for
            the diagram to appear.
          </p>
        </div>
      ) : null}

      {eventNodes.length > 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 px-1">
          {eventNodes.length} event{eventNodes.length === 1 ? "" : "s"} on diagram — edit fields
          inline in each box, then confirm in order.
        </p>
      ) : null}

      <DocumentFlowCanvas nodes={eventNodes} edges={eventEdges} callbacks={canvasCallbacks} />

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-slate-600 dark:text-slate-300">
            {flow.documentNames.length > 0 && (
              <p>
                <span className="font-medium">Uploaded:</span> {flow.documentNames.join(", ")}
              </p>
            )}
            <DocumentUpload attachments={attachments} onChange={setAttachments} />
          </div>
          <button
            type="button"
            onClick={() => void handleAnalyze()}
            disabled={isAnalyzing || !attachments.length}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            {isAnalyzing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            {flow.nodes.length ? "Re-analyze documents" : "Analyze documents"}
          </button>
        </div>
        {flow.nodes.length > 0 && (
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            Re-analyze replaces the diagram from newly uploaded documents. Saved field values and
            event IDs from the current flow are preserved when node IDs match.
          </p>
        )}
      </div>
    </div>
  );
}
