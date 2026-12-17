// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AUTH_CODE_TTL_MS, newAuthCode } from "@/lib/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST : émet un code d'autorisation (one-time, 10 min) puis redirige vers redirect_uri
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  const form = await req.formData();
  const clientId = String(form.get("client_id") ?? "");
  const redirectUri = String(form.get("redirect_uri") ?? "");
  const codeChallenge = String(form.get("code_challenge") ?? "");
  const state = String(form.get("state") ?? "");
  const approved = String(form.get("approve") ?? "") === "1";

  const agent = await prisma.mcpAgent.findUnique({ where: { clientId } });
  if (!approved || !agent?.active || !agent.redirectUris.includes(redirectUri) || !codeChallenge) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const code = newAuthCode();
  await prisma.mcpAuthCode.create({
    data: {
      code,
      agentId: agent.id,
      redirectUri,
      codeChallenge,
      expiresAt: new Date(Date.now() + AUTH_CODE_TTL_MS),
    },
  });

  const sep = redirectUri.includes("?") ? "&" : "?";
  const location = `${redirectUri}${sep}code=${encodeURIComponent(code)}${state ? `&state=${encodeURIComponent(state)}` : ""}`;
  return NextResponse.redirect(location, { status: 303 });
}
