// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { TeamRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireActor } from "@/lib/session";
import { teamAdminScope } from "@/lib/access";
import { acceptInvite, hashInviteToken, INVITE_TTL_MS, newInviteToken, type AcceptInput } from "@/lib/invites";
import { sendInvite } from "@/lib/mail";

const ROLES = ["ADMIN", "MEMBER"] as const;

async function requireTeamAdmin(teamId: string) {
  const actor = await requireActor();
  const team = await prisma.team.findFirst({ where: { id: teamId, ...teamAdminScope(actor) } });
  if (!team) throw new Error("Équipe introuvable");
  return team;
}

// Charge un membre uniquement si l'acteur administre son équipe.
async function requireMember(memberId: string) {
  const actor = await requireActor();
  const member = await prisma.teamMember.findFirst({ where: { id: memberId, team: teamAdminScope(actor) } });
  if (!member) throw new Error("Membre introuvable");
  return member;
}

// Une équipe garde toujours au moins un admin, sinon plus personne ne peut la gérer.
async function assertNotLastAdmin(member: { id: string; teamId: string; role: TeamRole }) {
  if (member.role !== "ADMIN") return;
  const others = await prisma.teamMember.count({ where: { teamId: member.teamId, role: "ADMIN", id: { not: member.id } } });
  if (others === 0) throw new Error("L'équipe doit garder au moins un admin.");
}

export async function createTeam(name: string) {
  const actor = await requireActor();
  const team = await prisma.team.create({
    data: {
      name: z.string().trim().min(1).max(100).parse(name),
      members: actor.userId ? { create: { userId: actor.userId, role: "ADMIN" } } : undefined,
    },
  });
  revalidatePath("/admin/teams");
  return team.id;
}

/** Crée l'invitation, l'envoie par email et renvoie le lien (affiché une seule fois). */
export async function inviteMember(teamId: string, input: { email: string; role: string }): Promise<{ link: string }> {
  const team = await requireTeamAdmin(teamId);
  const email = z.string().trim().toLowerCase().email().max(200).parse(input.email);
  const role = z.enum(ROLES).parse(input.role);
  const already = await prisma.teamMember.findFirst({ where: { teamId, user: { email } }, select: { id: true } });
  if (already) throw new Error("Cette personne est déjà membre de l'équipe.");

  const token = newInviteToken();
  await prisma.$transaction([
    prisma.invite.deleteMany({ where: { teamId, email } }), // une seule invitation active par email
    prisma.invite.create({
      data: { teamId, email, role, tokenHash: hashInviteToken(token), expiresAt: new Date(Date.now() + INVITE_TTL_MS) },
    }),
  ]);
  const link = `${process.env.AUTH_URL ?? "http://localhost:3000"}/invite/${token}`;
  await sendInvite(email, team.name, link);
  revalidatePath(`/admin/teams/${teamId}`);
  return { link };
}

export async function revokeInvite(inviteId: string) {
  const actor = await requireActor();
  const { count } = await prisma.invite.deleteMany({ where: { id: inviteId, team: teamAdminScope(actor) } });
  if (count === 0) throw new Error("Invitation introuvable");
  revalidatePath("/admin/teams");
}

export async function setMemberRole(memberId: string, role: string) {
  const member = await requireMember(memberId);
  const parsed = z.enum(ROLES).parse(role);
  if (parsed === member.role) return;
  if (parsed === "MEMBER") await assertNotLastAdmin(member);
  await prisma.teamMember.update({ where: { id: memberId }, data: { role: parsed } });
  revalidatePath(`/admin/teams/${member.teamId}`);
}

export async function removeMember(memberId: string) {
  const member = await requireMember(memberId);
  await assertNotLastAdmin(member);
  await prisma.$transaction([
    prisma.ticket.updateMany({
      where: { assigneeId: member.userId, project: { teamId: member.teamId } },
      data: { assigneeId: null },
    }),
    prisma.teamMember.delete({ where: { id: memberId } }), // retire aussi ses accès par projet
  ]);
  revalidatePath(`/admin/teams/${member.teamId}`);
}

export async function setProjectAccess(memberId: string, projectId: string, allowed: boolean) {
  const member = await requireMember(memberId);
  // Le projet doit appartenir à l'équipe du membre : pas d'accès croisé entre équipes.
  const project = await prisma.project.findFirst({ where: { id: projectId, teamId: member.teamId }, select: { id: true } });
  if (!project) throw new Error("Projet introuvable");
  await prisma.teamMember.update({
    where: { id: memberId },
    data: { projects: allowed ? { connect: { id: projectId } } : { disconnect: { id: projectId } } },
  });
  if (!allowed && member.role !== "ADMIN") {
    await prisma.ticket.updateMany({ where: { assigneeId: member.userId, projectId }, data: { assigneeId: null } });
  }
  revalidatePath(`/admin/teams/${member.teamId}`);
}

/** Action publique : le jeton d'invitation tient lieu d'authentification. */
export async function acceptInviteAction(token: string, input: AcceptInput) {
  return acceptInvite(token, input);
}
