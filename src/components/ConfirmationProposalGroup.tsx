"use client";

import { useEffect, useMemo, useRef } from "react";
import type { ConfirmationProposal } from "@/lib/types";
import {
  getProposalKind,
  getProposalOrder,
  proposalKey,
  sortConfirmationProposals,
} from "@/lib/confirmation-blocks";
import { EditableEventConfirmation } from "./EditableEventConfirmation";

interface ConfirmationProposalGroupProps {
  messageId: string;
  proposals: ConfirmationProposal[];
  confirmedProposalIds: Set<string>;
  submittedProposalIds: Set<string>;
  proposalEdits: Record<string, ConfirmationProposal>;
  focusProposalId: string | null;
  onFocusProposal: (proposalId: string | null) => void;
  onConfirm: (
    messageId: string,
    proposal: ConfirmationProposal,
    remaining: ConfirmationProposal[]
  ) => void;
  onUnconfirm: (
    messageId: string,
    proposal: ConfirmationProposal,
    allInGroup: ConfirmationProposal[]
  ) => void;
  onSubmitAll: (messageId: string, proposals: ConfirmationProposal[]) => void;
}

export function ConfirmationProposalGroup({
  messageId,
  proposals,
  confirmedProposalIds,
  submittedProposalIds,
  proposalEdits,
  focusProposalId,
  onFocusProposal,
  onConfirm,
  onUnconfirm,
  onSubmitAll,
}: ConfirmationProposalGroupProps) {
  const sorted = useMemo(() => sortConfirmationProposals(proposals), [proposals]);
  const refs = useRef<Record<string, HTMLDivElement | null>>({});

  const isSubmitted = (proposal: ConfirmationProposal) =>
    submittedProposalIds.has(proposalKey(messageId, proposal.id));

  const isConfirmed = (proposal: ConfirmationProposal) =>
    confirmedProposalIds.has(proposalKey(messageId, proposal.id));

  const groupSubmitted = sorted.length > 0 && sorted.every(isSubmitted);

  const firstOpenIndex = sorted.findIndex(
    (proposal) => !isConfirmed(proposal) && !isSubmitted(proposal)
  );

  const allConfirmed =
    sorted.length > 0 &&
    sorted.every((proposal) => isConfirmed(proposal) || isSubmitted(proposal));

  const hasEvents = sorted.some((proposal) => getProposalKind(proposal) === "event");
  const hasMasterData = sorted.some((proposal) => getProposalKind(proposal) !== "event");

  useEffect(() => {
    if (!focusProposalId) {
      return;
    }
    const node = refs.current[focusProposalId];
    if (node) {
      window.setTimeout(() => {
        node.scrollIntoView({ behavior: "smooth", block: "center" });
        onFocusProposal(null);
      }, 150);
    }
  }, [focusProposalId, onFocusProposal]);

  const resolveProposal = (proposal: ConfirmationProposal) =>
    proposalEdits[proposalKey(messageId, proposal.id)] ?? proposal;

  return (
    <div className="space-y-3 my-3">
      <p className="text-xs text-slate-600 dark:text-slate-300 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 px-3 py-2">
        {groupSubmitted ? (
          <>All items in this set were submitted to Wholechain.</>
        ) : (
          <>
            Confirm each table <strong>in order</strong> — confirming locks that table and unlocks
            the next. Nothing is sent to Wholechain until you click{" "}
            <strong>Submit all to Wholechain</strong> at the end.
            {hasMasterData && hasEvents
              ? " Review products and locations first, then events."
              : null}{" "}
            Edit any confirmed table to unlock it (and any later tables).
          </>
        )}
      </p>

      {sorted.map((proposal, index) => {
        const submitted = isSubmitted(proposal);
        const confirmed = isConfirmed(proposal);
        const isLocked =
          !submitted && !confirmed && index > firstOpenIndex && firstOpenIndex !== -1;
        const isActive = !submitted && !confirmed && index === firstOpenIndex;

        return (
          <div
            key={proposal.id}
            ref={(node) => {
              refs.current[proposal.id] = node;
            }}
          >
            <EditableEventConfirmation
              proposal={resolveProposal(proposal)}
              confirmed={confirmed}
              submitted={submitted}
              locked={isLocked}
              active={isActive}
              stageIndex={getProposalOrder(proposal)}
              onConfirm={(updated) =>
                onConfirm(
                  messageId,
                  updated,
                  sorted.filter(
                    (item) =>
                      getProposalOrder(item) > getProposalOrder(updated) &&
                      !isConfirmed(item) &&
                      !isSubmitted(item)
                  )
                )
              }
              onUnconfirm={() => onUnconfirm(messageId, proposal, sorted)}
            />
          </div>
        );
      })}

      {allConfirmed && !groupSubmitted && (
        <button
          type="button"
          onClick={() =>
            onSubmitAll(
              messageId,
              sorted.map((proposal) => resolveProposal(proposal))
            )
          }
          className="w-full sm:w-auto px-5 py-2.5 text-sm font-semibold rounded-lg bg-wholechain-500 text-white hover:bg-wholechain-600 transition-colors shadow-sm"
        >
          Submit all to Wholechain ({sorted.length}{" "}
          {sorted.length === 1 ? "item" : "items"})
        </button>
      )}
    </div>
  );
}

/** @deprecated Use ConfirmationProposalGroup */
export const WorkflowConfirmationGroup = ConfirmationProposalGroup;
