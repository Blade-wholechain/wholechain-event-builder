"use client";

import { useState } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  horizontalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus, Trash2, X } from "lucide-react";
import type { AppConfig, WholechainEventType, WorkflowDefinition, WorkflowMasterDataDefaults, WorkflowStage } from "@/lib/types";
import { EVENT_TYPES, getEventTypeMeta } from "@/lib/event-types";
import {
  createWorkflowStage,
  saveWorkflow,
} from "@/lib/workflow-storage";
import { StageChip } from "./StageChip";
import { MasterDataDefaultsEditor } from "./MasterDataDefaultsEditor";
import { cn } from "@/lib/cn";

interface WorkflowBuilderProps {
  workflow: WorkflowDefinition;
  config: AppConfig;
  onSave: (workflow: WorkflowDefinition) => void;
  onCancel: () => void;
}

function SortableStageItem({
  stage,
  onRemove,
  onLabelChange,
}: {
  stage: WorkflowStage;
  onRemove: () => void;
  onLabelChange: (label: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [labelDraft, setLabelDraft] = useState(stage.label ?? "");
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: stage.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const saveLabel = () => {
    onLabelChange(labelDraft.trim());
    setEditing(false);
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex flex-col items-center gap-2 min-w-[120px]",
        isDragging && "opacity-60 z-10"
      )}
    >
      <div className="flex items-center gap-1 w-full">
        <button
          type="button"
          className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-grab active:cursor-grabbing"
          {...attributes}
          {...listeners}
          aria-label="Drag to reorder"
        >
          <GripVertical className="w-4 h-4" />
        </button>
        <StageChip stage={stage} className="flex-1" />
        <button
          type="button"
          onClick={onRemove}
          className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
          aria-label="Remove stage"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
      {editing ? (
        <div className="flex gap-1 w-full">
          <input
            value={labelDraft}
            onChange={(e) => setLabelDraft(e.target.value)}
            placeholder="Optional label"
            className="flex-1 text-xs rounded border border-slate-200 dark:border-slate-700 px-2 py-1 bg-white dark:bg-slate-950"
            onKeyDown={(e) => {
              if (e.key === "Enter") saveLabel();
              if (e.key === "Escape") setEditing(false);
            }}
            autoFocus
          />
          <button type="button" onClick={saveLabel} className="text-xs text-wholechain-500">
            OK
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setLabelDraft(stage.label ?? "");
            setEditing(true);
          }}
          className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
        >
          {stage.label ? `Label: ${stage.label}` : "Add label"}
        </button>
      )}
    </div>
  );
}

export function WorkflowBuilder({ workflow: initial, config, onSave, onCancel }: WorkflowBuilderProps) {
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description ?? "");
  const [masterDataDefaults, setMasterDataDefaults] = useState<
    WorkflowMasterDataDefaults | undefined
  >(initial.masterDataDefaults);
  const [stages, setStages] = useState<WorkflowStage[]>(
    [...initial.stages].sort((a, b) => a.order - b.order)
  );
  const [expandedStageId, setExpandedStageId] = useState<string | null>(null);
  const [showPalette, setShowPalette] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const addStage = (eventType: WholechainEventType) => {
    const next = createWorkflowStage(eventType, stages.length);
    setStages((prev) => [...prev, next]);
    setShowPalette(false);
  };

  const removeStage = (id: string) => {
    setStages((prev) =>
      prev.filter((s) => s.id !== id).map((s, i) => ({ ...s, order: i }))
    );
  };

  const updateLabel = (id: string, label: string) => {
    setStages((prev) =>
      prev.map((s) => (s.id === id ? { ...s, label: label || undefined } : s))
    );
  };

  const updateStageDefaults = (id: string, defaults: WorkflowMasterDataDefaults | undefined) => {
    setStages((prev) =>
      prev.map((s) =>
        s.id === id ? { ...s, masterDataDefaults: defaults } : s
      )
    );
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setStages((prev) => {
      const oldIndex = prev.findIndex((s) => s.id === active.id);
      const newIndex = prev.findIndex((s) => s.id === over.id);
      return arrayMove(prev, oldIndex, newIndex).map((s, i) => ({ ...s, order: i }));
    });
  };

  const handleSave = () => {
    if (!name.trim()) {
      setError("Workflow name is required.");
      return;
    }
    if (!stages.length) {
      setError("Add at least one stage.");
      return;
    }

    const saved = saveWorkflow({
      ...initial,
      name: name.trim(),
      description: description.trim() || undefined,
      masterDataDefaults,
      stages,
      updatedAt: Date.now(),
    });
    onSave(saved);
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {initial.name ? "Edit workflow" : "New workflow"}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Build your event pipeline. Drag stages to reorder.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
          aria-label="Close builder"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
            Workflow name
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Supplier import"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
            Description (optional)
          </label>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What this workflow is for"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm bg-white dark:bg-slate-950"
          />
        </div>
      </div>

      <MasterDataDefaultsEditor
        config={config}
        value={masterDataDefaults}
        onChange={setMasterDataDefaults}
        title="Workflow-wide defaults"
        description="Pin product and location IDs that apply across stages. Each field is only used for the event types noted below."
      />

      <div>
        <h3 className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-3">Pipeline</h3>
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-4 min-h-[120px] overflow-x-auto">
          {stages.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-6">
              No stages yet. Add your first event type below.
            </p>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={stages.map((s) => s.id)} strategy={horizontalListSortingStrategy}>
                <div className="flex items-start gap-4">
                  {stages.map((stage, index) => (
                    <div key={stage.id} className="flex items-start">
                      <SortableStageItem
                        stage={stage}
                        onRemove={() => removeStage(stage.id)}
                        onLabelChange={(label) => updateLabel(stage.id, label)}
                      />
                      {index < stages.length - 1 && (
                        <span className="text-slate-300 dark:text-slate-600 mt-3 px-1">→</span>
                      )}
                    </div>
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </div>
      </div>

      <div className="relative">
        <button
          type="button"
          onClick={() => setShowPalette((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add stage
        </button>

        {showPalette && (
          <div className="absolute left-0 top-full mt-2 z-20 w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-2 grid gap-1">
            {EVENT_TYPES.map((meta) => (
              <button
                key={meta.type}
                type="button"
                onClick={() => addStage(meta.type)}
                className={cn(
                  "text-left rounded-lg px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-800",
                  meta.colorClass
                )}
              >
                <span className="font-medium">{meta.label}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400 font-normal">
                  {meta.description}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {stages.length > 0 && (
        <div className="space-y-3">
          <div>
            <h3 className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Per-stage defaults (optional)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Override workflow-wide defaults for specific event stages — e.g. commission uses one
              product, receive uses another.
            </p>
          </div>
          <div className="space-y-2">
            {[...stages]
              .sort((a, b) => a.order - b.order)
              .map((stage, index) => {
                const meta = getEventTypeMeta(stage.eventType);
                const isExpanded = expandedStageId === stage.id;
                const hasDefaults = Boolean(stage.masterDataDefaults);
                return (
                  <div
                    key={stage.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-700"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedStageId(isExpanded ? null : stage.id)}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs text-slate-400 w-5">{index + 1}.</span>
                        <StageChip stage={stage} size="sm" />
                        {hasDefaults && (
                          <span className="text-xs text-wholechain-600 dark:text-wholechain-400">
                            Pinned IDs
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-400">{isExpanded ? "Hide" : "Configure"}</span>
                    </button>
                    {isExpanded && (
                      <div className="px-3 pb-3 border-t border-slate-100 dark:border-slate-800 overflow-visible">
                        <MasterDataDefaultsEditor
                          config={config}
                          eventType={stage.eventType}
                          value={stage.masterDataDefaults}
                          onChange={(defaults) => updateStageDefaults(stage.id, defaults)}
                          title={`${stage.label || meta.label} defaults`}
                          description={`Product/location IDs for this ${stage.eventType} stage only.`}
                          compact
                        />
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {error && (
        <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
      )}

      <div className="flex gap-3 justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSave}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-wholechain-500 text-white hover:bg-wholechain-600"
        >
          Save workflow
        </button>
      </div>
    </div>
  );
}
