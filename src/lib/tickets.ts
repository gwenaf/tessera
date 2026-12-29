// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

// Règles métier partagées entre les actions de l'admin et les outils MCP.
import { prisma } from "./db";
import { projectUsersScope, type Actor } from "./access";
import { notifyAssigned } from "./mail";

export function normalizeTags(tags: string[]): string[] {
  return [...new Set(tags.map((t) => t.trim().toLowerCase().slice(0, 50)).filter(Boolean))].slice(0, 20);
}

/**
 * Assigne (ou désassigne avec null) un ticket. L'appelant a déjà vérifié que l'acteur voit le ticket ;
 * ici on vérifie que la personne désignée a elle-même accès au projet.
 */
export async function assignTicket(
  ticket: { id: string; title: string; assigneeId: string | null; project: { id: string; name: string; teamId: string | null } },
  assignee: { id: string } | { email: string } | null,
  actor: Actor
) {
  const user = assignee
    ? await prisma.user.findFirst({
        where: { ...assignee, ...projectUsersScope(ticket.project) },
        select: { id: true, email: true },
      })
    : null;
  if (assignee && !user) throw new Error("Cette personne n'a pas accès au projet.");
  if ((user?.id ?? null) === ticket.assigneeId) return user;
  await prisma.ticket.update({ where: { id: ticket.id }, data: { assigneeId: user?.id ?? null } });
  await prisma.activity.create({
    data: {
      ticketId: ticket.id,
      kind: "ASSIGNED",
      message: user ? `Assigné à ${user.email} (par ${actor.label})` : `Assignation retirée (par ${actor.label})`,
    },
  });
  // Pas d'email quand on s'assigne soi-même
  if (user && user.id !== actor.userId) await notifyAssigned(ticket, ticket.project, user.email, actor.label);
  return user;
}
