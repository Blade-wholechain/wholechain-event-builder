"use client";

import { useState } from "react";
import type { AppConfig, DocumentFlow } from "@/lib/types";
import {
  createEmptyDocumentFlow,
  getDocumentFlowById,
  hydrateDocumentFlowForEdit,
} from "@/lib/document-flow-storage";
import { DocumentFlowLibrary } from "./DocumentFlowLibrary";
import { DocumentFlowEditor } from "./DocumentFlowEditor";

type DocumentFlowsView = "library" | "editor";

interface DocumentFlowsPageProps {
  config: AppConfig;
}

export function DocumentFlowsPage({ config }: DocumentFlowsPageProps) {
  const [view, setView] = useState<DocumentFlowsView>("library");
  const [activeFlow, setActiveFlow] = useState<DocumentFlow | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const bumpRefresh = () => setRefreshKey((key) => key + 1);

  if (view === "editor" && activeFlow) {
    return (
      <DocumentFlowEditor
        key={activeFlow.id}
        flow={activeFlow}
        config={config}
        onBack={() => {
          setActiveFlow(null);
          setView("library");
          bumpRefresh();
        }}
        onSaved={bumpRefresh}
      />
    );
  }

  return (
    <DocumentFlowLibrary
      refreshKey={refreshKey}
      onNew={() => {
        setActiveFlow(createEmptyDocumentFlow());
        setView("editor");
      }}
      onOpen={(flow) => {
        const latest = getDocumentFlowById(flow.id) ?? flow;
        setActiveFlow(hydrateDocumentFlowForEdit(latest));
        setView("editor");
      }}
    />
  );
}
