// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import type { TicketStatus, TicketType, Priority } from "@prisma/client";
import { STATUS_LABELS, STATUS_COLORS, TYPE_LABELS, PRIORITY_LABELS, PRIORITY_COLORS } from "@/lib/constants";
import { cn } from "@/lib/utils";

function Badge({ label, color }: { label: string; color: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", color)}>
      {label}
    </span>
  );
}

export const StatusBadge = ({ status }: { status: TicketStatus }) => <Badge label={STATUS_LABELS[status]} color={STATUS_COLORS[status]} />;
export const TypeBadge = ({ type }: { type: TicketType }) => <Badge label={TYPE_LABELS[type]} color="bg-indigo-100 text-indigo-800 ring-indigo-200" />;
export const PriorityBadge = ({ priority }: { priority: Priority }) => <Badge label={PRIORITY_LABELS[priority]} color={PRIORITY_COLORS[priority]} />;
