"use client";

import { useState } from "react";
import type { AppConfig, WorkflowDefinition } from "@/lib/types";
import { createEmptyWorkflow } from "@/lib/workflow-storage";
import { WorkflowLibrary } from "./WorkflowLibrary";
import { WorkflowBuilder } from "./WorkflowBuilder";
import { WorkflowSuggestPanel } from "./WorkflowSuggestPanel";
import { WorkflowRunView } from "./WorkflowRunView";

type WorkflowsView = "library" | "builder" | "suggest" | "run";

interface WorkflowsPageProps {
  config: AppConfig;
  modelLabel: string;
}

export function WorkflowsPage({ config, modelLabel }: WorkflowsPageProps) {
  const [view, setView] = useState<WorkflowsView>("library");
  const [editingWorkflow, setEditingWorkflow] = useState<WorkflowDefinition | null>(null);
  const [runningWorkflow, setRunningWorkflow] = useState<WorkflowDefinition | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const bumpRefresh = () => setRefreshKey((k) => k + 1);

  if (view === "run" && runningWorkflow) {
    return (
      <WorkflowRunView
        workflow={runningWorkflow}
        config={config}
        modelLabel={modelLabel}
        onEndRun={() => {
          setRunningWorkflow(null);
          setView("library");
          bumpRefresh();
        }}
      />
    );
  }

  if (view === "builder" && editingWorkflow) {
    return (
      <WorkflowBuilder
        key={editingWorkflow.id}
        workflow={editingWorkflow}
        config={config}
        onSave={() => {
          setEditingWorkflow(null);
          setView("library");
          bumpRefresh();
        }}
        onCancel={() => {
          setEditingWorkflow(null);
          setView("library");
        }}
      />
    );
  }

  if (view === "suggest") {
    return (
      <WorkflowSuggestPanel
        config={config}
        onCancel={() => setView("library")}
        onSaved={() => {
          setView("library");
          bumpRefresh();
        }}
      />
    );
  }

  return (
    <WorkflowLibrary
      refreshKey={refreshKey}
      onNewManual={() => {
        setEditingWorkflow(createEmptyWorkflow("manual"));
        setView("builder");
      }}
      onSuggest={() => setView("suggest")}
      onEdit={(workflow) => {
        setEditingWorkflow(workflow);
        setView("builder");
      }}
      onRun={(workflow) => {
        setRunningWorkflow(workflow);
        setView("run");
      }}
    />
  );
}
