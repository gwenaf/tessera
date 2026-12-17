// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { randomBytes } from "crypto";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.email) throw new Error("Non authentifié");
  return session.user.email;
}

function newEmbedKey() {
  return randomBytes(24).toString("hex");
}

const projectSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  allowedOrigins: z.string().max(2000).optional(),
});

function parseOrigins(csv?: string): string[] {
  return (csv ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean)
    .slice(0, 50);
}

export async function createProject(input: { name: string; description?: string; allowedOrigins?: string }) {
  await requireAdmin();
  const parsed = projectSchema.parse(input);
  const project = await prisma.project.create({
    data: {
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
  await requireAdmin();
  await prisma.project.update({ where: { id: projectId }, data: { embedKey: newEmbedKey() } });
  revalidatePath(`/admin/projects/${projectId}`);
  revalidatePath("/admin/projects");
}

export async function updateAllowedOrigins(projectId: string, csv: string) {
  await requireAdmin();
  await prisma.project.update({ where: { id: projectId }, data: { allowedOrigins: parseOrigins(csv) } });
  revalidatePath(`/admin/projects/${projectId}`);
}

export async function deleteProject(projectId: string) {
  await requireAdmin();
  await prisma.project.delete({ where: { id: projectId } });
  revalidatePath("/admin/projects");
}

const ALL_TYPES = ["BUG", "FEATURE", "QUESTION", "OTHER"] as const;

export async function updateProjectConfig(
  projectId: string,
  input: { allowScreenshots: boolean; allowedTypes: string[] }
) {
  await requireAdmin();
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
