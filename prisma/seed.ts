// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// Migration vers les équipes, exécutée une seule fois (tant qu'aucune équipe n'existe) :
// les comptes existants deviennent admins d'une équipe par défaut qui reçoit tous les projets,
// si bien que personne ne perd l'accès qu'il avait avant.
async function backfillDefaultTeam() {
  if ((await prisma.team.count()) > 0) return;
  const users = await prisma.user.findMany({ select: { id: true } });
  if (users.length === 0) return;
  const team = await prisma.team.create({
    data: { name: "Équipe principale", members: { create: users.map((u) => ({ userId: u.id, role: "ADMIN" as const })) } },
  });
  const { count } = await prisma.project.updateMany({ where: { teamId: null }, data: { teamId: team.id } });
  // Avec un seul compte, ses agents existants lui reviennent (mêmes accès qu'avant, et il peut les gérer).
  // Sinon ils restent globaux, gérés par le super-admin (clé d'accès).
  if (users.length === 1) await prisma.mcpAgent.updateMany({ where: { ownerId: null }, data: { ownerId: users[0].id } });
  console.log(`Équipe par défaut créée : ${users.length} admin(s), ${count} projet(s) rattaché(s).`);
}

async function main() {
  await ensureAdminUser();
  await backfillDefaultTeam();
}

async function ensureAdminUser() {
  const email = process.env.ADMIN_EMAIL ?? "admin@tessera.local";
  const password = process.env.ADMIN_PASSWORD ?? "admin123";

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`L'utilisateur ${email} existe déjà.`);
    return;
  }

  const hash = await bcrypt.hash(password, 12);
  await prisma.user.create({
    data: { email, name: "Admin", password: hash },
  });
  console.log(`Utilisateur admin créé : ${email}`);
  if (password === "admin123") {
    console.warn("⚠️  Mot de passe par défaut 'admin123' — changez ADMIN_PASSWORD dans le .env !");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
