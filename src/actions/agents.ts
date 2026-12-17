// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

"use server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { generateMcpCredentials } from "@/lib/mcp-auth";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.email) throw new Error("Non authentifié");
  return session.user.email;
}

const agentSchema = z.object({ name: z.string().min(1).max(100) });

export async function createAgent(input: { name: string }): Promise<{ keyId: string; secret: string }> {
  await requireAdmin();
  const parsed = agentSchema.parse(input);
  const creds = generateMcpCredentials();
  await prisma.mcpAgent.create({
    data: { name: parsed.name, keyId: creds.keyId, secret: creds.secret },
  });
  revalidatePath("/admin/agents");
  return creds; // le secret n'est renvoyé qu'ici, une seule fois
}

export async function revokeAgent(agentId: string) {
  await requireAdmin();
  await prisma.mcpAgent.update({ where: { id: agentId }, data: { active: false } });
  revalidatePath("/admin/agents");
}

export async function reactivateAgent(agentId: string) {
  await requireAdmin();
  await prisma.mcpAgent.update({ where: { id: agentId }, data: { active: true } });
  revalidatePath("/admin/agents");
}

export async function regenerateAgentSecret(agentId: string): Promise<{ secret: string }> {
  await requireAdmin();
  const creds = generateMcpCredentials();
  await prisma.mcpAgent.update({ where: { id: agentId }, data: { secret: creds.secret } });
  revalidatePath("/admin/agents");
  return { secret: creds.secret };
}

export async function deleteAgent(agentId: string) {
  await requireAdmin();
  await prisma.mcpAgent.delete({ where: { id: agentId } });
  revalidatePath("/admin/agents");
}
