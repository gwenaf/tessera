// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Project } from "@prisma/client";
import { regenerateEmbedKey, updateAllowedOrigins, deleteProject, updateProjectConfig } from "@/actions/projects";

const ALL_TYPES = [
  { value: "BUG", label: "Bug" },
  { value: "FEATURE", label: "Feature" },
  { value: "QUESTION", label: "Question" },
  { value: "OTHER", label: "Autre" },
] as const;

export default function ProjectSettings({ project }: { project: Project }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [origins, setOrigins] = useState(project.allowedOrigins.join(", "));
  const [allowScreenshots, setAllowScreenshots] = useState(project.allowScreenshots);
  const [allowedTypes, setAllowedTypes] = useState<string[]>(project.allowedTypes);
  const [confirmDelete, setConfirmDelete] = useState(false);

  function toggleType(t: string) {
    setAllowedTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  }

  function run(action: () => Promise<void>) {
    startTransition(async () => {
      await action();
      router.refresh();
    });
  }

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-slate-700">Paramètres</h2>
      <div>
        <label className="block text-xs font-medium text-slate-500">Origines autorisées (CSV)</label>
        <div className="mt-1 flex gap-2">
          <input
            className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
            value={origins}
            placeholder="https://app.client.fr, https://client.fr"
            onChange={(e) => setOrigins(e.target.value)}
          />
          <button
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
            disabled={pending}
            onClick={() => run(() => updateAllowedOrigins(project.id, origins))}
          >
            Enregistrer
          </button>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Schéma et casse sont normalisés, un hôte seul suffit (`app.client.fr`). Vide = toutes origines.
        </p>
      </div>
      <div className="border-t border-slate-100 pt-4">
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={allowScreenshots}
            onChange={(e) => setAllowScreenshots(e.target.checked)}
          />
          Autoriser les captures d'écran (imposé aussi par l'API)
        </label>
        <div className="mt-3">
          <div className="mb-1 text-xs font-medium text-slate-500">Types de tickets autorisés (imposés par l'API)</div>
          <div className="flex flex-wrap gap-3">
            {ALL_TYPES.map((t) => (
              <label key={t.value} className="flex items-center gap-1.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={allowedTypes.includes(t.value)}
                  onChange={() => toggleType(t.value)}
                />
                {t.label}
              </label>
            ))}
          </div>
        </div>
        <button
          className="mt-3 rounded-lg bg-slate-800 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
          disabled={pending || allowedTypes.length === 0}
          onClick={() => run(() => updateProjectConfig(project.id, { allowScreenshots, allowedTypes }))}
        >
          Enregistrer la configuration
        </button>
      </div>
      <div className="border-t border-slate-100 pt-4">
        <button
          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-semibold text-amber-700 hover:bg-amber-100 disabled:opacity-50"
          disabled={pending}
          onClick={() => run(() => regenerateEmbedKey(project.id))}
        >
          Régénérer la clé d'intégration
        </button>
        <p className="mt-1 text-xs text-slate-400">L'ancien snippet cessera immédiatement de fonctionner.</p>
      </div>
      <div className="border-t border-slate-100 pt-4">
        {confirmDelete ? (
          <div className="flex items-center gap-2">
            <span className="text-sm text-red-600">Supprimer ce projet et tous ses tickets ?</span>
            <button
              className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700"
              onClick={() => run(async () => { await deleteProject(project.id); router.push("/admin/projects"); })}
            >
              Confirmer
            </button>
            <button className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-600" onClick={() => setConfirmDelete(false)}>
              Annuler
            </button>
          </div>
        ) : (
          <button
            className="rounded-lg border border-red-300 px-3 py-1.5 text-sm font-semibold text-red-600 hover:bg-red-50"
            onClick={() => setConfirmDelete(true)}
          >
            Supprimer le projet
          </button>
        )}
      </div>
    </section>
  );
}
