// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { inviteMember, removeMember, revokeInvite, setMemberRole, setProjectAccess } from "@/actions/teams";
import CopyButton from "@/components/CopyButton";
import { formatDate } from "@/lib/utils";

type Member = { id: string; role: "ADMIN" | "MEMBER"; email: string; name: string | null; isSelf: boolean; projectIds: string[] };
type Invite = { id: string; email: string; role: "ADMIN" | "MEMBER"; expiresAt: string };
type Props = { teamId: string; projects: { id: string; name: string }[]; members: Member[]; invites: Invite[] };

const ROLE_LABELS = { ADMIN: "Admin", MEMBER: "Membre" } as const;
const inputClass =
  "rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-indigo-500 focus:outline-none";

export default function TeamManager({ teamId, projects, members, invites }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"ADMIN" | "MEMBER">("MEMBER");
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<unknown>) {
    setError(null);
    startTransition(async () => {
      try {
        await action();
      } catch {
        // Les messages d'erreur serveur sont masqués en production : message générique.
        setError("Action impossible (droits insuffisants, ou l'équipe perdrait son dernier admin).");
      }
      router.refresh();
    });
  }

  function onInvite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLink(null);
    startTransition(async () => {
      try {
        const res = await inviteMember(teamId, { email, role });
        setLink(res.link);
        setEmail("");
        router.refresh();
      } catch {
        setError("Invitation impossible : adresse invalide ou personne déjà membre.");
      }
    });
  }

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-700">Inviter par email</h2>
        <form onSubmit={onInvite} className="mt-3 flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <label htmlFor="invite-email" className="text-xs font-medium text-slate-500">Email</label>
            <input
              id="invite-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="collegue@exemple.fr"
              className={`${inputClass} w-64`}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="invite-role" className="text-xs font-medium text-slate-500">Rôle</label>
            <select id="invite-role" value={role} onChange={(e) => setRole(e.target.value as "ADMIN" | "MEMBER")} className={inputClass}>
              <option value="MEMBER">Membre (accès par projet)</option>
              <option value="ADMIN">Admin (tous les projets)</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={pending}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            Inviter
          </button>
        </form>
        {link && (
          <div className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
            <p>Invitation envoyée. Lien valable 7 jours, affiché une seule fois (utile si l'email n'arrive pas) :</p>
            <div className="mt-2 flex items-center gap-2">
              <code className="block flex-1 break-all rounded bg-white px-2 py-1 text-xs">{link}</code>
              <CopyButton text={link} label="Copier" />
            </div>
          </div>
        )}
        {invites.length > 0 && (
          <ul className="mt-4 divide-y divide-slate-100 text-sm">
            {invites.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 py-2">
                <span className="text-slate-700">
                  {i.email} <span className="text-xs text-slate-400">· {ROLE_LABELS[i.role]} · expire le {formatDate(i.expiresAt)}</span>
                </span>
                <button
                  disabled={pending}
                  onClick={() => run(() => revokeInvite(i.id))}
                  className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50"
                >
                  Annuler
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-700">Membres ({members.length})</h2>
        {members.length === 0 && <p className="mt-2 text-sm text-slate-400">Aucun membre pour l'instant.</p>}
        <ul className="mt-2 divide-y divide-slate-100">
          {members.map((m) => (
            <li key={m.id} className="py-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-slate-800">
                    {m.name ?? m.email} {m.isSelf && <span className="text-xs font-normal text-slate-400">(vous)</span>}
                  </div>
                  {m.name && <div className="truncate text-xs text-slate-400">{m.email}</div>}
                </div>
                <select
                  aria-label={`Rôle de ${m.email}`}
                  value={m.role}
                  disabled={pending}
                  onChange={(e) => run(() => setMemberRole(m.id, e.target.value))}
                  className={inputClass}
                >
                  <option value="MEMBER">Membre</option>
                  <option value="ADMIN">Admin</option>
                </select>
                <button
                  disabled={pending}
                  onClick={() => run(() => removeMember(m.id))}
                  className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50"
                >
                  Retirer
                </button>
              </div>
              {m.role === "ADMIN" ? (
                <p className="mt-1 text-xs text-slate-400">Accès à tous les projets de l'équipe.</p>
              ) : projects.length === 0 ? (
                <p className="mt-1 text-xs text-slate-400">Aucun projet dans cette équipe.</p>
              ) : (
                <fieldset className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                  <legend className="sr-only">Projets accessibles à {m.email}</legend>
                  {projects.map((p) => (
                    <label key={p.id} className="flex items-center gap-1.5 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={m.projectIds.includes(p.id)}
                        disabled={pending}
                        onChange={(e) => run(() => setProjectAccess(m.id, p.id, e.target.checked))}
                      />
                      {p.name}
                    </label>
                  ))}
                </fieldset>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
