// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import Link from "next/link";
import { prisma } from "@/lib/db";
import type { Prisma, TicketStatus, TicketType, Priority } from "@prisma/client";
import TicketFilters from "@/components/TicketFilters";
import { StatusBadge, TypeBadge, PriorityBadge } from "@/components/Badges";
import { timeAgo } from "@/lib/utils";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default async function AdminDashboard({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const status = typeof sp.status === "string" && sp.status ? (sp.status as TicketStatus) : undefined;
  const type = typeof sp.type === "string" && sp.type ? (sp.type as TicketType) : undefined;
  const priority = typeof sp.priority === "string" && sp.priority ? (sp.priority as Priority) : undefined;
  const projectId = typeof sp.project === "string" && sp.project ? sp.project : undefined;

  const where: Prisma.TicketWhereInput = {
    ...(status ? { status } : {}),
    ...(type ? { type } : {}),
    ...(priority ? { priority } : {}),
    ...(projectId ? { projectId } : {}),
    ...(q
      ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }] }
      : {}),
  };

  const [tickets, projects] = await Promise.all([
    prisma.ticket.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: { project: true, _count: { select: { attachments: true, comments: true } } },
      take: 100,
    }),
    prisma.project.findMany({ orderBy: { name: "asc" } }),
  ]);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Tickets</h1>
        <span className="text-sm text-slate-500">{tickets.length} résultat(s)</span>
      </div>

      <TicketFilters projects={projects} current={{ q, status, type, priority, projectId }} />

      <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Ticket</th>
              <th className="px-4 py-3">Projet</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Statut</th>
              <th className="px-4 py-3">Priorité</th>
              <th className="px-4 py-3">Signalé par</th>
              <th className="px-4 py-3 text-right">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tickets.map((t) => (
              <tr key={t.id} className="hover:bg-slate-50">
                <td className="max-w-xs px-4 py-3">
                  <Link href={`/admin/tickets/${t.id}`} className="font-medium text-indigo-700 hover:underline">
                    {t.title}
                  </Link>
                  <div className="mt-0.5 text-xs text-slate-400">
                    #{t.id.slice(0, 8)}
                    {t._count.attachments > 0 && ` · ${t._count.attachments} capture(s)`}
                    {t._count.comments > 0 && ` · ${t._count.comments} commentaire(s)`}
                  </div>
                </td>
                <td className="px-4 py-3 text-slate-600">{t.project.name}</td>
                <td className="px-4 py-3"><TypeBadge type={t.type} /></td>
                <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                <td className="px-4 py-3"><PriorityBadge priority={t.priority} /></td>
                <td className="px-4 py-3 text-slate-600">
                  {t.reporterName ?? t.reporterEmail ?? <span className="text-slate-400">—</span>}
                </td>
                <td className="px-4 py-3 text-right text-slate-500">{timeAgo(t.createdAt)}</td>
              </tr>
            ))}
            {tickets.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                  Aucun ticket ne correspond aux filtres.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
