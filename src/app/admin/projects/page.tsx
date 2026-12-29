// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireActor } from "@/lib/session";
import { projectScope, teamAdminScope } from "@/lib/access";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const actor = await requireActor();
  const [projects, adminTeams] = await Promise.all([
    prisma.project.findMany({
      where: projectScope(actor),
      orderBy: { createdAt: "desc" },
      include: { team: { select: { name: true } }, _count: { select: { tickets: true } } },
    }),
    prisma.team.count({ where: teamAdminScope(actor) }),
  ]);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Projets</h1>
        {adminTeams > 0 && (
          <Link
            href="/admin/projects/new"
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            + Nouveau projet
          </Link>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <Link
            key={p.id}
            href={`/admin/projects/${p.id}`}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow"
          >
            <div className="font-semibold text-slate-800">{p.name}</div>
            {p.description && <p className="mt-1 text-sm text-slate-500">{p.description}</p>}
            <div className="mt-3 flex items-center gap-3 text-xs text-slate-400">
              <span>{p.team?.name ?? "Sans équipe"}</span>
              <span>·</span>
              <span>{p._count.tickets} ticket(s)</span>
              <span>·</span>
              <span>{p.allowedOrigins.length > 0 ? `${p.allowedOrigins.length} origine(s) autorisée(s)` : "toutes origines"}</span>
            </div>
          </Link>
        ))}
        {projects.length === 0 && (
          <p className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-400">
            Aucun projet accessible. Un admin d'équipe peut en créer un ou vous donner accès à un projet existant.
          </p>
        )}
      </div>
    </div>
  );
}
