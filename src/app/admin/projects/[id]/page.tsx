// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActor } from "@/lib/session";
import { projectAdminScope, projectScope } from "@/lib/access";
import { prisma } from "@/lib/db";
import CopyButton from "@/components/CopyButton";
import ProjectSettings from "@/components/ProjectSettings";

export const dynamic = "force-dynamic";

export default async function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor();
  const { id } = await params;
  const project = await prisma.project.findFirst({
    where: { id, ...projectScope(actor) },
    include: { tickets: { orderBy: { createdAt: "desc" }, take: 10, select: { id: true, title: true, status: true, createdAt: true } } },
  });
  if (!project) notFound();
  // Réglages (clé, origines, suppression) réservés aux admins de l'équipe
  const canAdmin = (await prisma.project.count({ where: { id, ...projectAdminScope(actor) } })) > 0;

  const origin = process.env.AUTH_URL ?? "https://tessera.ton-domaine.fr";
  const actions = ["typeSelector", "mask"];
  if (project.allowScreenshots) actions.unshift("capture");
  const snippet = `<script src="${origin}/widget.js"
        data-project-key="${project.embedKey}"
        data-button-label="Signaler un bug"
        data-actions="${actions.join(",")}"
        data-allowed-types="${project.allowedTypes.join(",")}"
        defer></script>`;

  return (
    <div>
      <Link href="/admin/projects" className="text-sm text-indigo-600 hover:underline">Retour aux projets</Link>
      <h1 className="mt-3 text-2xl font-bold tracking-tight">{project.name}</h1>
      {project.description && <p className="mt-1 text-slate-500">{project.description}</p>}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700">Intégration du widget</h2>
            <CopyButton text={snippet} label="Copier le snippet" />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            À intégrer dans le <code>&lt;head&gt;</code> ou avant <code>&lt;/body&gt;</code> de l'application de votre client.
          </p>
          <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs leading-relaxed text-slate-100">{snippet}</pre>
          <div className="mt-4">
            <div className="text-xs font-medium text-slate-500">Clé publique du projet</div>
            <code className="mt-1 block break-all rounded-lg bg-slate-100 px-2 py-1.5 text-xs text-slate-700">{project.embedKey}</code>
          </div>
          <p className="mt-3 text-xs text-slate-400">
            Pour masquer des champs sensibles dans la capture d'écran, ajoutez l'attribut{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5">data-tessera-mask</code> aux éléments concernés dans le HTML du client.
          </p>
        </section>

        {canAdmin && <ProjectSettings project={project} />}
      </div>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Derniers tickets</h2>
        {project.tickets.length === 0 ? (
          <p className="text-sm text-slate-400">Aucun ticket pour ce projet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {project.tickets.map((t) => (
              <li key={t.id} className="flex items-center justify-between py-2">
                <Link href={`/admin/tickets/${t.id}`} className="font-medium text-indigo-700 hover:underline">
                  {t.title}
                </Link>
                <span className="text-xs text-slate-400">{t.status} · {new Date(t.createdAt).toLocaleDateString("fr-FR")}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
