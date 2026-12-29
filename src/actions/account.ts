// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { newTotpSecret, totpSetup, verifyTotp } from "@/lib/totp";

// Ces actions restent accessibles à un compte dont l'A2F obligatoire n'est pas encore activée :
// c'est précisément ici qu'il l'active.
async function requireUser() {
  const user = await getSessionUser();
  if (!user) throw new Error("Non authentifié");
  return user;
}

/** Génère un secret en attente de confirmation et renvoie de quoi configurer l'application. */
export async function startTotpEnrollment(): Promise<{ secret: string; uri: string; qr: string }> {
  const user = await requireUser();
  if (user.totpEnabled) throw new Error("A2F déjà activée");
  const secret = newTotpSecret();
  await prisma.user.update({ where: { id: user.id }, data: { totpSecret: secret } });
  return totpSetup(secret, user.email);
}

export async function confirmTotp(code: string): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (user.totpEnabled || !user.totpSecret || !verifyTotp(user.totpSecret, code, 1)) return { ok: false };
  await prisma.user.update({ where: { id: user.id }, data: { totpEnabled: true } });
  revalidatePath("/admin/account");
  return { ok: true };
}

/** Désactiver exige un code valide : une session volée ne suffit pas à retirer le second facteur. */
export async function disableTotp(code: string): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (!user.totpEnabled || !user.totpSecret || !verifyTotp(user.totpSecret, code, 1)) return { ok: false };
  await prisma.user.update({ where: { id: user.id }, data: { totpEnabled: false, totpSecret: null } });
  revalidatePath("/admin/account");
  return { ok: true };
}
