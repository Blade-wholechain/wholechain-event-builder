import { v4 as uuidv4 } from "uuid";
import type {
  ChatMessage,
  WorkflowDefinition,
  WorkflowRun,
  WorkflowStage,
  WorkflowStageRunState,
} from "./types";
import {
  MAX_WORKFLOW_RUNS,
  WORKFLOW_RUNS_STORAGE_KEY,
  WORKFLOWS_STORAGE_KEY,
} from "./types";

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") {
    return fallback;
  }
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      return fallback;
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error(`Failed to write localStorage key "${key}":`, error);
  }
}

/** Strip base64 payloads before persisting runs — avoids quota errors and huge JSON. */
function stripMessagesForStorage(messages: ChatMessage[]): ChatMessage[] {
  return messages.map((message) => ({
    ...message,
    attachments: message.attachments?.map((attachment) => ({
      id: attachment.id,
      name: attachment.name,
      mediaType: attachment.mediaType,
      base64: "",
    })),
  }));
}

function prepareRunForStorage(run: WorkflowRun): WorkflowRun {
  return {
    ...run,
    messages: stripMessagesForStorage(run.messages),
  };
}

export function loadWorkflows(): WorkflowDefinition[] {
  return readJson<WorkflowDefinition[]>(WORKFLOWS_STORAGE_KEY, []);
}

export function saveWorkflows(workflows: WorkflowDefinition[]): void {
  writeJson(WORKFLOWS_STORAGE_KEY, workflows);
}

export function getWorkflowById(id: string): WorkflowDefinition | undefined {
  return loadWorkflows().find((w) => w.id === id);
}

export function saveWorkflow(workflow: WorkflowDefinition): WorkflowDefinition {
  const workflows = loadWorkflows();
  const index = workflows.findIndex((w) => w.id === workflow.id);
  const next = { ...workflow, updatedAt: Date.now() };

  if (index >= 0) {
    workflows[index] = next;
  } else {
    workflows.push(next);
  }

  saveWorkflows(workflows);
  return next;
}

export function deleteWorkflow(id: string): void {
  saveWorkflows(loadWorkflows().filter((w) => w.id !== id));
}

export function duplicateWorkflow(id: string): WorkflowDefinition | undefined {
  const source = getWorkflowById(id);
  if (!source) {
    return undefined;
  }

  const now = Date.now();
  const copy: WorkflowDefinition = {
    ...source,
    id: uuidv4(),
    name: `${source.name} (copy)`,
    createdAt: now,
    updatedAt: now,
    stages: source.stages.map((stage) => ({
      ...stage,
      id: uuidv4(),
    })),
  };

  return saveWorkflow(copy);
}

export function createWorkflowStage(
  eventType: WorkflowStage["eventType"],
  order: number,
  label?: string
): WorkflowStage {
  return {
    id: uuidv4(),
    eventType,
    label,
    order,
  };
}

export function createEmptyWorkflow(
  source: WorkflowDefinition["source"] = "manual"
): WorkflowDefinition {
  const now = Date.now();
  return {
    id: uuidv4(),
    name: "",
    description: "",
    stages: [],
    createdAt: now,
    updatedAt: now,
    source,
  };
}

export function loadWorkflowRuns(): WorkflowRun[] {
  return readJson<WorkflowRun[]>(WORKFLOW_RUNS_STORAGE_KEY, []);
}

export function saveWorkflowRuns(runs: WorkflowRun[]): void {
  const trimmed = runs
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, MAX_WORKFLOW_RUNS)
    .map(prepareRunForStorage);
  writeJson(WORKFLOW_RUNS_STORAGE_KEY, trimmed);
}

export function getWorkflowRunById(id: string): WorkflowRun | undefined {
  return loadWorkflowRuns().find((r) => r.id === id);
}

export function saveWorkflowRun(run: WorkflowRun): WorkflowRun {
  const runs = loadWorkflowRuns();
  const index = runs.findIndex((r) => r.id === run.id);

  if (index >= 0) {
    runs[index] = run;
  } else {
    runs.unshift(run);
  }

  saveWorkflowRuns(runs);
  return run;
}

export function createWorkflowRun(workflow: WorkflowDefinition): WorkflowRun {
  const firstStage = workflow.stages[0];
  if (!firstStage) {
    throw new Error("Workflow must have at least one stage to run.");
  }

  const stageStates: WorkflowStageRunState[] = workflow.stages.map((stage) => ({
    stageId: stage.id,
    documents: [],
    eventsSubmitted: 0,
  }));

  const run: WorkflowRun = {
    id: uuidv4(),
    workflowId: workflow.id,
    workflowName: workflow.name,
    workflowStages: workflow.stages,
    workflowMasterDataDefaults: workflow.masterDataDefaults,
    activeStageId: firstStage.id,
    stageStates,
    unassignedDocuments: [],
    messages: [],
    status: "in_progress",
    startedAt: Date.now(),
  };

  return saveWorkflowRun(run);
}

export function getActiveWorkflowRun(): WorkflowRun | undefined {
  return loadWorkflowRuns().find((r) => r.status === "in_progress");
}
