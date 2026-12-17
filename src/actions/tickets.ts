// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { notifyStatusChange } from "@/lib/mail";
import { STATUS_LABELS, PRIORITY_LABELS, TYPE_LABELS } from "@/lib/constants";
import type { TicketStatus, TicketType, Priority } from "@prisma/client";
import { z } from "zod";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.email) throw new Error("Non authentifié");
  return session.user.email;
}

export async function updateStatus(ticketId: string, status: TicketStatus) {
  const admin = await requireAdmin();
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId }, include: { project: true } });
  if (!ticket) throw new Error("Ticket introuvable");
  if (ticket.status === status) return;
  const updated = await prisma.ticket.update({ where: { id: ticketId }, data: { status } });
  await prisma.activity.create({
    data: {
      ticketId,
      kind: "STATUS_CHANGED",
      message: `Statut : ${STATUS_LABELS[ticket.status]} → ${STATUS_LABELS[status]} (par ${admin})`,
    },
  });
  await notifyStatusChange(updated, ticket.project, ticket.status);
  revalidatePath(`/admin/tickets/${ticketId}`);
  revalidatePath("/admin");
}

export async function updatePriority(ticketId: string, priority: Priority) {
  const admin = await requireAdmin();
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) throw new Error("Ticket introuvable");
  if (ticket.priority === priority) return;
  await prisma.ticket.update({ where: { id: ticketId }, data: { priority } });
  await prisma.activity.create({
    data: {
      ticketId,
      kind: "PRIORITY_CHANGED",
      message: `Priorité : ${PRIORITY_LABELS[ticket.priority]} → ${PRIORITY_LABELS[priority]} (par ${admin})`,
    },
  });
  revalidatePath(`/admin/tickets/${ticketId}`);
  revalidatePath("/admin");
}

export async function updateType(ticketId: string, type: TicketType) {
  const admin = await requireAdmin();
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) throw new Error("Ticket introuvable");
  if (ticket.type === type) return;
  await prisma.ticket.update({ where: { id: ticketId }, data: { type } });
  await prisma.activity.create({
    data: {
      ticketId,
      kind: "TYPE_CHANGED",
      message: `Type : ${TYPE_LABELS[ticket.type]} → ${TYPE_LABELS[type]} (par ${admin})`,
    },
  });
  revalidatePath(`/admin/tickets/${ticketId}`);
  revalidatePath("/admin");
}

const commentSchema = z.object({
  body: z.string().min(1).max(5000),
  isInternal: z.boolean().default(false),
});

export async function addComment(ticketId: string, input: { body: string; isInternal: boolean }) {
  const admin = await requireAdmin();
  const parsed = commentSchema.parse(input);
  await prisma.comment.create({
    data: { ticketId, author: admin, body: parsed.body, isInternal: parsed.isInternal },
  });
  await prisma.activity.create({
    data: {
      ticketId,
      kind: "COMMENT_ADDED",
      message: parsed.isInternal ? `Note interne ajoutée (par ${admin})` : `Commentaire ajouté (par ${admin})`,
    },
  });
  revalidatePath(`/admin/tickets/${ticketId}`);
}

export async function updateTags(ticketId: string, tagsCsv: string) {
  await requireAdmin();
  const tags = tagsCsv
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 20);
  await prisma.ticket.update({ where: { id: ticketId }, data: { tags } });
  revalidatePath(`/admin/tickets/${ticketId}`);
}

export async function deleteTicket(ticketId: string) {
  await requireAdmin();
  await prisma.ticket.delete({ where: { id: ticketId } });
  revalidatePath("/admin");
}
