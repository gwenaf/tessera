// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import type { Project, TicketStatus, TicketType, Priority } from "@prisma/client";
import { TICKET_STATUSES, TICKET_TYPES, PRIORITIES, STATUS_LABELS, TYPE_LABELS, PRIORITY_LABELS } from "@/lib/constants";
import Link from "next/link";

type Current = {
  q?: string;
  status?: TicketStatus;
  type?: TicketType;
  priority?: Priority;
  projectId?: string;
  tag?: string;
  assignee?: "me" | "none";
};

const selectClass =
  "rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none";

export default function TicketFilters({
  projects,
  current,
  canAssignToMe,
}: {
  projects: Project[];
  current: Current;
  canAssignToMe: boolean;
}) {
  return (
    <form method="get" action="/admin" className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-slate-500">Recherche</label>
        <input
          type="search"
          name="q"
          defaultValue={current.q ?? ""}
          placeholder="Titre, description…"
          className="w-48 rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-slate-500">Projet</label>
        <select name="project" defaultValue={current.projectId ?? ""} className={selectClass}>
          <option value="">Tous</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-slate-500">Statut</label>
        <select name="status" defaultValue={current.status ?? ""} className={selectClass}>
          <option value="">Tous</option>
          {TICKET_STATUSES.map((s) => (
            <option key={s} value={s}>{STATUS_LABELS[s]}</option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-slate-500">Type</label>
        <select name="type" defaultValue={current.type ?? ""} className={selectClass}>
          <option value="">Tous</option>
          {TICKET_TYPES.map((t) => (
            <option key={t} value={t}>{TYPE_LABELS[t]}</option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-slate-500">Priorité</label>
        <select name="priority" defaultValue={current.priority ?? ""} className={selectClass}>
          <option value="">Toutes</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="filter-tag" className="text-xs font-medium text-slate-500">Tag</label>
        <input
          id="filter-tag"
          name="tag"
          defaultValue={current.tag ?? ""}
          placeholder="ex. paiement"
          className="w-32 rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="filter-assignee" className="text-xs font-medium text-slate-500">Assignation</label>
        <select id="filter-assignee" name="assignee" defaultValue={current.assignee ?? ""} className={selectClass}>
          <option value="">Toutes</option>
          {canAssignToMe && <option value="me">Mes tickets</option>}
          <option value="none">Non assignés</option>
        </select>
      </div>
      <button type="submit" className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700">
        Filtrer
      </button>
      <Link href="/admin" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100">
        Réinitialiser
      </Link>
    </form>
  );
}
