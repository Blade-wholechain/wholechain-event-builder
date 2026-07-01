import type { WholechainEventType } from "./types";

export interface EventTypeMeta {
  type: WholechainEventType;
  label: string;
  shortLabel: string;
  description: string;
  colorClass: string;
  borderClass: string;
  bgClass: string;
}

export const EVENT_TYPES: EventTypeMeta[] = [
  {
    type: "receive",
    label: "Receive",
    shortLabel: "Receive",
    description: "Inbound goods from a supplier",
    colorClass: "text-blue-700 dark:text-blue-300",
    borderClass: "border-blue-300 dark:border-blue-700",
    bgClass: "bg-blue-50 dark:bg-blue-950/50",
  },
  {
    type: "ship",
    label: "Ship",
    shortLabel: "Ship",
    description: "Outbound shipment between locations",
    colorClass: "text-indigo-700 dark:text-indigo-300",
    borderClass: "border-indigo-300 dark:border-indigo-700",
    bgClass: "bg-indigo-50 dark:bg-indigo-950/50",
  },
  {
    type: "commission",
    label: "Commission",
    shortLabel: "Commission",
    description: "New inventory created at a location",
    colorClass: "text-emerald-700 dark:text-emerald-300",
    borderClass: "border-emerald-300 dark:border-emerald-700",
    bgClass: "bg-emerald-50 dark:bg-emerald-950/50",
  },
  {
    type: "decommission",
    label: "Decommission",
    shortLabel: "Decommission",
    description: "Inventory removed or destroyed",
    colorClass: "text-red-700 dark:text-red-300",
    borderClass: "border-red-300 dark:border-red-700",
    bgClass: "bg-red-50 dark:bg-red-950/50",
  },
  {
    type: "transform",
    label: "Transform",
    shortLabel: "Transform",
    description: "Input products converted to outputs",
    colorClass: "text-amber-700 dark:text-amber-300",
    borderClass: "border-amber-300 dark:border-amber-700",
    bgClass: "bg-amber-50 dark:bg-amber-950/50",
  },
  {
    type: "aggregation",
    label: "Aggregation",
    shortLabel: "Aggregate",
    description: "Products packed into a container",
    colorClass: "text-purple-700 dark:text-purple-300",
    borderClass: "border-purple-300 dark:border-purple-700",
    bgClass: "bg-purple-50 dark:bg-purple-950/50",
  },
  {
    type: "disaggregation",
    label: "Disaggregation",
    shortLabel: "Disaggregate",
    description: "Container broken apart",
    colorClass: "text-orange-700 dark:text-orange-300",
    borderClass: "border-orange-300 dark:border-orange-700",
    bgClass: "bg-orange-50 dark:bg-orange-950/50",
  },
];

export function getEventTypeMeta(type: WholechainEventType): EventTypeMeta {
  return EVENT_TYPES.find((e) => e.type === type) ?? EVENT_TYPES[0];
}

export function formatWorkflowStagesSummary(
  stages: { eventType: WholechainEventType; label?: string }[]
): string {
  return stages
    .map((s) => s.label?.trim() || getEventTypeMeta(s.eventType).shortLabel)
    .join(" → ");
}
