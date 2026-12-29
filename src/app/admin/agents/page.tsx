// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { prisma } from "@/lib/db";
import { requireActor } from "@/lib/session";
import { agentScope } from "@/lib/access";
import AgentManager from "@/components/AgentManager";

export const dynamic = "force-dynamic";

export default async function AgentsPage() {
  const actor = await requireActor();
  const agents = await prisma.mcpAgent.findMany({ where: agentScope(actor), orderBy: { createdAt: "desc" } });

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">Agents IA (MCP)</h1>
      <p className="mt-1 max-w-2xl text-sm text-slate-500">
        Chaque agent se connecte au endpoint <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">/api/mcp</code> avec des requêtes
        signées en HMAC-SHA256 (headers <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">x-tessera-key-id</code>,{" "}
        <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">x-tessera-timestamp</code>,{" "}
        <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">x-tessera-signature</code>). Le secret est affiché une seule fois à la création.
        Un agent a exactement vos accès : il voit et modifie les mêmes projets que vous.
      </p>
      <div className="mt-6">
        <AgentManager agents={agents} />
      </div>
    </div>
  );
}
