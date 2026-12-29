// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { auth } from "@/lib/auth";
import { requireActor } from "@/lib/session";
import { agentScope } from "@/lib/access";
import { prisma } from "@/lib/db";
import { redirect } from "next/navigation";
import { baseUrl } from "@/lib/oauth";

export const dynamic = "force-dynamic";

type SP = Promise<{ [key: string]: string | string[] | undefined }>;

export default async function AuthorizePage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const g = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");

  const clientId = g("client_id");
  const redirectUri = g("redirect_uri");
  const codeChallenge = g("code_challenge");
  const state = g("state");

  const agent = clientId ? await prisma.mcpAgent.findUnique({ where: { clientId } }) : null;
  const valid =
    g("response_type") === "code" &&
    agent?.active &&
    redirectUri &&
    agent.redirectUris.includes(redirectUri) &&
    codeChallenge &&
    g("code_challenge_method") === "S256";

  if (!valid) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-lg">
          <h1 className="text-lg font-bold text-red-600">Demande d'autorisation invalide</h1>
          <p className="mt-2 text-sm text-slate-500">
            client_id, redirect_uri ou code_challenge (PKCE S256) invalide.
          </p>
        </div>
      </div>
    );
  }

  const session = await auth();
  if (!session) {
    const fullUrl = `${baseUrl()}/oauth/authorize?${new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: redirectUri,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      ...(state ? { state } : {}),
    }).toString()}`;
    redirect(`/login?callbackUrl=${encodeURIComponent(fullUrl)}`);
  }

  // Seul le propriétaire de l'agent peut l'autoriser : le jeton émis porte ses accès.
  const actor = await requireActor();
  const own = await prisma.mcpAgent.findFirst({ where: { id: agent!.id, ...agentScope(actor) }, select: { id: true } });
  if (!own) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-lg">
          <h1 className="text-lg font-bold text-red-600">Autorisation impossible</h1>
          <p className="mt-2 text-sm text-slate-500">Cet agent appartient à un autre compte.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.svg" alt="" className="h-10 w-10" />
        <h1 className="mt-3 text-lg font-bold">Autoriser « {agent!.name} » ?</h1>
        <p className="mt-1 text-sm text-slate-500">
          Ce client MCP demande à consulter et modifier les tickets auxquels vous avez accès (tools : list_tickets,
          get_ticket, create_ticket, update_ticket_status, etc.).
        </p>
        <form method="post" action="/api/oauth/authorize" className="mt-6 space-y-3">
          <input type="hidden" name="client_id" value={clientId} />
          <input type="hidden" name="redirect_uri" value={redirectUri} />
          <input type="hidden" name="code_challenge" value={codeChallenge} />
          <input type="hidden" name="state" value={state} />
          <button
            name="approve"
            value="1"
            className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Autoriser l'accès
          </button>
        </form>
      </div>
    </div>
  );
}
