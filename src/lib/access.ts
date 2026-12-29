// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

// Point unique d'autorisation : qui agit (Actor) et ce qu'il peut voir (portées Prisma).
// Toute page, action serveur, route et outil MCP filtre ses requêtes avec ces portées.
// Sans dépendance à la session : voir session.ts pour résoudre l'acteur connecté.
import type { Prisma } from "@prisma/client";

export const ACCESS_KEY_ADMIN_ID = "access-key-admin";

export type Actor = {
  userId: string | null; // null pour le super-admin (clé d'accès) et les agents globaux
  label: string; // affiché dans l'activité et les commentaires
  superAdmin: boolean; // voit et gère tout
};

export const SUPER_ADMIN: Actor = { userId: null, label: "Admin", superAdmin: true };

/** L'A2F est obligatoire pour tous dès que l'admin définit ADMIN_TOTP_SECRET. */
export function totpMandatory() {
  return Boolean(process.env.ADMIN_TOTP_SECRET);
}

/** Un agent MCP hérite exactement des accès de son propriétaire ; sans propriétaire, il est global. */
export function agentActor(agent: { name: string; owner: { id: string } | null }): Actor {
  const label = `agent ${agent.name}`;
  return agent.owner ? { userId: agent.owner.id, label, superAdmin: false } : { ...SUPER_ADMIN, label };
}

const NOBODY = "-"; // aucun id ne vaut "-" : la portée ne matche rien

/** Équipes dont l'acteur est administrateur. */
export function teamAdminScope(a: Actor): Prisma.TeamWhereInput {
  if (a.superAdmin) return {};
  return { members: { some: { userId: a.userId ?? NOBODY, role: "ADMIN" } } };
}

/** Équipes dont l'acteur est membre. */
export function teamScope(a: Actor): Prisma.TeamWhereInput {
  if (a.superAdmin) return {};
  return { members: { some: { userId: a.userId ?? NOBODY } } };
}

/** Projets que l'acteur peut administrer (admin de l'équipe). */
export function projectAdminScope(a: Actor): Prisma.ProjectWhereInput {
  if (a.superAdmin) return {};
  return { team: teamAdminScope(a) };
}

/** Projets visibles : ceux de ses équipes en tant qu'admin, plus ceux où il a été ajouté. */
export function projectScope(a: Actor): Prisma.ProjectWhereInput {
  if (a.superAdmin) return {};
  return { OR: [projectAdminScope(a), { accessMembers: { some: { userId: a.userId ?? NOBODY } } }] };
}

export function ticketScope(a: Actor): Prisma.TicketWhereInput {
  if (a.superAdmin) return {};
  return { project: projectScope(a) };
}

export function agentScope(a: Actor): Prisma.McpAgentWhereInput {
  if (a.superAdmin) return {};
  return { ownerId: a.userId ?? NOBODY };
}

/** Utilisateurs ayant accès à un projet : à eux seuls on peut assigner ses tickets. */
export function projectUsersScope(project: { id: string; teamId: string | null }): Prisma.UserWhereInput {
  return {
    memberships: {
      some: {
        teamId: project.teamId ?? NOBODY,
        OR: [{ role: "ADMIN" }, { projects: { some: { id: project.id } } }],
      },
    },
  };
}
