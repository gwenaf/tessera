// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

"use server";

import { prisma } from "@/lib/db";
import { requireActor } from "@/lib/session";
import { agentScope } from "@/lib/access";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { generateMcpCredentials } from "@/lib/mcp-auth";
import { hashClientSecret, newClientId, newClientSecret } from "@/lib/oauth";

// Chacun ne gère que ses propres agents (le super-admin les gère tous).
async function requireOwnAgent(agentId: string) {
  const actor = await requireActor();
  const agent = await prisma.mcpAgent.findFirst({ where: { id: agentId, ...agentScope(actor) } });
  if (!agent) throw new Error("Agent introuvable");
  return agent;
}

const agentSchema = z.object({ name: z.string().min(1).max(100) });

export async function createAgent(input: {
  name: string;
}): Promise<{ keyId: string; secret: string; clientId: string; clientSecret: string }> {
  const actor = await requireActor();
  const parsed = agentSchema.parse(input);
  const creds = generateMcpCredentials();
  const clientId = newClientId();
  const clientSecret = newClientSecret();
  await prisma.mcpAgent.create({
    data: {
      name: parsed.name,
      ownerId: actor.userId, // l'agent hérite des accès de son créateur
      keyId: creds.keyId,
      secret: creds.secret,
      clientId,
      clientSecretHash: hashClientSecret(clientSecret),
    },
  });
  revalidatePath("/admin/agents");
  return { ...creds, clientId, clientSecret }; // secrets renvoyés une seule fois
}

// Active OAuth pour un agent créé avant cette feature : génère clientId + clientSecret (renvoyés une fois)
export async function enableOAuth(agentId: string): Promise<{ clientId: string; clientSecret: string }> {
  const agent = await requireOwnAgent(agentId);
  if (agent.clientId && agent.clientSecretHash) {
    return { clientId: agent.clientId, clientSecret: "" }; // déjà actif, secret non stocké en clair
  }
  const clientId = newClientId();
  const clientSecret = newClientSecret();
  await prisma.mcpAgent.update({
    where: { id: agentId },
    data: { clientId, clientSecretHash: hashClientSecret(clientSecret) },
  });
  revalidatePath("/admin/agents");
  return { clientId, clientSecret };
}

export async function updateRedirectUris(agentId: string, csv: string) {
  await requireOwnAgent(agentId);
  const redirectUris = csv
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean)
    .slice(0, 20);
  await prisma.mcpAgent.update({ where: { id: agentId }, data: { redirectUris } });
  revalidatePath("/admin/agents");
}

export async function regenerateClientSecret(agentId: string): Promise<{ clientSecret: string }> {
  await requireOwnAgent(agentId);
  const clientSecret = newClientSecret();
  await prisma.mcpAgent.update({
    where: { id: agentId },
    data: { clientSecretHash: hashClientSecret(clientSecret) },
  });
  revalidatePath("/admin/agents");
  return { clientSecret };
}

export async function revokeAgent(agentId: string) {
  await requireOwnAgent(agentId);
  await prisma.mcpAgent.update({ where: { id: agentId }, data: { active: false } });
  revalidatePath("/admin/agents");
}

export async function reactivateAgent(agentId: string) {
  await requireOwnAgent(agentId);
  await prisma.mcpAgent.update({ where: { id: agentId }, data: { active: true } });
  revalidatePath("/admin/agents");
}

export async function regenerateAgentSecret(agentId: string): Promise<{ secret: string }> {
  await requireOwnAgent(agentId);
  const creds = generateMcpCredentials();
  await prisma.mcpAgent.update({ where: { id: agentId }, data: { secret: creds.secret } });
  revalidatePath("/admin/agents");
  return { secret: creds.secret };
}

export async function deleteAgent(agentId: string) {
  await requireOwnAgent(agentId);
  await prisma.mcpAgent.delete({ where: { id: agentId } });
  revalidatePath("/admin/agents");
}
