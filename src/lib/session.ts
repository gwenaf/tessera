// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

// Résout l'acteur connecté à partir de la session NextAuth.
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { prisma } from "./db";
import { ACCESS_KEY_ADMIN_ID, SUPER_ADMIN, totpMandatory, type Actor } from "./access";

async function resolve(): Promise<{ actor: Actor | null; mustEnroll: boolean }> {
  const session = await auth();
  const id = (session?.user as { id?: string } | undefined)?.id;
  if (!id) return { actor: null, mustEnroll: false };
  if (id === ACCESS_KEY_ADMIN_ID) return { actor: SUPER_ADMIN, mustEnroll: false };
  // Relu en base à chaque requête : un compte supprimé perd l'accès malgré un JWT encore valide.
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, email: true, totpEnabled: true } });
  if (!user) return { actor: null, mustEnroll: false };
  if (totpMandatory() && !user.totpEnabled) return { actor: null, mustEnroll: true };
  return { actor: { userId: user.id, label: user.email, superAdmin: false }, mustEnroll: false };
}

/** Routes API : null si non authentifié ou si l'A2F obligatoire n'est pas encore activée. */
export async function getActor(): Promise<Actor | null> {
  return (await resolve()).actor;
}

/** Pages et actions serveur : redirige vers la connexion ou l'activation de l'A2F. */
export async function requireActor(): Promise<Actor> {
  const { actor, mustEnroll } = await resolve();
  if (!actor) redirect(mustEnroll ? "/admin/account" : "/login");
  return actor;
}

/** Compte connecté, même si son A2F obligatoire reste à activer (page Compte). Null pour la clé d'accès. */
export async function getSessionUser() {
  const session = await auth();
  const id = (session?.user as { id?: string } | undefined)?.id;
  if (!id || id === ACCESS_KEY_ADMIN_ID) return null;
  return prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true, totpSecret: true, totpEnabled: true },
  });
}
