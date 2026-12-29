// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

"use server";

import { prisma } from "@/lib/db";
import { requireActor } from "@/lib/session";
import { projectAdminScope, teamAdminScope } from "@/lib/access";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { randomBytes } from "crypto";
import { parseOrigins } from "@/lib/origin";

function newEmbedKey() {
  return randomBytes(24).toString("hex");
}

// Les réglages d'un projet sont réservés aux admins de son équipe.
async function requireProjectAdmin(projectId: string) {
  const actor = await requireActor();
  const project = await prisma.project.findFirst({
    where: { id: projectId, ...projectAdminScope(actor) },
    select: { id: true },
  });
  if (!project) throw new Error("Projet introuvable");
}

const projectSchema = z.object({
  teamId: z.string().min(1),
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  allowedOrigins: z.string().max(2000).optional(),
});

export async function createProject(input: { teamId: string; name: string; description?: string; allowedOrigins?: string }) {
  const actor = await requireActor();
  const parsed = projectSchema.parse(input);
  const team = await prisma.team.findFirst({ where: { id: parsed.teamId, ...teamAdminScope(actor) }, select: { id: true } });
  if (!team) throw new Error("Équipe introuvable");
  const project = await prisma.project.create({
    data: {
      teamId: team.id,
      name: parsed.name,
      description: parsed.description || null,
      allowedOrigins: parseOrigins(parsed.allowedOrigins),
      embedKey: newEmbedKey(),
    },
  });
  revalidatePath("/admin/projects");
  return project.id;
}

export async function regenerateEmbedKey(projectId: string) {
  await requireProjectAdmin(projectId);
  await prisma.project.update({ where: { id: projectId }, data: { embedKey: newEmbedKey() } });
  revalidatePath(`/admin/projects/${projectId}`);
  revalidatePath("/admin/projects");
}

export async function updateAllowedOrigins(projectId: string, csv: string) {
  await requireProjectAdmin(projectId);
  await prisma.project.update({ where: { id: projectId }, data: { allowedOrigins: parseOrigins(csv) } });
  revalidatePath(`/admin/projects/${projectId}`);
}

export async function deleteProject(projectId: string) {
  await requireProjectAdmin(projectId);
  await prisma.project.delete({ where: { id: projectId } });
  revalidatePath("/admin/projects");
}

const ALL_TYPES = ["BUG", "FEATURE", "QUESTION", "OTHER"] as const;

export async function updateProjectConfig(
  projectId: string,
  input: { allowScreenshots: boolean; allowedTypes: string[] }
) {
  await requireProjectAdmin(projectId);
  const allowedTypes = input.allowedTypes.filter((t): t is (typeof ALL_TYPES)[number] =>
    (ALL_TYPES as readonly string[]).includes(t)
  );
  if (allowedTypes.length === 0) throw new Error("Au moins un type de ticket doit être autorisé.");
  await prisma.project.update({
    where: { id: projectId },
    data: { allowScreenshots: input.allowScreenshots, allowedTypes },
  });
  revalidatePath(`/admin/projects/${projectId}`);
  revalidatePath("/admin/projects");
}
