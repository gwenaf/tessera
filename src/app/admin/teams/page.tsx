// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireActor } from "@/lib/session";
import { teamScope } from "@/lib/access";
import CreateTeamForm from "@/components/CreateTeamForm";

export const dynamic = "force-dynamic";

export default async function TeamsPage() {
  const actor = await requireActor();
  const teams = await prisma.team.findMany({
    where: teamScope(actor),
    orderBy: { name: "asc" },
    include: {
      _count: { select: { members: true, projects: true } },
      members: { where: { userId: actor.userId ?? "-" }, select: { role: true } },
    },
  });

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">Équipes</h1>
      <p className="mt-1 max-w-2xl text-sm text-slate-500">
        Chaque projet appartient à une équipe. Les admins d'une équipe voient tous ses projets ; les membres ne voient
        que ceux auxquels ils ont été ajoutés.
      </p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {teams.map((t) => {
          const isAdmin = actor.superAdmin || t.members[0]?.role === "ADMIN";
          const body = (
            <>
              <div className="font-semibold text-slate-800">{t.name}</div>
              <div className="mt-2 text-xs text-slate-400">
                {t._count.members} membre(s) · {t._count.projects} projet(s) · {isAdmin ? "admin" : "membre"}
              </div>
            </>
          );
          return isAdmin ? (
            <Link
              key={t.id}
              href={`/admin/teams/${t.id}`}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow"
            >
              {body}
            </Link>
          ) : (
            <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">{body}</div>
          );
        })}
        {teams.length === 0 && (
          <p className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-400">
            Aucune équipe. Créez-en une pour y ranger vos projets et inviter des collaborateurs.
          </p>
        )}
      </div>
      <div className="mt-6 max-w-md">
        <CreateTeamForm />
      </div>
    </div>
  );
}
