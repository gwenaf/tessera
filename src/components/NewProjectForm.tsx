// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createProject } from "@/actions/projects";

export default function NewProjectForm({ teams }: { teams: { id: string; name: string }[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    startTransition(async () => {
      try {
        const id = await createProject({
          teamId: String(form.get("teamId") ?? ""),
          name: String(form.get("name") ?? ""),
          description: String(form.get("description") ?? "") || undefined,
          allowedOrigins: String(form.get("allowedOrigins") ?? "") || undefined,
        });
        router.push(`/admin/projects/${id}`);
      } catch {
        setError("Impossible de créer le projet.");
      }
    });
  }

  const inputClass =
    "mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500";

  return (
    <div className="max-w-lg">
      <h1 className="text-2xl font-bold tracking-tight">Nouveau projet</h1>
      <form onSubmit={onSubmit} className="mt-6 space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <label htmlFor="project-team" className="block text-sm font-medium text-slate-700">Équipe</label>
          <select id="project-team" name="teamId" required className={inputClass}>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">Nom du projet / client</label>
          <input name="name" required className={inputClass} placeholder="Ex: Site e-commerce Client X" />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">Description (optionnel)</label>
          <input name="description" className={inputClass} placeholder="Contexte du projet" />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700">Origines autorisées (séparées par des virgules)</label>
          <input name="allowedOrigins" className={inputClass} placeholder="https://app.client.fr, https://client.fr" />
          <p className="mt-1 text-xs text-slate-400">
            Laisser vide pour autoriser toutes les origines (la clé d'intégration reste secrète).
          </p>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={pending}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {pending ? "Création…" : "Créer le projet"}
          </button>
          <button type="button" onClick={() => router.back()} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">
            Annuler
          </button>
        </div>
      </form>
    </div>
  );
}
