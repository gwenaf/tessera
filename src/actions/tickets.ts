// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

"use server";

import { prisma } from "@/lib/db";
import { requireActor } from "@/lib/session";
import { projectAdminScope, ticketScope, type Actor } from "@/lib/access";
import { assignTicket, normalizeTags } from "@/lib/tickets";
import { revalidatePath } from "next/cache";
import { notifyStatusChange } from "@/lib/mail";
import { STATUS_LABELS, PRIORITY_LABELS, TYPE_LABELS } from "@/lib/constants";
import type { TicketStatus, TicketType, Priority } from "@prisma/client";
import { z } from "zod";

// Charge un ticket uniquement s'il est dans la portée de l'acteur : un id hors portée est « introuvable ».
async function loadTicket(actor: Actor, ticketId: string) {
  const ticket = await prisma.ticket.findFirst({
    where: { id: ticketId, ...ticketScope(actor) },
    include: { project: true },
  });
  if (!ticket) throw new Error("Ticket introuvable");
  return ticket;
}

export async function updateStatus(ticketId: string, status: TicketStatus) {
  const actor = await requireActor();
  const ticket = await loadTicket(actor, ticketId);
  if (ticket.status === status) return;
  const updated = await prisma.ticket.update({ where: { id: ticketId }, data: { status } });
  await prisma.activity.create({
    data: {
      ticketId,
      kind: "STATUS_CHANGED",
      message: `Statut : ${STATUS_LABELS[ticket.status]} → ${STATUS_LABELS[status]} (par ${actor.label})`,
    },
  });
  await notifyStatusChange(updated, ticket.project, ticket.status);
  revalidatePath(`/admin/tickets/${ticketId}`);
  revalidatePath("/admin");
}

export async function updatePriority(ticketId: string, priority: Priority) {
  const actor = await requireActor();
  const ticket = await loadTicket(actor, ticketId);
  if (ticket.priority === priority) return;
  await prisma.ticket.update({ where: { id: ticketId }, data: { priority } });
  await prisma.activity.create({
    data: {
      ticketId,
      kind: "PRIORITY_CHANGED",
      message: `Priorité : ${PRIORITY_LABELS[ticket.priority]} → ${PRIORITY_LABELS[priority]} (par ${actor.label})`,
    },
  });
  revalidatePath(`/admin/tickets/${ticketId}`);
  revalidatePath("/admin");
}

export async function updateType(ticketId: string, type: TicketType) {
  const actor = await requireActor();
  const ticket = await loadTicket(actor, ticketId);
  if (ticket.type === type) return;
  await prisma.ticket.update({ where: { id: ticketId }, data: { type } });
  await prisma.activity.create({
    data: {
      ticketId,
      kind: "TYPE_CHANGED",
      message: `Type : ${TYPE_LABELS[ticket.type]} → ${TYPE_LABELS[type]} (par ${actor.label})`,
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
  const actor = await requireActor();
  await loadTicket(actor, ticketId);
  const parsed = commentSchema.parse(input);
  await prisma.comment.create({
    data: { ticketId, author: actor.label, body: parsed.body, isInternal: parsed.isInternal },
  });
  await prisma.activity.create({
    data: {
      ticketId,
      kind: "COMMENT_ADDED",
      message: parsed.isInternal ? `Note interne ajoutée (par ${actor.label})` : `Commentaire ajouté (par ${actor.label})`,
    },
  });
  revalidatePath(`/admin/tickets/${ticketId}`);
}

export async function updateTags(ticketId: string, tagsCsv: string) {
  const actor = await requireActor();
  await loadTicket(actor, ticketId);
  await prisma.ticket.update({ where: { id: ticketId }, data: { tags: normalizeTags(tagsCsv.split(",")) } });
  revalidatePath(`/admin/tickets/${ticketId}`);
  revalidatePath("/admin");
}

export async function updateAssignee(ticketId: string, userId: string | null) {
  const actor = await requireActor();
  const ticket = await loadTicket(actor, ticketId);
  await assignTicket(ticket, userId ? { id: userId } : null, actor);
  revalidatePath(`/admin/tickets/${ticketId}`);
  revalidatePath("/admin");
}

export async function deleteTicket(ticketId: string) {
  const actor = await requireActor();
  // Suppression réservée aux admins de l'équipe du projet
  const { count } = await prisma.ticket.deleteMany({ where: { id: ticketId, project: projectAdminScope(actor) } });
  if (count === 0) throw new Error("Ticket introuvable");
  revalidatePath("/admin");
}
