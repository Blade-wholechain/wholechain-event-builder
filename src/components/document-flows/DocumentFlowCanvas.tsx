"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type NodeTypes,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { ConfirmationFieldProposal, DocumentFlowEdge, DocumentFlowNode } from "@/lib/types";
import {
  DOCUMENT_FLOW_NODE_WIDTH,
  estimateEventNodeHeight,
} from "@/lib/document-flow-layout";
import {
  DocumentFlowNodeCard,
  type DocumentFlowNodeData,
} from "./DocumentFlowNode";

const CANVAS_HEIGHT = 560;

const nodeTypes: NodeTypes = {
  documentFlow: DocumentFlowNodeCard,
};

export interface NodeCallbacks {
  onFieldChange: (nodeId: string, fieldIndex: number, value: string) => void;
  onConfirm: (nodeId: string, fields: ConfirmationFieldProposal[]) => void;
  onUnconfirm: (nodeId: string) => void;
  getLocked: (nodeId: string) => boolean;
  getActive: (nodeId: string) => boolean;
  masterDataPending: boolean;
}

function toFlowNodes(nodes: DocumentFlowNode[], callbacks: NodeCallbacks): Node[] {
  return nodes.map((node) => {
    const height = estimateEventNodeHeight(node);
    return {
      id: node.id,
      type: "documentFlow",
      position: {
        x: Number.isFinite(node.position.x) ? node.position.x : 0,
        y: Number.isFinite(node.position.y) ? node.position.y : 0,
      },
      data: {
        node,
        locked: callbacks.getLocked(node.id),
        masterDataPending: callbacks.masterDataPending,
        active: callbacks.getActive(node.id),
        onFieldChange: callbacks.onFieldChange,
        onConfirm: callbacks.onConfirm,
        onUnconfirm: callbacks.onUnconfirm,
      } satisfies DocumentFlowNodeData,
      draggable: false,
      selectable: false,
      width: DOCUMENT_FLOW_NODE_WIDTH,
      height,
      style: { width: DOCUMENT_FLOW_NODE_WIDTH, height },
    };
  });
}

function toFlowEdges(edges: DocumentFlowEdge[]): Edge[] {
  return edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    label: edge.label,
    animated: true,
    style: { stroke: "#94a3b8" },
    labelStyle: { fontSize: 10, fill: "#64748b" },
  }));
}

function FitViewOnce({ nodeCount }: { nodeCount: number }) {
  const { fitView } = useReactFlow();
  const fittedForCount = useRef(-1);

  useEffect(() => {
    if (nodeCount === 0 || fittedForCount.current === nodeCount) {
      return;
    }
    fittedForCount.current = nodeCount;
    const timer = window.setTimeout(() => {
      void fitView({ padding: 0.25, duration: 250 });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [nodeCount, fitView]);

  return null;
}

interface DocumentFlowCanvasInnerProps {
  nodes: DocumentFlowNode[];
  edges: DocumentFlowEdge[];
  callbacks: NodeCallbacks;
}

function DocumentFlowCanvasInner({ nodes, edges, callbacks }: DocumentFlowCanvasInnerProps) {
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  const nodesSignature = useMemo(
    () =>
      nodes
        .map(
          (node) =>
            `${node.id}:${node.position.x},${node.position.y}:${node.confirmed}:${node.submitted}:${node.fields.map((f) => f.value).join(";")}`
        )
        .join("|"),
    [nodes]
  );

  const lockSignature = useMemo(
    () =>
      `${callbacks.masterDataPending}:${nodes
        .map(
          (node) =>
            `${node.id}:${callbacks.getLocked(node.id)}:${callbacks.getActive(node.id)}`
        )
        .join("|")}`,
    [nodes, callbacks]
  );

  const rfNodes = useMemo(
    () =>
      toFlowNodes(nodes, {
        onFieldChange: (...args) => callbacksRef.current.onFieldChange(...args),
        onConfirm: (...args) => callbacksRef.current.onConfirm(...args),
        onUnconfirm: (...args) => callbacksRef.current.onUnconfirm(...args),
        getLocked: (id) => callbacksRef.current.getLocked(id),
        getActive: (id) => callbacksRef.current.getActive(id),
        masterDataPending: callbacksRef.current.masterDataPending,
      }),
    [nodes, nodesSignature, lockSignature]
  );

  const rfEdges = useMemo(() => toFlowEdges(edges), [edges]);

  if (!nodes.length) {
    return (
      <div
        className="w-full rounded-xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50/50 dark:bg-slate-900/40 flex items-center justify-center text-sm text-slate-600 dark:text-slate-400 p-8 text-center"
        style={{ height: CANVAS_HEIGHT }}
      >
        No events in this diagram yet. After analyzing documents, event nodes appear here for
        inline editing. Products and locations are handled in the panel above.
      </div>
    );
  }

  return (
    <div
      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-100 dark:bg-slate-950"
      style={{ height: CANVAS_HEIGHT }}
    >
      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={nodeTypes}
        proOptions={{ hideAttribution: true }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnDrag
        panOnScroll
        zoomOnScroll
        minZoom={0.15}
        maxZoom={1.5}
      >
        <Background gap={16} size={1} color="#cbd5e1" />
        <Controls showInteractive={false} />
        <MiniMap
          pannable
          zoomable
          nodeColor={(node) => {
            const data = node.data as DocumentFlowNodeData;
            if (data.node.submitted) return "#64748b";
            if (data.node.confirmed) return "#10b981";
            return "#3b82f6";
          }}
          nodeStrokeWidth={3}
        />
        <FitViewOnce nodeCount={nodes.length} />
      </ReactFlow>
    </div>
  );
}

export interface DocumentFlowCanvasProps {
  nodes: DocumentFlowNode[];
  edges: DocumentFlowEdge[];
  callbacks: NodeCallbacks;
}

export function DocumentFlowCanvas(props: DocumentFlowCanvasProps) {
  return (
    <ReactFlowProvider>
      <DocumentFlowCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
