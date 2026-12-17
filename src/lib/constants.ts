// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import type { TicketStatus, TicketType, Priority } from "@prisma/client";

export const STATUS_LABELS: Record<TicketStatus, string> = {
  OPEN: "Ouvert",
  IN_PROGRESS: "En cours",
  RESOLVED: "Résolu",
  CLOSED: "Fermé",
};

export const STATUS_COLORS: Record<TicketStatus, string> = {
  OPEN: "bg-red-100 text-red-800 ring-red-200",
  IN_PROGRESS: "bg-amber-100 text-amber-800 ring-amber-200",
  RESOLVED: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  CLOSED: "bg-slate-100 text-slate-600 ring-slate-200",
};

export const TYPE_LABELS: Record<TicketType, string> = {
  BUG: "Bug",
  FEATURE: "Feature",
  QUESTION: "Question",
  OTHER: "Autre",
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  LOW: "Basse",
  MEDIUM: "Moyenne",
  HIGH: "Haute",
  URGENT: "Urgente",
};

export const PRIORITY_COLORS: Record<Priority, string> = {
  LOW: "bg-slate-100 text-slate-600 ring-slate-200",
  MEDIUM: "bg-blue-100 text-blue-800 ring-blue-200",
  HIGH: "bg-orange-100 text-orange-800 ring-orange-200",
  URGENT: "bg-red-100 text-red-800 ring-red-300",
};

export const TICKET_TYPES = ["BUG", "FEATURE", "QUESTION", "OTHER"] as const;
export const TICKET_STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const;
export const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
