// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { StatusBadge, TypeBadge, PriorityBadge } from "@/components/Badges";
import TicketActions from "@/components/TicketActions";
import CommentForm from "@/components/CommentForm";
import { formatDate, timeAgo } from "@/lib/utils";
import { requireActor } from "@/lib/session";
import { projectUsersScope, ticketScope } from "@/lib/access";

export const dynamic = "force-dynamic";

export default async function TicketDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor();
  const { id } = await params;
  const ticket = await prisma.ticket.findFirst({
    where: { id, ...ticketScope(actor) },
    include: {
      project: true,
      attachments: { orderBy: { createdAt: "asc" } },
      comments: { orderBy: { createdAt: "asc" } },
      activities: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!ticket) notFound();
  const assignees = await prisma.user.findMany({
    where: projectUsersScope(ticket.project),
    orderBy: { email: "asc" },
    select: { id: true, email: true, name: true },
  });

  return (
    <div>
      <Link href="/admin" className="text-sm text-indigo-600 hover:underline">
        Retour aux tickets
      </Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <TypeBadge type={ticket.type} />
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
            {ticket.tags.map((tag) => (
              <span key={tag} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
                #{tag}
              </span>
            ))}
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">{ticket.title}</h1>
          <p className="mt-1 text-sm text-slate-500">
            #{ticket.id.slice(0, 8)} · Projet{" "}
            <Link href={`/admin/projects/${ticket.project.id}`} className="font-medium text-indigo-600 hover:underline">
              {ticket.project.name}
            </Link>{" "}
            · ouvert {timeAgo(ticket.createdAt)} ({formatDate(ticket.createdAt)})
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Description</h2>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{ticket.description}</p>
          </section>

          {ticket.attachments.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-sm font-semibold text-slate-700">
                Captures d'écran ({ticket.attachments.length})
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {ticket.attachments.map((a) => (
                  <a key={a.id} href={`/api/admin/attachments/${a.id}`} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-slate-200">
                    {a.mime.startsWith("image/") ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/api/admin/attachments/${a.id}`} alt={a.filename} className="max-h-80 w-full object-contain bg-slate-100" />
                    ) : (
                      <div className="p-4 text-sm text-slate-600">{a.filename}</div>
                    )}
                    <div className="border-t border-slate-100 px-3 py-1.5 text-xs text-slate-400">{a.filename}</div>
                  </a>
                ))}
              </div>
            </section>
          )}

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Contexte technique</h2>
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-slate-400">URL</dt>
                <dd className="break-all text-slate-700">
                  {ticket.url ? (
                    <a href={ticket.url} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">{ticket.url}</a>
                  ) : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-400">Signalé par</dt>
                <dd className="text-slate-700">
                  {ticket.reporterName ?? "—"} {ticket.reporterEmail ? `(${ticket.reporterEmail})` : ""}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-400">Navigateur</dt>
                <dd className="break-all text-slate-700">{ticket.userAgent ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-400">Viewport</dt>
                <dd className="text-slate-700">{ticket.viewport ?? "—"}</dd>
              </div>
            </dl>
            {ticket.consoleLogs && (
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-medium text-slate-600">Logs console</summary>
                <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">{ticket.consoleLogs}</pre>
              </details>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Commentaires ({ticket.comments.length})</h2>
            {ticket.comments.length === 0 ? (
              <p className="text-sm text-slate-400">Aucun commentaire pour le moment.</p>
            ) : (
              <ul className="space-y-3">
                {ticket.comments.map((c) => (
                  <li key={c.id} className={`rounded-lg border p-3 ${c.isInternal ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-slate-50"}`}>
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className="font-medium text-slate-600">{c.author}</span>
                      {c.isInternal && <span className="rounded bg-amber-200 px-1.5 py-0.5 font-semibold text-amber-800">interne</span>}
                      <span>· {timeAgo(c.createdAt)}</span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{c.body}</p>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4">
              <CommentForm ticketId={ticket.id} />
            </div>
          </section>
        </div>

        <div className="space-y-6">
          <TicketActions
            ticketId={ticket.id}
            status={ticket.status}
            type={ticket.type}
            priority={ticket.priority}
            tags={ticket.tags}
            assigneeId={ticket.assigneeId}
            assignees={assignees}
          />
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Activité</h2>
            <ul className="space-y-2">
              {ticket.activities.map((a) => (
                <li key={a.id} className="text-xs text-slate-500">
                  <span className="text-slate-700">{a.message}</span>
                  <span className="block text-slate-400">{timeAgo(a.createdAt)}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
