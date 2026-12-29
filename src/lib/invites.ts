// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

// Invitations par lien à usage unique. Seul le hash du jeton est stocké.
import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "./db";
import { totpMandatory } from "./access";
import { verifyTotp } from "./totp";

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const newInviteToken = () => randomBytes(32).toString("hex");
export const hashInviteToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Invitation valide pour ce jeton, avec l'équipe et l'éventuel compte déjà existant pour cet email. */
export async function findInvite(token: string) {
  const invite = await prisma.invite.findUnique({
    where: { tokenHash: hashInviteToken(token) },
    include: { team: { select: { id: true, name: true } } },
  });
  if (!invite || invite.expiresAt < new Date()) return null;
  const user = await prisma.user.findUnique({ where: { email: invite.email }, select: { id: true } });
  return { invite, existingUserId: user?.id ?? null };
}

const newAccountSchema = z.object({
  name: z.string().trim().min(1).max(100),
  password: z.string().min(10).max(200),
  totpSecret: z.string().regex(/^[A-Z2-7]{32}$/).optional(),
  totpCode: z.string().max(10).optional(),
});

export type AcceptInput = { name?: string; password?: string; totpSecret?: string; totpCode?: string };

/**
 * Accepte une invitation : rattache le compte existant à l'équipe, ou crée le compte.
 * Si l'A2F est obligatoire, un nouveau compte doit confirmer son secret TOTP dès la création.
 */
export async function acceptInvite(token: string, input: AcceptInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const found = await findInvite(token);
  if (!found) return { ok: false, error: "Invitation invalide ou expirée." };
  const { invite, existingUserId } = found;

  let userData: { name: string; password: string; totpSecret?: string; totpEnabled?: boolean } | null = null;
  if (!existingUserId) {
    const parsed = newAccountSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Nom requis et mot de passe d'au moins 10 caractères." };
    userData = { name: parsed.data.name, password: await bcrypt.hash(parsed.data.password, 12) };
    if (totpMandatory()) {
      const { totpSecret, totpCode } = parsed.data;
      if (!totpSecret || !totpCode || !verifyTotp(totpSecret, totpCode, 1)) {
        return { ok: false, error: "Code A2F invalide." };
      }
      userData.totpSecret = totpSecret;
      userData.totpEnabled = true;
    }
  }

  try {
  await prisma.$transaction(async (tx) => {
    // Supprimer d'abord : deux acceptations concurrentes du même lien ne passent pas toutes les deux.
    await tx.invite.delete({ where: { id: invite.id } });
    const userId = existingUserId ?? (await tx.user.create({ data: { email: invite.email, ...userData! } })).id;
    await tx.teamMember.upsert({
      where: { teamId_userId: { teamId: invite.teamId, userId } },
      create: { teamId: invite.teamId, userId, role: invite.role },
      update: {},
    });
  });
  } catch {
    return { ok: false, error: "Invitation invalide ou expirée." }; // lien déjà utilisé entre-temps
  }
  return { ok: true };
}
