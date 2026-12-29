// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { TicketStatus, TicketType, Priority } from "@prisma/client";
import { TICKET_STATUSES, TICKET_TYPES, PRIORITIES, STATUS_LABELS, TYPE_LABELS, PRIORITY_LABELS } from "@/lib/constants";
import { updateStatus, updatePriority, updateType, updateTags, updateAssignee } from "@/actions/tickets";

type Props = {
  ticketId: string;
  status: TicketStatus;
  type: TicketType;
  priority: Priority;
  tags: string[];
  assigneeId: string | null;
  assignees: { id: string; email: string; name: string | null }[];
};

const selectClass =
  "w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none";

export default function TicketActions({ ticketId, status, type, priority, tags, assigneeId, assignees }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [tagsInput, setTagsInput] = useState(tags.join(", "));

  function run(action: () => Promise<void>) {
    startTransition(async () => {
      await action();
      router.refresh();
    });
  }

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-sm font-semibold text-slate-700">Actions</h2>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-500">Statut</label>
        <select
          className={selectClass}
          defaultValue={status}
          disabled={pending}
          onChange={(e) => run(() => updateStatus(ticketId, e.target.value as TicketStatus))}
        >
          {TICKET_STATUSES.map((s) => (
            <option key={s} value={s}>{STATUS_LABELS[s]}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="ticket-assignee" className="mb-1 block text-xs font-medium text-slate-500">Assigné à</label>
        <select
          id="ticket-assignee"
          className={selectClass}
          defaultValue={assigneeId ?? ""}
          disabled={pending}
          onChange={(e) => run(() => updateAssignee(ticketId, e.target.value || null))}
        >
          <option value="">Personne</option>
          {assignees.map((u) => (
            <option key={u.id} value={u.id}>{u.name ? `${u.name} (${u.email})` : u.email}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-500">Priorité</label>
        <select
          className={selectClass}
          defaultValue={priority}
          disabled={pending}
          onChange={(e) => run(() => updatePriority(ticketId, e.target.value as Priority))}
        >
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-500">Type</label>
        <select
          className={selectClass}
          defaultValue={type}
          disabled={pending}
          onChange={(e) => run(() => updateType(ticketId, e.target.value as TicketType))}
        >
          {TICKET_TYPES.map((t) => (
            <option key={t} value={t}>{TYPE_LABELS[t]}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-500">Tags (séparés par des virgules)</label>
        <div className="flex gap-2">
          <input
            className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
          />
          <button
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
            disabled={pending}
            onClick={() => run(() => updateTags(ticketId, tagsInput))}
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
}
