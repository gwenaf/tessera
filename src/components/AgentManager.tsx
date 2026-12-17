// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { McpAgent } from "@prisma/client";
import { createAgent, revokeAgent, reactivateAgent, regenerateAgentSecret, deleteAgent, updateRedirectUris, regenerateClientSecret, enableOAuth } from "@/actions/agents";
import CopyButton from "@/components/CopyButton";
import { formatDate, timeAgo } from "@/lib/utils";

type CreatedCreds = { name: string; keyId: string; secret: string; clientId: string; clientSecret: string };

export default function AgentManager({ agents }: { agents: McpAgent[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [created, setCreated] = useState<CreatedCreds | null>(null);
  const [regenSecret, setRegenSecret] = useState<string | null>(null);
  const [regenClientSecret, setRegenClientSecret] = useState<string | null>(null);
  const [oauthCreds, setOauthCreds] = useState<{ clientId: string; clientSecret: string } | null>(null);
  const [urisDraft, setUrisDraft] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<unknown>) {
    setError(null);
    startTransition(async () => {
      try {
        await action();
        router.refresh();
      } catch {
        setError("Action impossible.");
      }
    });
  }

  function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const creds = await createAgent({ name });
        setCreated({ name, ...creds });
        setName("");
        router.refresh();
      } catch {
        setError("Impossible de créer l'agent.");
      }
    });
  }

  return (
    <div className="space-y-6">
      {created && (
        <div className="rounded-xl border-2 border-emerald-300 bg-emerald-50 p-5">
          <h2 className="text-sm font-bold text-emerald-800">
            Credentials de « {created.name} » — à copier maintenant, elles ne seront plus affichées
          </h2>
          <div className="mt-3 space-y-2 text-sm">
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 text-xs font-semibold text-slate-500">keyId</span>
              <code className="break-all rounded bg-white px-2 py-1 text-xs">{created.keyId}</code>
              <CopyButton text={created.keyId} label="Copier" />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 text-xs font-semibold text-slate-500">secret HMAC</span>
              <code className="break-all rounded bg-white px-2 py-1 text-xs">{created.secret}</code>
              <CopyButton text={created.secret} label="Copier" />
            </div>
            <div className="mt-4 border-t border-emerald-200 pt-3">
              <div className="text-xs font-bold text-emerald-800">OAuth 2.0 + PKCE (client_id / client_secret)</div>
              <div className="mt-2 flex items-center gap-2">
                <span className="w-24 shrink-0 text-xs font-semibold text-slate-500">client_id</span>
                <code className="break-all rounded bg-white px-2 py-1 text-xs">{created.clientId}</code>
                <CopyButton text={created.clientId} label="Copier" />
              </div>
              <div className="mt-2 flex items-center gap-2">
                <span className="w-24 shrink-0 text-xs font-semibold text-slate-500">client_secret</span>
                <code className="break-all rounded bg-white px-2 py-1 text-xs">{created.clientSecret}</code>
                <CopyButton text={created.clientSecret} label="Copier" />
              </div>
            </div>
          </div>
          <button onClick={() => setCreated(null)} className="mt-3 text-xs font-semibold text-emerald-700 underline">
            J'ai copié, masquer
          </button>
        </div>
      )}

      {regenSecret && (
        <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-5">
          <h2 className="text-sm font-bold text-amber-800">Nouveau secret HMAC généré</h2>
          <div className="mt-2 flex items-center gap-2 text-sm">
            <code className="break-all rounded bg-white px-2 py-1 text-xs">{regenSecret}</code>
            <CopyButton text={regenSecret} label="Copier" />
          </div>
          <button onClick={() => setRegenSecret(null)} className="mt-2 text-xs font-semibold text-amber-700 underline">
            J'ai copié, masquer
          </button>
        </div>
      )}

      {oauthCreds && oauthCreds.clientSecret && (
        <div className="rounded-xl border-2 border-indigo-300 bg-indigo-50 p-5">
          <h2 className="text-sm font-bold text-indigo-800">Credentials OAuth créés — à copier maintenant</h2>
          <div className="mt-2 flex items-center gap-2 text-sm">
            <span className="w-24 shrink-0 text-xs font-semibold text-slate-500">client_id</span>
            <code className="break-all rounded bg-white px-2 py-1 text-xs">{oauthCreds.clientId}</code>
            <CopyButton text={oauthCreds.clientId} label="Copier" />
          </div>
          <div className="mt-2 flex items-center gap-2 text-sm">
            <span className="w-24 shrink-0 text-xs font-semibold text-slate-500">client_secret</span>
            <code className="break-all rounded bg-white px-2 py-1 text-xs">{oauthCreds.clientSecret}</code>
            <CopyButton text={oauthCreds.clientSecret} label="Copier" />
          </div>
          <button onClick={() => setOauthCreds(null)} className="mt-2 text-xs font-semibold text-indigo-700 underline">
            J'ai copié, masquer
          </button>
        </div>
      )}

      {regenClientSecret && (
        <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-5">
          <h2 className="text-sm font-bold text-amber-800">Nouveau client_secret OAuth généré</h2>
          <div className="mt-2 flex items-center gap-2 text-sm">
            <code className="break-all rounded bg-white px-2 py-1 text-xs">{regenClientSecret}</code>
            <CopyButton text={regenClientSecret} label="Copier" />
          </div>
          <button onClick={() => setRegenClientSecret(null)} className="mt-2 text-xs font-semibold text-amber-700 underline">
            J'ai copié, masquer
          </button>
        </div>
      )}

      <form onSubmit={onCreate} className="flex items-end gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex-1">
          <label className="block text-xs font-medium text-slate-500">Nom de l'agent IA</label>
          <input
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex: Agent support client X"
            required
          />
        </div>
        <button
          type="submit"
          disabled={pending || !name.trim()}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {pending ? "…" : "Créer un agent"}
        </button>
      </form>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Agent</th>
              <th className="px-4 py-3">keyId</th>
              <th className="px-4 py-3">État</th>
              <th className="px-4 py-3">Dernière utilisation</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {agents.map((a) => (
              <tr key={a.id}>
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-800">{a.name}</div>
                  <div className="text-xs text-slate-400">créé le {formatDate(a.createdAt)}</div>
                </td>
                <td className="px-4 py-3">
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{a.keyId}</code>
                  {a.clientId && (
                    <div className="mt-1">
                      <span className="text-xs text-slate-400">OAuth client_id: </span>
                      <code className="rounded bg-indigo-50 px-1.5 py-0.5 text-xs text-indigo-700">{a.clientId}</code>
                    </div>
                  )}
                  <div className="mt-2 flex gap-1">
                    <input
                      className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                      placeholder="redirect URIs (CSV) — requis pour OAuth"
                      defaultValue={urisDraft[a.id] ?? a.redirectUris.join(", ")}
                      onChange={(e) => setUrisDraft((d) => ({ ...d, [a.id]: e.target.value }))}
                    />
                    <button
                      className="shrink-0 rounded border border-slate-300 px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                      disabled={pending}
                      onClick={() => run(() => updateRedirectUris(a.id, urisDraft[a.id] ?? a.redirectUris.join(", ")))}
                    >
                      OK
                    </button>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${a.active ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
                    {a.active ? "actif" : "révoqué"}
                  </span>
                </td>
                <td className="px-4 py-3 text-slate-500">{a.lastUsedAt ? timeAgo(a.lastUsedAt) : "jamais"}</td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-2">
                    <button
                      className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                      disabled={pending}
                      onClick={() =>
                        run(async () => {
                          const r = await regenerateAgentSecret(a.id);
                          setRegenSecret(r.secret);
                        })
                      }
                    >
                      Nouveau secret HMAC
                    </button>
                    {a.clientId ? (
                      <button
                        className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                        disabled={pending}
                        onClick={() =>
                          run(async () => {
                            const r = await regenerateClientSecret(a.id);
                            setRegenClientSecret(r.clientSecret);
                          })
                        }
                      >
                        Nouveau client_secret
                      </button>
                    ) : (
                      <button
                        className="rounded border border-indigo-300 bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                        disabled={pending}
                        onClick={() =>
                          run(async () => {
                            const r = await enableOAuth(a.id);
                            if (r.clientSecret) setOauthCreds(r);
                          })
                        }
                      >
                        Activer OAuth
                      </button>
                    )}
                    {a.active ? (
                      <button
                        className="rounded border border-amber-300 px-2 py-1 text-xs text-amber-700 hover:bg-amber-50 disabled:opacity-50"
                        disabled={pending}
                        onClick={() => run(() => revokeAgent(a.id))}
                      >
                        Révoquer
                      </button>
                    ) : (
                      <button
                        className="rounded border border-emerald-300 px-2 py-1 text-xs text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                        disabled={pending}
                        onClick={() => run(() => reactivateAgent(a.id))}
                      >
                        Réactiver
                      </button>
                    )}
                    <button
                      className="rounded border border-red-300 px-2 py-1 text-xs text-red-600 hover:bg-red-50 disabled:opacity-50"
                      disabled={pending}
                      onClick={() => run(() => deleteAgent(a.id))}
                    >
                      Supprimer
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {agents.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                  Aucun agent IA. Créez-en un pour connecter un agent MCP signé à Tessera.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
