// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireActor } from "@/lib/session";
import { teamAdminScope } from "@/lib/access";
import TeamManager from "@/components/TeamManager";

export const dynamic = "force-dynamic";

export default async function TeamDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor();
  const { id } = await params;
  // Page de gestion : réservée aux admins de l'équipe
  const team = await prisma.team.findFirst({
    where: { id, ...teamAdminScope(actor) },
    include: {
      projects: { orderBy: { name: "asc" }, select: { id: true, name: true } },
      invites: { where: { expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } },
      members: {
        orderBy: { createdAt: "asc" },
        include: { user: { select: { email: true, name: true } }, projects: { select: { id: true } } },
      },
    },
  });
  if (!team) notFound();

  return (
    <div>
      <Link href="/admin/teams" className="text-sm text-indigo-600 hover:underline">Retour aux équipes</Link>
      <h1 className="mt-3 text-2xl font-bold tracking-tight">{team.name}</h1>
      <div className="mt-6">
        <TeamManager
          teamId={team.id}
          projects={team.projects}
          members={team.members.map((m) => ({
            id: m.id,
            role: m.role,
            email: m.user.email,
            name: m.user.name,
            isSelf: m.userId === actor.userId,
            projectIds: m.projects.map((p) => p.id),
          }))}
          invites={team.invites.map((i) => ({ id: i.id, email: i.email, role: i.role, expiresAt: i.expiresAt.toISOString() }))}
        />
      </div>
    </div>
  );
}
